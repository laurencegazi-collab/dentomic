// Each clinician's own documents: saved notes, settings, ratings, templates, SOPs.
// Everything is scoped to the signed-in clinician. Consultation records expire seven days
// after they were first written — measured by the server, not by anything the client sends.
import { randomUUID } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, QueryCommand, UpdateCommand, GetCommand, DeleteCommand } from "@aws-sdk/lib-dynamodb";
import { S3Client } from "@aws-sdk/client-s3";
import {
  deleteSessionAudio, sessionIdsFrom, markSessionDeleted,
  queueSupplierCleanup, smSessionKey,
} from "../shared/audio.mjs";
import { classify, DAY, clampRetention } from "../shared/retention.mjs";
import { founderAdmission } from "../shared/founder-admission.mjs";

const COLLECTIONS = new Set(["user", "templates", "sops"]);
const MAX_BYTES = 350_000;

const reply = (statusCode, body) => ({ statusCode, headers: { "content-type": "application/json", "cache-control": "no-store" }, body: JSON.stringify(body) });

export function makeHandler({ db, s3, env = process.env, now = () => Math.floor(Date.now() / 1000) }) {
  const TABLE = env.TABLE;
  const BUCKET = env.BUCKET;

  // Which of these sessions is still named by another live document of the same clinician?
  // Letters, consent forms and the patient summary live inside their note, so one session
  // normally belongs to one document — but a concise note saved alongside the full one can
  // name the same recording, and deleting one of them must not take the other's audio.
  async function sessionsSharedWith(sub, exceptId, sessions) {
    const shared = new Set();
    if (!sessions.length) return shared;
    const want = new Set(sessions);
    const t = now();
    let ExclusiveStartKey;
    do {
      const r = await db.send(new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: "pk = :pk",
        ExpressionAttributeValues: { ":pk": `${sub}#user` },
        ProjectionExpression: "sk, d, expiresAt",
        ExclusiveStartKey,
      }));
      for (const item of r.Items || []) {
        if (item.sk === exceptId) continue;
        if (item.expiresAt && item.expiresAt <= t) continue; // already past its seven days
        let data = {};
        try { data = JSON.parse(item.d || "{}"); } catch {}
        for (const sid of sessionIdsFrom(data)) if (want.has(sid)) shared.add(sid);
      }
      ExclusiveStartKey = r.LastEvaluatedKey;
    } while (ExclusiveStartKey);
    return shared;
  }

  // A note's recordings go with the note: deleted by key prefix, proved by a re-list, and the
  // session marked so a late upload on an already-issued link cannot resurrect it.
  // Speechmatics cleanup is queued rather than done inline — the clinician should not wait on
  // a supplier API, and a queued marker survives a failure in a way an inline call does not.
  async function deleteNoteAudio(sub, sessions) {
    let objectsDeleted = 0;
    const failed = [];
    let supplierQueued = 0;
    for (const sessionId of sessions) {
      try {
        if (!await markSessionDeleted(s3, BUCKET, sub, sessionId)) { failed.push(sessionId); continue; }
        const r = await deleteSessionAudio(s3, BUCKET, sub, sessionId);
        objectsDeleted += r.objectsDeleted;
        if (r.remaining > 0) { failed.push(sessionId); continue; }
        if (await queueSupplierCleanup(s3, BUCKET, smSessionKey(sub, sessionId), { sub, sessionId, queuedAt: new Date().toISOString(), attempts: 0 })) supplierQueued += 1; else failed.push(sessionId);
      } catch (e) {
        console.error(JSON.stringify({ user: sub, stage: "audio-delete", session: sessionId, error: e?.name || "Error" }));
        failed.push(sessionId);
      }
    }
    return { objectsDeleted, failed, supplierQueued };
  }

  return async function handler(event) {
    const claims = event.requestContext?.authorizer?.jwt?.claims;
    const sub = claims?.sub;
    if (!sub) return reply(401, { code: "not_signed_in" });
    if (env.FOUNDER_TEST_ONLY === "true" && !founderAdmission(claims, env, now() * 1000))
      return reply(403, { code: "founder_access_required" });
    const col = event.pathParameters?.col;
    if (!COLLECTIONS.has(col)) return reply(404, { code: "unknown_collection" });
    const pk = `${sub}#${col}`;
    const id = event.pathParameters?.id;
    if (id !== undefined && !/^[\w-]{1,100}$/.test(id) && !/^rating#[\w-]{1,80}$/.test(id)) return reply(400, { code: "bad_id" });

    let body = {};
    try { if (event.body) body = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body); }
    catch { return reply(400, { code: "bad_request" }); }

    try {
      switch (event.routeKey) {
        case "GET /data/{col}": {
          const items = [];
          let ExclusiveStartKey;
          do {
            const r = await db.send(new QueryCommand({ TableName: TABLE, KeyConditionExpression: "pk = :pk", ExpressionAttributeValues: { ":pk": pk }, ExclusiveStartKey }));
            items.push(...(r.Items || []));
            ExclusiveStartKey = r.LastEvaluatedKey;
          } while (ExclusiveStartKey);
          const t = now();
          return reply(200, { docs: items.filter((x) => !x.expiresAt || x.expiresAt > t).map((x) => ({ id: x.sk, data: JSON.parse(x.d) })) });
        }

        case "POST /data/{col}":
        case "PUT /data/{col}/{id}": {
          const docId = id || randomUUID();
          let data = body.data;
          if (!data || typeof data !== "object" || Array.isArray(data)) return reply(400, { code: "bad_request" });

          // Read the stored document once: needed for a merge, and for the clock below.
          const existing = id ? (await db.send(new GetCommand({ TableName: TABLE, Key: { pk, sk: docId } }))).Item : undefined;
          if (body.merge && existing) {
            let prev = {};
            try { prev = JSON.parse(existing.d || "{}"); } catch {}
            data = { ...prev, ...data };
          }
          const d = JSON.stringify(data);
          if (Buffer.byteLength(d) > MAX_BYTES) return reply(413, { code: "quota_exceeded" });

          // Where the document lives decides whether it expires. A note cannot opt out by
          // calling itself settings, and a document naming a recording never qualifies.
          const kind = classify(col, docId, data);
          const t = now();
          // The note's own retention period (1, 3, 7, 14 or 30 days), clamped on the server.
          const days = clampRetention(body.retentionDays);
          const ttl = days * DAY;

          // When the clock started. Records written before the server kept `cAt` carry only an
          // expiry, so their original start is recovered from it rather than restarted — which
          // would have quietly given every existing note another seven days.
          const seed = Number.isFinite(Number(existing?.cAt)) ? Number(existing.cAt)
            : Number.isFinite(Number(existing?.expiresAt)) ? Number(existing.expiresAt) - 7 * DAY // legacy records were all on the 7-day rule
            : t;

          // The clock starts once. `cAt` is written on first save and left alone afterwards, and
          // the expiry is derived from it in the same expression, so a later save can only ever
          // leave the expiry where it was — never push it out.
          const update = kind.exempt
            ? {
                UpdateExpression: "SET d = :d, updatedAt = :u, cAt = if_not_exists(cAt, :seed) REMOVE expiresAt",
                ExpressionAttributeValues: { ":d": d, ":u": new Date().toISOString(), ":seed": seed },
              }
            : {
                // With a choice of periods, a later save could ask for a longer one. The deletion
                // date may only stay put or come sooner: never later than the date already set.
                UpdateExpression: "SET d = :d, updatedAt = :u, cAt = if_not_exists(cAt, :seed), expiresAt = :exp",
                ExpressionAttributeValues: { ":d": d, ":u": new Date().toISOString(), ":seed": seed,
                  ":exp": Number.isFinite(Number(existing?.expiresAt)) ? Math.min(Number(existing.expiresAt), seed + ttl) : seed + ttl },
              };

          const r = await db.send(new UpdateCommand({
            TableName: TABLE,
            Key: { pk, sk: docId },
            ...update,
            ReturnValues: "ALL_NEW",
          }));
          const expiresAt = r.Attributes?.expiresAt || null;
          if (expiresAt && expiresAt <= t) {
            // Its seven days are already up: it is not stored as live data.
            await db.send(new DeleteCommand({ TableName: TABLE, Key: { pk, sk: docId } }));
            return reply(410, { code: "expired" });
          }
          return reply(200, { id: docId, expiresAt, retention: kind.exempt ? "exempt" : `${days}d`, kind: kind.kind });
        }

        case "DELETE /data/{col}/{id}": {
          const cur = await db.send(new GetCommand({ TableName: TABLE, Key: { pk, sk: id } }));
          if (!cur.Item) {
            await db.send(new DeleteCommand({ TableName: TABLE, Key: { pk, sk: id } }));
            return reply(200, { id, deleted: true, sessions: 0, objectsDeleted: 0 });
          }
          let data = {};
          try { data = JSON.parse(cur.Item.d); } catch {}
          const sessions = sessionIdsFrom(data);
          // Audio another live document still names is left alone; that document owns it now.
          const shared = await sessionsSharedWith(sub, id, sessions);
          const mine = sessions.filter((s) => !shared.has(s));

          // Audio first, then the record. The other way round, a mid-failure orphans the
          // recording permanently because nothing names the session any more.
          const a = await deleteNoteAudio(sub, mine);
          if (a.failed.length) {
            console.error(JSON.stringify({ user: sub, stage: "delete", id, failedSessions: a.failed.length }));
            return reply(500, { code: "audio_delete_failed", deleted: false, sessions: mine.length, objectsDeleted: a.objectsDeleted });
          }
          await db.send(new DeleteCommand({ TableName: TABLE, Key: { pk, sk: id } }));
          console.log(JSON.stringify({ user: sub, stage: "delete", id, sessions: mine.length, sessionsShared: shared.size, objectsDeleted: a.objectsDeleted, supplierQueued: a.supplierQueued }));
          return reply(200, {
            id, deleted: true,
            sessions: mine.length,
            sessionsKeptShared: shared.size,
            objectsDeleted: a.objectsDeleted,
            // Local deletion is complete; the supplier's copy is queued, not yet confirmed gone.
            supplierCleanup: a.supplierQueued ? "pending" : "none",
          });
        }

        default:
          return reply(404, { code: "not_found" });
      }
    } catch (e) {
      console.error(JSON.stringify({ user: sub, route: event.routeKey, error: e?.name || "Error" }));
      return reply(500, { code: "server_error" });
    }
  };
}

export const handler = makeHandler({
  db: DynamoDBDocumentClient.from(new DynamoDBClient({})),
  s3: new S3Client({}),
});
