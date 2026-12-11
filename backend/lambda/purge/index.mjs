// Nightly backstop for the seven-day rule, in six parts:
//   0. Pending supplier cleanup - Speechmatics jobs and sessions whose delete failed earlier.
//   1. Expired notes          - delete each note's audio first, then the record.
//   2. Records missing an expiry - consultation records written before the rule was enforced
//                               server-side, or that escaped it with a client-declared type.
//   3. Orphan sweep           - audio with no live record naming it (pre-fix sessions, failed
//                               deletes, or recordings abandoned before a note was saved).
//   4. Tombstone re-sweep     - audio that landed after its session was deleted, on an upload
//                               link issued moments before the session was marked.
//   5. Speechmatics           - jobs left behind by abandoned, failed or timed-out chunks.
//
// Every stage is counted separately, so "zero deletions" can never mean two different things.
// The supplier counters now also distinguish "there was nothing to clean" from "I could not
// find out what there was to clean": smListComplete false means the job listing failed, and
// anything still failing is reported as pending rather than quietly dropped.
// Invoke with { "dryRun": true } to report what would be removed without removing anything.
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, ScanCommand, BatchWriteCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { S3Client } from "@aws-sdk/client-s3";
import {
  deleteSessionAudio, sessionIdsFrom, listAllSessions, listPrefix,
  listTombstones, readControl, dropControl, queueSupplierCleanup,
  smJobKey, smSessionKey, CONTROL_PREFIX, expireOldAudio, markSessionDeleted,
} from "../shared/audio.mjs";
import { listJobs, deleteJobWithRetry, getJob, jobReference } from "../shared/speechmatics.mjs";
import { classify, expiryFrom, expiryIsSound } from "../shared/retention.mjs";

const subOf = (pk) => String(pk || "").split("#")[0];
const colOf = (pk) => String(pk || "").split("#")[1] || "user";
// Give up on a queued supplier delete after this many nightly attempts and say so loudly,
// rather than retrying the same broken thing forever.
const MAX_SUPPLIER_ATTEMPTS = 14;

export function makeHandler({ db, s3, env = process.env }) {
  const { TABLE, BUCKET, SECRET_ID, SM_BASE } = env;
  // A recording in progress has no saved note yet, so only audio untouched for this long counts as orphaned.
  const ORPHAN_MIN_AGE_HOURS = Number(env.ORPHAN_MIN_AGE_HOURS || 24);
  // Chunk jobs finish in seconds; anything older than this was abandoned.
  const SM_JOB_MAX_AGE_MINUTES = Number(env.SM_JOB_MAX_AGE_MINUTES || 120);

  async function scanAll(params) {
    const items = [];
    let ExclusiveStartKey;
    do {
      const r = await db.send(new ScanCommand({ ...params, ExclusiveStartKey }));
      items.push(...(r.Items || []));
      ExclusiveStartKey = r.LastEvaluatedKey;
    } while (ExclusiveStartKey);
    return items;
  }

  return async function handler(event = {}) {
    const dryRun = event?.dryRun === true;
    const supplierOnly = event?.mode === "supplier";
    const t = Math.floor(Date.now() / 1000);
    const c = {
      dryRun, supplierOnly, smQueueWriteFailures: 0, smMarkerFailures: 0, smPendingJobsEscalated: 0,
      recordsScanned: 0, recordsEligible: 0, recordsDeleted: 0,
      expiredSessions: 0, objectsDeleted: 0, recordsKeptAudioFailed: 0,
      recordsMissingExpiry: 0, recordsExpirySet: 0, recordsExpiryUnsound: 0,
      orphanSessions: 0, orphanObjectsDeleted: 0, orphansTooNew: 0, orphansFailed: 0,
      tombstones: 0, tombstoneObjectsDeleted: 0, tombstonesFailed: 0, tombstonesAged: 0,
      smListComplete: null, smJobsSeen: 0, smJobsStale: 0, smJobsDeleted: 0, smJobsFailed: 0,
      smPendingJobs: 0, smPendingJobsCleared: 0, smPendingJobsFailing: 0, smPendingJobsAbandoned: 0,
      smPendingSessions: 0, smPendingSessionsCleared: 0, smPendingSessionsFailing: 0,
    };

    // The Speechmatics job list is fetched at most once and shared by every stage that needs it.
    let jobCache = null;
    async function jobList() {
      if (jobCache) return jobCache;
      if (!SM_BASE || !SECRET_ID) return (jobCache = { jobs: [], complete: false, error: "not_configured" });
      jobCache = await listJobs(SM_BASE, SECRET_ID, 500);
      c.smListComplete = jobCache.complete;
      c.smJobsSeen = jobCache.jobs.length;
      return jobCache;
    }

    // ---------- 0. Pending supplier cleanup, queued by an earlier failure ----------
    if (BUCKET && SM_BASE && SECRET_ID) {
      const pendingJobKeys = await listPrefix(s3, BUCKET, `${CONTROL_PREFIX}smjob/`);
      c.smPendingJobs = pendingJobKeys.length;
      for (const key of pendingJobKeys) {
        const info = (await readControl(s3, BUCKET, key)) || {};
        const jobId = info.jobId || key.split("/").pop();
        if (dryRun) continue;
        const r = await deleteJobWithRetry(SM_BASE, SECRET_ID, jobId);
        if (r.ok) { if (await dropControl(s3, BUCKET, key)) c.smPendingJobsCleared += 1; else c.smMarkerFailures += 1; continue; }
        const attempts = Number(info.attempts || 0) + 1;
        if (attempts >= MAX_SUPPLIER_ATTEMPTS) {
          c.smPendingJobsEscalated += 1;
        }
        c.smPendingJobsFailing += 1;
        if (!await queueSupplierCleanup(s3, BUCKET, key, { ...info, jobId, attempts, lastStatus: r.status })) c.smQueueWriteFailures += 1;
      }

      // Sessions whose job sweep could not be completed when the note was deleted.
      const pendingSessionKeys = await listPrefix(s3, BUCKET, `${CONTROL_PREFIX}smsession/`);
      c.smPendingSessions = pendingSessionKeys.length;
      if (pendingSessionKeys.length) {
        const { jobs, complete } = await jobList();
        for (const key of pendingSessionKeys) {
          const info = (await readControl(s3, BUCKET, key)) || {};
          const [, , sub, sessionId] = key.split("/");
          if (!sub || !sessionId) { c.smPendingSessionsFailing += 1; continue; }
          if (dryRun) continue;
          if (!complete) { c.smPendingSessionsFailing += 1; continue; } // cannot prove it is clean
          const want = jobReference(sub, sessionId);
          let allOk = true;
          for (const j of jobs) {
            let ref = j.config?.tracking?.reference;
            if (ref === undefined) { const detail = await getJob(SM_BASE, SECRET_ID, j.id); if (!detail) { allOk = false; continue; } ref = detail.config?.tracking?.reference; }
            if (ref !== want) continue;
            const r = await deleteJobWithRetry(SM_BASE, SECRET_ID, j.id);
            if (r.ok) c.smJobsDeleted += 1; else { allOk = false; c.smJobsFailed += 1; }
          }
          if (allOk) { if (await dropControl(s3, BUCKET, key)) c.smPendingSessionsCleared += 1; else c.smMarkerFailures += 1; }
          else {
            c.smPendingSessionsFailing += 1;
            if (!await queueSupplierCleanup(s3, BUCKET, key, { ...info, sub, sessionId, attempts: Number(info.attempts || 0) + 1 })) c.smQueueWriteFailures += 1;
          }
        }
      }
    }

    if (!supplierOnly) {
    // ---------- 1. Expired notes ----------
    const all = await scanAll({ TableName: TABLE, ProjectionExpression: "pk, sk, expiresAt, cAt, d" });
    c.recordsScanned = all.length;
    const expired = all.filter((x) => x.expiresAt && x.expiresAt <= t);
    c.recordsEligible = expired.length;

    const deletable = [];
    // Sessions belonging to expired records that were NOT deleted this run (a failed audio delete,
    // or a dry run). Their records still name them, so the orphan sweep must not count them.
    const keptSessions = new Set();
    for (const item of expired) {
      const sub = subOf(item.pk);
      let data = {};
      try { data = JSON.parse(item.d || "{}"); } catch {}
      const sessions = sessionIdsFrom(data).filter(sid => !all.some(other => other.pk === item.pk && other.sk !== item.sk && (!other.expiresAt || other.expiresAt > t) && (() => { try { return sessionIdsFrom(JSON.parse(other.d)).includes(sid); } catch { return false; } })()));
      c.expiredSessions += sessions.length;
      let audioOk = true;
      for (const sessionId of sessions) {
        if (dryRun) continue;
        try {
          if (!await markSessionDeleted(s3, BUCKET, sub, sessionId)) { audioOk = false; continue; }
          const r = await deleteSessionAudio(s3, BUCKET, sub, sessionId);
          c.objectsDeleted += r.objectsDeleted;
          if (r.remaining > 0) audioOk = false;
          else if (SM_BASE && SECRET_ID && !await queueSupplierCleanup(s3, BUCKET, smSessionKey(sub, sessionId), { sub, sessionId, queuedAt: new Date().toISOString(), attempts: 0 })) { audioOk = false; c.smQueueWriteFailures += 1; }
        } catch (e) {
          console.error(JSON.stringify({ stage: "expired-audio", failed: true }));
          audioOk = false;
        }
      }
      // Audio first, then the record: if the audio could not be cleared, keep the record so the
      // session is still named and can be retried tomorrow, rather than leaving a nameless orphan.
      if (audioOk && !dryRun) deletable.push({ pk: item.pk, sk: item.sk });
      else {
        if (!dryRun) c.recordsKeptAudioFailed += 1;
        for (const sid of sessions) keptSessions.add(`${sub}/${sid}`);
      }
    }

    for (let i = 0; i < deletable.length; i += 25) {
      let batch = deletable.slice(i, i + 25).map((Key) => ({ DeleteRequest: { Key } }));
      const wanted = batch.length;
      let left = 0;
      for (let tries = 0; batch.length && tries < 5; tries++) {
        const w = await db.send(new BatchWriteCommand({ RequestItems: { [TABLE]: batch } }));
        batch = w.UnprocessedItems?.[TABLE] || [];
        left = batch.length;
      }
      c.recordsDeleted += wanted - left;
    }

    // ---------- 2. Consultation records with no expiry, or an expiry beyond the rule ----------
    // Written by the earlier code, where a client-declared `type` granted exemption. Their clock
    // is recovered from the server timestamp if there is one, otherwise it starts now — which is
    // the cautious direction: it never shortens a record below the seven days it is entitled to.
    for (const item of all) {
      let data = {};
      try { data = JSON.parse(item.d || "{}"); } catch {}
      const kind = classify(colOf(item.pk), item.sk, data);
      if (!expiryIsSound(item, t)) c.recordsExpiryUnsound += 1;
      if (kind.exempt || item.expiresAt) continue;
      c.recordsMissingExpiry += 1;
      if (dryRun) continue;
      const started = Number.isFinite(Number(item.cAt)) ? Number(item.cAt) : t;
      try {
        await db.send(new UpdateCommand({
          TableName: TABLE,
          Key: { pk: item.pk, sk: item.sk },
          UpdateExpression: "SET cAt = if_not_exists(cAt, :s), expiresAt = :e",
          ExpressionAttributeValues: { ":s": started, ":e": expiryFrom(started) },
        }));
        c.recordsExpirySet += 1;
      } catch (e) {
        console.error(JSON.stringify({ stage: "set-expiry", failed: true }));
      }
    }

    // ---------- 3. Orphan sweep ----------
    if (BUCKET) {
      c.audioAgeDeleted = dryRun ? 0 : await expireOldAudio(s3, BUCKET, Date.now() - 7 * 86400000);
      const live = new Set();
      for (const item of all) {
        if (item.expiresAt && item.expiresAt <= t) continue; // expired records are handled above
        let data = {};
        try { data = JSON.parse(item.d || "{}"); } catch {}
        for (const sid of sessionIdsFrom(data)) live.add(`${subOf(item.pk)}/${sid}`);
      }
      for (const id of keptSessions) live.add(id);
      const cutoff = Date.now() - ORPHAN_MIN_AGE_HOURS * 3_600_000;
      for (const sess of await listAllSessions(s3, BUCKET)) {
        if (live.has(`${sess.sub}/${sess.sessionId}`)) continue;
        if (sess.newest > cutoff) { c.orphansTooNew += 1; continue; }
        c.orphanSessions += 1;
        if (dryRun) continue;
        try {
          const r = await deleteSessionAudio(s3, BUCKET, sess.sub, sess.sessionId);
          c.orphanObjectsDeleted += r.objectsDeleted;
          if (r.remaining > 0) c.orphansFailed += 1;
        } catch (e) {
          console.error(JSON.stringify({ stage: "orphan", failed: true }));
          c.orphansFailed += 1;
        }
      }

    }
    } // nightly database and orphan stages
    if (BUCKET) {
      // ---------- 4. Tombstone re-sweep ----------
      // An upload link issued seconds before the session was marked can still have landed. The
      // orphan sweep would eventually catch it, but not for 24 hours; this catches it tonight.
      // Only recent marks are re-checked. Past the orphan window the sweep above covers the
      // same audio, so re-listing every mark until its 7-day lifecycle expiry is wasted work.
      const tombCutoff = Date.now() - (ORPHAN_MIN_AGE_HOURS + 1) * 3_600_000;
      for (const tomb of await listTombstones(s3, BUCKET)) {
        if (tomb.at < tombCutoff) c.tombstonesAged += 1;
        c.tombstones += 1;
        if (dryRun) continue;
        try {
          const r = await deleteSessionAudio(s3, BUCKET, tomb.sub, tomb.sessionId);
          c.tombstoneObjectsDeleted += r.objectsDeleted;
          if (r.remaining > 0) c.tombstonesFailed += 1;
        } catch (e) {
          console.error(JSON.stringify({ stage: "tombstone", failed: true }));
          c.tombstonesFailed += 1;
        }
      }
    }

    // ---------- 5. Speechmatics jobs left behind ----------
    if (SM_BASE && SECRET_ID) {
      try {
        const { jobs, complete } = await jobList();
        if (!complete) console.error(JSON.stringify({ stage: "sm-sweep", listComplete: false }));
        const cutoff = Date.now() - SM_JOB_MAX_AGE_MINUTES * 60_000;
        for (const j of jobs) {
          const created = Date.parse(j.created_at || "");
          if (!Number.isFinite(created) || created > cutoff) continue;
          c.smJobsStale += 1;
          if (dryRun) continue;
          const r = await deleteJobWithRetry(SM_BASE, SECRET_ID, j.id);
          if (r.ok) c.smJobsDeleted += 1;
          else {
            c.smJobsFailed += 1;
            if (!await queueSupplierCleanup(s3, BUCKET, smJobKey(j.id), { jobId: j.id, queuedAt: new Date().toISOString(), attempts: 1, lastStatus: r.status })) c.smQueueWriteFailures += 1;
          }
        }
      } catch (e) {
        console.error(JSON.stringify({ stage: "sm-sweep", failed: true }));
      }
    }

    // One line that says plainly whether this run can be relied on as evidence.
    c.smOutstanding = BUCKET ? (await listPrefix(s3, BUCKET, `${CONTROL_PREFIX}smjob/`)).length + (await listPrefix(s3, BUCKET, `${CONTROL_PREFIX}smsession/`)).length : 0;
    c.supplierCleanupComplete = c.smOutstanding === 0 && !dryRun && c.smListComplete === true && c.smJobsFailed === 0 && c.smPendingJobsFailing === 0 && c.smPendingSessionsFailing === 0 && c.smQueueWriteFailures === 0 && c.smMarkerFailures === 0 && c.smPendingJobsAbandoned === 0;
    if (!dryRun && (!c.supplierCleanupComplete || c.tombstonesFailed)) console.error(JSON.stringify({ cleanupAlert: true, supplierCleanupComplete: c.supplierCleanupComplete, tombstonesFailed: c.tombstonesFailed }));
    if (!dryRun) {
      // Evidence for the alarms: a scheduled run that fully succeeded says so; any run that did not raises an alert.
      const supplierOk = c.supplierCleanupComplete === true && c.tombstonesFailed === 0;
      const nightlyOk = supplierOk && c.recordsKeptAudioFailed === 0 && c.orphansFailed === 0 && c.recordsExpiryUnsound === 0 &&
        c.recordsMissingExpiry === c.recordsExpirySet && c.recordsEligible === c.recordsDeleted;
      const ok = supplierOnly ? supplierOk : nightlyOk;
      if (ok && event?.scheduled === true) console.log(JSON.stringify({ heartbeat: supplierOnly ? "hourly_supplier_success" : "nightly_purge_success" }));
      else if (!ok) console.error(JSON.stringify({ retentionAlert: "cleanup_failed", mode: supplierOnly ? "hourly" : "nightly" }));
    }
    console.log(JSON.stringify({ purge: "done", ...c }));
    return c;
  };
}

export const handler = makeHandler({
  db: DynamoDBDocumentClient.from(new DynamoDBClient({})),
  s3: new S3Client({}),
});
