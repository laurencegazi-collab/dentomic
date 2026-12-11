// Deleting a consultation: the audio goes first, a failure keeps the record, audio another
// document still needs is left alone, and a deleted session cannot be refilled by an upload
// link that was already in the clinician's hands.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeHandler as makeData } from "../lambda/data/index.mjs";
import { makeHandler as makeTranscribe } from "../lambda/transcribe/index.mjs";
import { tombKey, CONTROL_PREFIX } from "../lambda/shared/audio.mjs";
import { makeS3, makeDdb, env, authed, installSpeechmatics, FRESH } from "./helpers.mjs";

const S1 = "aaaaaaaaaaaa1";
const S2 = "bbbbbbbbbbbb2";
const chunk = (sub, s, n) => ({ Key: `${sub}/${s}/${String(n).padStart(4, "0")}.webm`, LastModified: FRESH() });

const noteRow = (sk, sessions) => ({ pk: "u1#user", sk, d: JSON.stringify({ fields: {}, audioSessions: sessions }), cAt: 1, expiresAt: 2_000_000_000 });
const del = (id) => authed("u1", { routeKey: "DELETE /data/{col}/{id}", pathParameters: { col: "user", id } });

test("deleting a note clears its audio, marks the session and queues supplier cleanup", async () => {
  const s3 = makeS3([chunk("u1", S1, 0), chunk("u1", S1, 1)]);
  const db = makeDdb([noteRow("n1", [S1])]);
  const handler = makeData({ db, s3, env: env() });

  const res = await handler(del("n1"));
  const body = JSON.parse(res.body);
  assert.equal(res.statusCode, 200);
  assert.equal(body.deleted, true);
  assert.equal(body.objectsDeleted, 2);
  assert.equal(body.supplierCleanup, "pending", "local deletion is done; the supplier copy is queued, not claimed");
  assert.equal(db.get("u1#user", "n1"), undefined);
  assert.ok(s3.store.has(tombKey("u1", S1)), "session marked so a late upload cannot refill it");
  assert.ok([...s3.store.keys()].some((k) => k.startsWith(`${CONTROL_PREFIX}smsession/u1/${S1}`)));
});

test("a note whose audio will not delete is kept, not silently removed", async () => {
  const key = `u1/${S1}/0000.webm`;
  const s3 = makeS3([{ Key: key, LastModified: FRESH() }], { undeletable: new Set([key]) });
  const db = makeDdb([noteRow("n1", [S1])]);
  const handler = makeData({ db, s3, env: env() });

  const res = await handler(del("n1"));
  assert.equal(res.statusCode, 500);
  assert.equal(JSON.parse(res.body).code, "audio_delete_failed");
  assert.ok(db.get("u1#user", "n1"), "the record stays, so the session is still named and can be retried");
  assert.ok(s3.store.has(tombKey("u1", S1)), "block further uploads while deletion is retried");
});

test("audio another live document still names is left alone", async () => {
  const s3 = makeS3([chunk("u1", S1, 0), chunk("u1", S2, 0)]);
  const db = makeDdb([noteRow("n1", [S1, S2]), noteRow("n2", [S2])]);
  const handler = makeData({ db, s3, env: env() });

  const body = JSON.parse((await handler(del("n1"))).body);
  assert.equal(body.sessions, 1, "only the session no one else names");
  assert.equal(body.sessionsKeptShared, 1);
  assert.ok(!s3.store.has(`u1/${S1}/0000.webm`), "its own audio is gone");
  assert.ok(s3.store.has(`u1/${S2}/0000.webm`), "the shared audio survives for the other note");
});

test("an expired document does not count as a live reference", async () => {
  const s3 = makeS3([chunk("u1", S1, 0)]);
  const db = makeDdb([
    noteRow("n1", [S1]),
    { pk: "u1#user", sk: "n2", d: JSON.stringify({ audioSessions: [S1] }), cAt: 1, expiresAt: 1 }, // long past
  ]);
  const handler = makeData({ db, s3, env: env(), now: () => 1_900_000_000 });
  const body = JSON.parse((await handler(del("n1"))).body);
  assert.equal(body.sessionsKeptShared, 0);
  assert.ok(!s3.store.has(`u1/${S1}/0000.webm`));
});

test("one clinician cannot reach another's audio", async () => {
  const s3 = makeS3([chunk("u2", S1, 0)]);
  const db = makeDdb([{ pk: "u1#user", sk: "n1", d: JSON.stringify({ audioSessions: [S1] }), cAt: 1, expiresAt: 2_000_000_000 }]);
  const handler = makeData({ db, s3, env: env() });
  await handler(del("n1"));
  assert.ok(s3.store.has(`u2/${S1}/0000.webm`), "u2's object is untouched: prefixes are per clinician");
});

test("an upload link is refused once the session has been deleted", async () => {
  const s3 = makeS3([]);
  const sm = installSpeechmatics();
  try {
    const handler = makeTranscribe({ s3, env: env(), getSignedUrl: async () => "https://signed.example/put" });
    const upload = () => handler(authed("u1", {
      routeKey: "POST /transcribe/upload",
      body: JSON.stringify({ contentType: "audio/webm", sessionId: S1, seq: 0 }),
    }));

    assert.equal((await upload()).statusCode, 200, "normal upload link");

    // The consultation is deleted while a chunk is still in flight.
    await handler(authed("u1", { routeKey: "DELETE /audio/{sessionId}", pathParameters: { sessionId: S1 } }));

    const after = await upload();
    assert.equal(after.statusCode, 409);
    assert.equal(JSON.parse(after.body).code, "session_deleted");

    const start = await handler(authed("u1", {
      routeKey: "POST /transcribe/start",
      body: JSON.stringify({ key: `u1/${S1}/0001.webm` }),
    }));
    assert.equal(start.statusCode, 409, "and no new transcription job either");
  } finally { sm.restore(); }
});

test("a signed URL is never written to the log", async () => {
  const s3 = makeS3([]);
  const lines = [];
  const realLog = console.log, realErr = console.error;
  console.log = (...a) => lines.push(a.join(" "));
  console.error = (...a) => lines.push(a.join(" "));
  try {
    const handler = makeTranscribe({ s3, env: env(), getSignedUrl: async () => "https://signed.example/put?X-Amz-Signature=secret" });
    await handler(authed("u1", { routeKey: "POST /transcribe/upload", body: JSON.stringify({ contentType: "audio/webm", sessionId: S1, seq: 0 }) }));
  } finally { console.log = realLog; console.error = realErr; }
  assert.ok(!lines.join("\n").includes("X-Amz-Signature"), `signature leaked: ${lines.join("|")}`);
});
