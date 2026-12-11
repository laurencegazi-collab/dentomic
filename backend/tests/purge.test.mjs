// The nightly run. The counters are the evidence that the seven-day rule works, so the tests
// care as much about what the counters SAY as about what gets deleted — in particular that a
// supplier outage is never reported as a clean sweep.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeHandler as makePurge } from "../lambda/purge/index.mjs";
import { tombKey, smJobKey, smSessionKey, CONTROL_PREFIX } from "../lambda/shared/audio.mjs";
import { makeS3, makeDdb, env, installSpeechmatics, OLD, FRESH, HOUR } from "./helpers.mjs";

const S1 = "aaaaaaaaaaaa1";
const S2 = "bbbbbbbbbbbb2";
const old = (sub, s, n = 0) => ({ Key: `${sub}/${s}/${String(n).padStart(4, "0")}.webm`, LastModified: OLD() });
const fresh = (sub, s, n = 0) => ({ Key: `${sub}/${s}/${String(n).padStart(4, "0")}.webm`, LastModified: FRESH() });
const past = Math.floor(Date.now() / 1000) - 10;
const future = Math.floor(Date.now() / 1000) + 10_000;

const jobOld = (id, ref) => ({ id, created_at: new Date(Date.now() - 5 * HOUR).toISOString(), config: { tracking: { reference: ref } } });

test("an unreadable job list is not reported as a clean sweep", async () => {
  const sm = installSpeechmatics({ listStatus: 503 });
  try {
    const s3 = makeS3([]);
    const db = makeDdb([]);
    const c = await makePurge({ db, s3, env: env() })();
    assert.equal(c.smListComplete, false, "we could not find out what there was to clean");
    assert.equal(c.smJobsSeen, 0);
    assert.equal(c.supplierCleanupComplete, false, "and the run must not claim otherwise");
  } finally { sm.restore(); }
});

test("a genuinely empty job list is a clean sweep", async () => {
  const sm = installSpeechmatics({ jobs: [] });
  try {
    const c = await makePurge({ db: makeDdb([]), s3: makeS3([]), env: env() })();
    assert.equal(c.smListComplete, true);
    assert.equal(c.smJobsSeen, 0);
    assert.equal(c.supplierCleanupComplete, true);
  } finally { sm.restore(); }
});

test("a stale job that will not delete is counted and queued, not dropped", async () => {
  const sm = installSpeechmatics({ jobs: [jobOld("j1", `u1/${S1}`)], deleteStatus: 500, deleteFailTimes: 99 });
  try {
    const s3 = makeS3([]);
    const c = await makePurge({ db: makeDdb([]), s3, env: env() })();
    assert.equal(c.smJobsStale, 1);
    assert.equal(c.smJobsDeleted, 0);
    assert.equal(c.smJobsFailed, 1);
    assert.equal(c.supplierCleanupComplete, false);
    assert.ok(s3.store.has(smJobKey("j1")), "written down so tomorrow's run tries again");
  } finally { sm.restore(); }
});

test("a transient failure is retried within the same attempt", async () => {
  const sm = installSpeechmatics({ jobs: [jobOld("j1", `u1/${S1}`)], deleteFailTimes: 2 });
  try {
    const c = await makePurge({ db: makeDdb([]), s3: makeS3([]), env: env() })();
    assert.equal(c.smJobsDeleted, 1, "third attempt succeeded");
    assert.equal(sm.calls.deletes.length, 3);
    assert.equal(c.supplierCleanupComplete, true);
  } finally { sm.restore(); }
});

test("a queued job delete is drained on the next run and the marker removed", async () => {
  const sm = installSpeechmatics({ jobs: [] });
  try {
    const s3 = makeS3([{ Key: smJobKey("j7"), Body: JSON.stringify({ jobId: "j7", attempts: 1 }) }]);
    const c = await makePurge({ db: makeDdb([]), s3, env: env() })();
    assert.equal(c.smPendingJobs, 1);
    assert.equal(c.smPendingJobsCleared, 1);
    assert.ok(!s3.store.has(smJobKey("j7")));
  } finally { sm.restore(); }
});

test("a queued job delete that keeps failing increments its attempt count", async () => {
  const sm = installSpeechmatics({ jobs: [], deleteStatus: 503, deleteFailTimes: 99 });
  try {
    const s3 = makeS3([{ Key: smJobKey("j7"), Body: JSON.stringify({ jobId: "j7", attempts: 3 }) }]);
    const c = await makePurge({ db: makeDdb([]), s3, env: env() })();
    assert.equal(c.smPendingJobsFailing, 1);
    assert.equal(c.smPendingJobsCleared, 0);
    const saved = JSON.parse(s3.store.get(smJobKey("j7")).Body);
    assert.equal(saved.attempts, 4, "so it can eventually be given up on rather than retried forever");
  } finally { sm.restore(); }
});

test("a queued session sweep is resolved against the job list", async () => {
  const sm = installSpeechmatics({ jobs: [jobOld("j1", `u1/${S1}`), jobOld("j2", `u1/${S2}`)] });
  try {
    const s3 = makeS3([{ Key: smSessionKey("u1", S1), Body: JSON.stringify({ sub: "u1", sessionId: S1, attempts: 1 }) }]);
    const c = await makePurge({ db: makeDdb([]), s3, env: env() })();
    assert.equal(c.smPendingSessionsCleared, 1);
    assert.ok(sm.calls.deletes.includes("j1"), "the session's own job was deleted");
    assert.ok(!s3.store.has(smSessionKey("u1", S1)));
  } finally { sm.restore(); }
});

test("a queued session sweep is left pending while the job list is unreadable", async () => {
  const sm = installSpeechmatics({ throwOnList: true });
  try {
    const s3 = makeS3([{ Key: smSessionKey("u1", S1), Body: JSON.stringify({ sub: "u1", sessionId: S1 }) }]);
    const c = await makePurge({ db: makeDdb([]), s3, env: env() })();
    assert.equal(c.smPendingSessionsFailing, 1);
    assert.ok(s3.store.has(smSessionKey("u1", S1)), "kept: we cannot prove it is clean");
    assert.equal(c.supplierCleanupComplete, false);
  } finally { sm.restore(); }
});

test("expired notes lose their audio first, then the record", async () => {
  const sm = installSpeechmatics({ jobs: [] });
  try {
    const s3 = makeS3([old("u1", S1, 0), old("u1", S1, 1)]);
    const db = makeDdb([{ pk: "u1#user", sk: "n1", d: JSON.stringify({ audioSessions: [S1] }), cAt: 1, expiresAt: past }]);
    const c = await makePurge({ db, s3, env: env() })();
    assert.equal(c.recordsEligible, 1);
    assert.equal(c.objectsDeleted, 2);
    assert.equal(c.recordsDeleted, 1);
    assert.equal(db.get("u1#user", "n1"), undefined);
  } finally { sm.restore(); }
});

test("an expired note whose audio will not delete keeps its record", async () => {
  const sm = installSpeechmatics({ jobs: [] });
  try {
    const key = `u1/${S1}/0000.webm`;
    const s3 = makeS3([{ Key: key, LastModified: OLD() }], { undeletable: new Set([key]) });
    const db = makeDdb([{ pk: "u1#user", sk: "n1", d: JSON.stringify({ audioSessions: [S1] }), cAt: 1, expiresAt: past }]);
    const c = await makePurge({ db, s3, env: env() })();
    assert.equal(c.recordsKeptAudioFailed, 1);
    assert.equal(c.recordsDeleted, 0);
    assert.ok(db.get("u1#user", "n1"), "still named, so tomorrow can try again");
    assert.equal(c.orphanSessions, 0, "and it is not double-counted as an orphan");
  } finally { sm.restore(); }
});

test("orphan audio is swept once it is old enough, and not before", async () => {
  const sm = installSpeechmatics({ jobs: [] });
  try {
    const s3 = makeS3([old("u1", S1), fresh("u1", S2)]);
    const c = await makePurge({ db: makeDdb([]), s3, env: env() })();
    assert.equal(c.orphanSessions, 1);
    assert.equal(c.orphanObjectsDeleted, 1);
    assert.equal(c.orphansTooNew, 1, "a recording in progress is never taken");
    assert.ok(!s3.store.has(`u1/${S1}/0000.webm`));
    assert.ok(s3.store.has(`u1/${S2}/0000.webm`));
  } finally { sm.restore(); }
});

test("control markers are never mistaken for orphaned audio", async () => {
  const sm = installSpeechmatics({ jobs: [] });
  try {
    const s3 = makeS3([{ Key: smJobKey("j1"), Body: "{}", LastModified: OLD() }]);
    const c = await makePurge({ db: makeDdb([]), s3, env: env() })();
    assert.equal(c.orphanSessions, 0, `${CONTROL_PREFIX} is bookkeeping, not a session`);
  } finally { sm.restore(); }
});

test("audio that landed after its session was deleted is swept the same night", async () => {
  const sm = installSpeechmatics({ jobs: [] });
  try {
    // The tombstone is there and a chunk arrived anyway, on a link issued moments earlier.
    const s3 = makeS3([{ Key: tombKey("u1", S1), Body: "1" }, fresh("u1", S1, 3)]);
    const c = await makePurge({ db: makeDdb([]), s3, env: env() })();
    assert.equal(c.tombstones, 1);
    assert.equal(c.tombstoneObjectsDeleted, 1, "not left for 24 hours waiting on the orphan rule");
    assert.ok(!s3.store.has(`u1/${S1}/0003.webm`));
  } finally { sm.restore(); }
});

test("a consultation record that escaped the rule is put back on the clock", async () => {
  const sm = installSpeechmatics({ jobs: [] });
  try {
    // Written by the earlier code with a client-declared type and no expiry at all.
    const db = makeDdb([{ pk: "u1#user", sk: "n1", cAt: 1_700_000_000, d: JSON.stringify({ type: "settings", fields: {}, audioSessions: [S1] }) }]);
    const c = await makePurge({ db, s3: makeS3([]), env: env() })();
    assert.equal(c.recordsMissingExpiry, 1);
    assert.equal(c.recordsExpirySet, 1);
    assert.equal(db.get("u1#user", "n1").expiresAt, 1_700_000_000 + 7 * 86_400);
  } finally { sm.restore(); }
});

test("real settings are left without an expiry", async () => {
  const sm = installSpeechmatics({ jobs: [] });
  try {
    const db = makeDdb([{ pk: "u1#user", sk: "settings", d: JSON.stringify({ type: "settings", retentionDays: 7 }) }]);
    const c = await makePurge({ db, s3: makeS3([]), env: env() })();
    assert.equal(c.recordsMissingExpiry, 0);
    assert.equal(db.get("u1#user", "settings").expiresAt, undefined);
  } finally { sm.restore(); }
});

test("an expiry further out than the rule allows is flagged", async () => {
  const sm = installSpeechmatics({ jobs: [] });
  try {
    const db = makeDdb([{ pk: "u1#user", sk: "n1", cAt: 1_700_000_000, expiresAt: 1_700_000_000 + 31 * 86_400, d: JSON.stringify({ fields: {} }) }]);
    const c = await makePurge({ db, s3: makeS3([]), env: env() })();
    assert.equal(c.recordsExpiryUnsound, 1);
  } finally { sm.restore(); }
});

test("a dry run reports and changes nothing", async () => {
  const sm = installSpeechmatics({ jobs: [jobOld("j1", `u1/${S1}`)] });
  try {
    const s3 = makeS3([old("u1", S1), { Key: tombKey("u1", S2), Body: "1" }, { Key: smJobKey("j9"), Body: "{}" }]);
    const db = makeDdb([{ pk: "u1#user", sk: "n1", d: JSON.stringify({ audioSessions: [S2] }), cAt: 1, expiresAt: past }]);
    const before = new Set(s3.store.keys());
    const c = await makePurge({ db, s3, env: env() })({ dryRun: true });
    assert.equal(c.dryRun, true);
    assert.equal(c.recordsEligible, 1);
    assert.equal(c.orphanSessions, 1);
    assert.equal(c.smJobsStale, 1);
    assert.equal(c.objectsDeleted, 0);
    assert.equal(c.recordsDeleted, 0);
    assert.equal(c.orphanObjectsDeleted, 0);
    assert.equal(c.smJobsDeleted, 0);
    assert.equal(c.tombstoneObjectsDeleted, 0);
    assert.deepEqual(new Set(s3.store.keys()), before, "nothing in the bucket moved");
    assert.ok(db.get("u1#user", "n1"), "and nothing in the table did either");
  } finally { sm.restore(); }
});

test("a live record's audio is never swept as an orphan", async () => {
  const sm = installSpeechmatics({ jobs: [] });
  try {
    const s3 = makeS3([old("u1", S1)]);
    const db = makeDdb([{ pk: "u1#user", sk: "n1", d: JSON.stringify({ audioSessions: [S1] }), cAt: 1, expiresAt: future }]);
    const c = await makePurge({ db, s3, env: env() })();
    assert.equal(c.orphanSessions, 0);
    assert.ok(s3.store.has(`u1/${S1}/0000.webm`));
  } finally { sm.restore(); }
});

// Heartbeats feed the "missing run" alarms carried over from the live 2 Dec stack.
const captureLogs = async (fn) => {
  const out = [], err = [], l = console.log, e = console.error;
  console.log = (s) => out.push(String(s)); console.error = (s) => err.push(String(s));
  try { await fn(); } finally { console.log = l; console.error = e; }
  return { out: out.join("\n"), err: err.join("\n") };
};

test("a clean scheduled run logs its heartbeat; an unscheduled run does not", async () => {
  const sm = installSpeechmatics({ jobs: [] });
  try {
    const h = makePurge({ db: makeDdb([]), s3: makeS3([]), env: env() });
    const nightly = await captureLogs(() => h({ scheduled: true, mode: "nightly" }));
    assert.match(nightly.out, /"heartbeat":"nightly_purge_success"/);
    const hourly = await captureLogs(() => h({ scheduled: true, mode: "supplier" }));
    assert.match(hourly.out, /"heartbeat":"hourly_supplier_success"/);
    const manual = await captureLogs(() => h({}));
    assert.doesNotMatch(manual.out, /heartbeat/);
  } finally { sm.restore(); }
});

test("a run that cannot prove the clean-up raises the retention alert and no heartbeat", async () => {
  const sm = installSpeechmatics({ listStatus: 503 });
  try {
    const logs = await captureLogs(() => makePurge({ db: makeDdb([]), s3: makeS3([]), env: env() })({ scheduled: true, mode: "supplier" }));
    assert.doesNotMatch(logs.out, /heartbeat/);
    assert.match(logs.err, /"retentionAlert":"cleanup_failed"/);
    assert.match(logs.err, /"mode":"hourly"/);
  } finally { sm.restore(); }
});
