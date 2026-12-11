// Prefix deletion, its proof, and the small coordination markers that sit beside it.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  deleteSessionAudio, sessionIdsFrom, listAllSessions, sessionPrefix,
  markSessionDeleted, isSessionDeleted, listTombstones, tombKey, CONTROL_PREFIX,
} from "../lambda/shared/audio.mjs";
import { normaliseTier } from "../lambda/shared/tier.mjs";
import { makeS3, OLD, FRESH } from "./helpers.mjs";

const S1 = "aaaaaaaaaaaa1";
const S2 = "bbbbbbbbbbbb2";
const obj = (sub, s, n, when = FRESH()) => ({ Key: `${sub}/${s}/${String(n).padStart(4, "0")}.webm`, LastModified: when });

test("a prefix delete removes every chunk and proves it", async () => {
  const s3 = makeS3([obj("u1", S1, 0), obj("u1", S1, 1), obj("u1", S2, 0)]);
  const r = await deleteSessionAudio(s3, "b", "u1", S1);
  assert.equal(r.objectsDeleted, 2);
  assert.equal(r.remaining, 0);
  assert.ok(s3.store.has(`u1/${S2}/0000.webm`), "another session is untouched");
});

test("a partial failure is never reported as success", async () => {
  const stuck = `u1/${S1}/0001.webm`;
  const s3 = makeS3([obj("u1", S1, 0), obj("u1", S1, 1)], { undeletable: new Set([stuck]) });
  const r = await deleteSessionAudio(s3, "b", "u1", S1);
  assert.equal(r.remaining, 1, "the caller must be able to tell this went wrong");
  assert.ok(r.objectsDeleted < 2);
});

test("a malformed or traversing session id deletes nothing", async () => {
  const s3 = makeS3([obj("u1", S1, 0)]);
  for (const bad of ["", "..", "../..", "x", null, undefined]) {
    const r = await deleteSessionAudio(s3, "b", "u1", bad);
    assert.equal(r.skipped, true, `${JSON.stringify(bad)} should be refused`);
  }
  assert.equal(s3.store.size, 1);
});

test("both the current and the earlier session fields are honoured", () => {
  assert.deepEqual(sessionIdsFrom({ audioSessions: [S1, S1, S2] }), [S1, S2], "deduped");
  assert.deepEqual(sessionIdsFrom({ audioSession: S1 }), [S1], "earlier single-id form");
  assert.deepEqual(sessionIdsFrom({ audioSessions: [S1], audioSession: S2 }), [S1, S2]);
  assert.deepEqual(sessionIdsFrom({ audioSessions: ["..", "", null, "short"] }), [], "junk dropped");
  assert.deepEqual(sessionIdsFrom(null), []);
});

test("the session listing groups by prefix and ignores anything that is not audio", async () => {
  const s3 = makeS3([
    obj("u1", S1, 0, OLD()), obj("u1", S1, 1, FRESH()),
    { Key: "loose-file.txt", LastModified: OLD() },
    { Key: `${CONTROL_PREFIX}smjob/j1`, LastModified: OLD() },
  ]);
  const sessions = await listAllSessions(s3, "b");
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].objects, 2);
  assert.ok(sessions[0].newest > Date.now() - 60_000, "newest wins, so a session being recorded is protected");
});

test("a deleted session is marked, and the mark is readable", async () => {
  const s3 = makeS3([]);
  assert.equal(await isSessionDeleted(s3, "b", "u1", S1), false);
  await markSessionDeleted(s3, "b", "u1", S1);
  assert.equal(await isSessionDeleted(s3, "b", "u1", S1), true);
  assert.equal(await isSessionDeleted(s3, "b", "u1", S2), false, "one session's mark is not another's");
  const tombs = await listTombstones(s3, "b");
  assert.deepEqual(tombs.map((t) => t.sessionId), [S1]);
  assert.equal(tombs[0].key, tombKey("u1", S1));
});

test("the deleted-session check fails closed", async () => {
  // If we cannot read the mark we refuse the upload rather than risk refilling a deleted
  // consultation. An upload failure is recoverable; silently resurrected audio is not.
  const s3 = makeS3([], { failList: true });
  s3.send = async () => { throw Object.assign(new Error("boom"), { name: "ServiceUnavailable" }); };
  assert.equal(await isSessionDeleted(s3, "b", "u1", S1), true);
});

test("session prefixes are per clinician", () => {
  assert.equal(sessionPrefix("u1", S1), `u1/${S1}/`);
  assert.notEqual(sessionPrefix("u1", S1), sessionPrefix("u2", S1));
});

test("an unrecognised AI tier is normalised rather than used or logged", () => {
  assert.equal(normaliseTier("quick"), "quick");
  assert.equal(normaliseTier("complex"), "complex");
  assert.equal(normaliseTier("__proto__"), "default", "cannot reach an inherited property");
  assert.equal(normaliseTier("constructor"), "default");
  assert.equal(normaliseTier("x".repeat(5000)), "default", "cannot fill a log group");
  assert.equal(normaliseTier('a","user":"someone-else'), "default", "cannot forge log fields");
  assert.equal(normaliseTier(undefined), "default");
  assert.equal(normaliseTier({}), "default");
});
