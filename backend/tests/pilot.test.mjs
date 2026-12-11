// Pilot hardening (11 Dec 2026): Soniox recording grants, the never-invent boundary,
// the clinician's retention choice and clinician isolation on the data API.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeHandler as makeRecording, contextTerms, SONIOX_EU_API, MODEL } from "../lambda/recording/index.mjs";
import { makeHandler as makeData } from "../lambda/data/index.mjs";
import { NEVER_INVENT } from "../lambda/shared/boundary.mjs";
import { clampRetention, MAX_DAYS, DEFAULT_DAYS } from "../lambda/shared/retention.mjs";
import { routeFeature } from "../lambda/shared/ai-policy.mjs";
import { makeS3, makeDdb, env, authed } from "./helpers.mjs";

// ---------- a tiny DynamoDB double that understands the grant counter ----------
function counterDb({ plan } = {}) {
  const rows = new Map();
  if (plan) rows.set("u1|plan", { pk: "u1", sk: "plan", status: "active", plan });
  return {
    rows,
    async send(cmd) {
      const n = cmd.constructor.name, i = cmd.input;
      if (n === "GetCommand") return { Item: rows.get(`${i.Key.pk}|${i.Key.sk}`) };
      if (n === "UpdateCommand") {
        const k = `${i.Key.pk}|${i.Key.sk}`; const cur = rows.get(k) || {};
        if ((cur.grants ?? 0) >= i.ExpressionAttributeValues[":limit"]) throw Object.assign(new Error("cond"), { name: "ConditionalCheckFailedException" });
        rows.set(k, { ...cur, grants: (cur.grants ?? 0) + 1, expiresAt: cur.expiresAt ?? i.ExpressionAttributeValues[":exp"] });
        return {};
      }
      throw new Error("unexpected " + n);
    },
  };
}
const sonioxOk = (calls) => async (url, init) => {
  calls.push({ url, body: JSON.parse(init.body), auth: init.headers.authorization });
  return { ok: true, status: 201, json: async () => ({ api_key: "snx_temp_" + "A".repeat(40), expires_at: new Date(Date.now() + 60_000).toISOString() }) };
};
const rec = (sub, op, sessionId = "sess-1", body = { purpose: "consultation" }) =>
  ({ requestContext: { authorizer: { jwt: { claims: { sub } } } }, pathParameters: { sessionId, op }, body: JSON.stringify(body) });
const recEnv = (over = {}) => ({ ENTITLEMENTS_TABLE: "ent", TRANSCRIPTION_PROVIDER: "soniox", GRANTS_PER_DAY: "3", ...over });

test("recording policy names Soniox EU real-time and nothing else", async () => {
  const h = makeRecording({ db: counterDb(), getSecret: async () => "k", env: recEnv() });
  const r = await h(rec("u1", "policy"));
  assert.equal(r.statusCode, 200);
  const p = JSON.parse(r.body);
  assert.deepEqual([p.provider, p.region, p.model, p.mode, p.sessionId], ["soniox", "eu", MODEL, "realtime", "sess-1"]);
});

test("a grant is a single-use EU key with a session cap; the long-lived key never leaves the server", async () => {
  const calls = [];
  const h = makeRecording({ db: counterDb(), getSecret: async () => "LONG-LIVED-SECRET", fetchImpl: sonioxOk(calls), env: recEnv() });
  const r = await h(rec("u1", "grant"));
  assert.equal(r.statusCode, 200);
  const g = JSON.parse(r.body);
  assert.equal(calls[0].url, SONIOX_EU_API);
  assert.equal(calls[0].body.single_use, true);
  assert.equal(calls[0].body.usage_type, "transcribe_websocket");
  assert.ok(calls[0].body.max_session_duration_seconds <= 7200);
  assert.ok(!JSON.stringify(calls[0].body).includes("u1"), "Soniox sees a hashed reference, not the clinician id");
  assert.equal(g.singleUse, true); assert.equal(g.credentialType, "temporary"); assert.equal(g.region, "eu");
  assert.ok(!r.body.includes("LONG-LIVED-SECRET"));
  assert.ok(Array.isArray(g.context.terms) && g.context.terms.length > 0);
});

test("grants are capped per clinician per day, and a failed mint still counts", async () => {
  const db = counterDb();
  let n = 0;
  const failing = async () => { n++; return { ok: false, status: 500, json: async () => ({}) }; };
  const h = makeRecording({ db, getSecret: async () => "k", fetchImpl: failing, env: recEnv({ GRANTS_PER_DAY: "2" }) });
  assert.equal((await h(rec("u1", "grant"))).statusCode, 502);
  assert.equal((await h(rec("u1", "grant"))).statusCode, 502);
  assert.equal((await h(rec("u1", "grant"))).statusCode, 429);
  assert.equal(n, 2, "no third call to the provider once the cap is reached");
});

test("recording refuses unsigned, malformed and wrong-provider requests", async () => {
  const h = makeRecording({ db: counterDb(), getSecret: async () => "k", fetchImpl: sonioxOk([]), env: recEnv() });
  assert.equal((await h({ pathParameters: { sessionId: "s", op: "grant" } })).statusCode, 401);
  assert.equal((await h(rec("u1", "grant", "../etc"))).statusCode, 400);
  assert.equal((await h(rec("u1", "delete"))).statusCode, 400);
  assert.equal((await h(rec("u1", "grant", "s", { purpose: "marketing" }))).statusCode, 400);
  const off = makeRecording({ db: counterDb(), getSecret: async () => "k", env: recEnv({ TRANSCRIPTION_PROVIDER: "speechmatics" }) });
  assert.equal((await off(rec("u1", "grant"))).statusCode, 409);
});

test("finalise stores nothing and never logs the transcript", async () => {
  const logged = []; const orig = console.log; console.log = (m) => logged.push(String(m));
  try {
    const h = makeRecording({ db: counterDb(), getSecret: async () => "k", env: recEnv() });
    const r = await h(rec("u1", "finalise", "sess-1", { purpose: "consultation", text: "Patient allergic to penicillin", complete: true }));
    assert.equal(r.statusCode, 200);
  } finally { console.log = orig; }
  assert.ok(logged.every((l) => !l.includes("penicillin")));
});

test("context terms stay inside the limits the browser enforces", () => {
  const t = contextTerms();
  assert.ok(t.length <= 232 && t.every((x) => x.length <= 120));
  assert.ok(Buffer.byteLength(JSON.stringify(t)) <= 9500);
  assert.equal(new Set(t.map((x) => x.toLowerCase())).size, t.length);
});

test("the never-invent boundary covers the high-risk categories", () => {
  for (const w of ["Never invent", "allergies", "teeth", "consent", "referrals", "medicines", "not recorded", "diagnosis"]) {
    assert.ok(NEVER_INVENT.includes(w), `boundary mentions ${w}`);
  }
  assert.match(NEVER_INVENT, /wobble the tooth out/);
  assert.match(NEVER_INVENT, /appointment is booked/);
  assert.match(NEVER_INVENT, /rather than writing nil/);
  assert.match(NEVER_INVENT, /no rush/);
});

test("retention follows the clinician's choice with a 30-day ceiling and a 7-day default", () => {
  assert.equal(MAX_DAYS, 30); assert.equal(DEFAULT_DAYS, 7);
  for (const d of [1, 3, 7, 14, 30]) assert.equal(clampRetention(d), d);
  for (const d of [0, 2, 31, 365, -1, "30x", undefined, null]) assert.equal(clampRetention(d), 7);
});

test("a note saved with a 30-day choice expires at 30 days; an invalid choice falls back to 7", async () => {
  const db = makeDdb(); const now = 1_800_000_000;
  const h = makeData({ db, s3: makeS3(), env: env(), now: () => now });
  const save = (id, body) => h(authed("u1", { routeKey: "PUT /data/{col}/{id}", pathParameters: { col: "user", id }, body: JSON.stringify(body) }));
  const a = JSON.parse((await save("n30", { data: { transcript: "x" }, retentionDays: 30 })).body);
  const b = JSON.parse((await save("nbad", { data: { transcript: "x" }, retentionDays: 365 })).body);
  assert.equal(a.expiresAt, now + 30 * 86400);
  assert.equal(b.expiresAt, now + 7 * 86400);
  // A later save with a longer choice cannot push the clock past the ceiling.
  const c = JSON.parse((await save("n30", { data: { transcript: "y" }, retentionDays: 30 })).body);
  assert.ok(c.expiresAt <= now + 30 * 86400);
  // A note first saved for 7 days keeps its 7-day deletion date even if re-saved with 30 (found in staging E2E, 11 Dec).
  const d = JSON.parse((await save("nbad", { data: { transcript: "z" }, retentionDays: 30 })).body);
  assert.equal(d.expiresAt, now + 7 * 86400);
  // A shorter choice brings it forward.
  const e = JSON.parse((await save("n30", { data: { transcript: "w" }, retentionDays: 1 })).body);
  assert.equal(e.expiresAt, now + 1 * 86400);
});

test("clinician isolation: B cannot list, overwrite or delete A's notes", async () => {
  const db = makeDdb([{ pk: "A#user", sk: "n1", d: JSON.stringify({ transcript: "A's consultation" }), cAt: 1, expiresAt: 4_000_000_000 }]);
  const h = makeData({ db, s3: makeS3(), env: env(), now: () => 1_800_000_000 });
  const asB = (extra) => h(authed("B", extra));
  const list = JSON.parse((await asB({ routeKey: "GET /data/{col}", pathParameters: { col: "user" } })).body);
  assert.equal(list.docs.length, 0, "B sees none of A's documents");
  await asB({ routeKey: "PUT /data/{col}/{id}", pathParameters: { col: "user", id: "n1" }, body: JSON.stringify({ data: { transcript: "B" } }) });
  assert.equal(JSON.parse(db.get("A#user", "n1").d).transcript, "A's consultation", "B's write lands in B's own space");
  await asB({ routeKey: "DELETE /data/{col}/{id}", pathParameters: { col: "user", id: "n1" } });
  assert.ok(db.get("A#user", "n1"), "A's note survives B's delete");
});

test("all features are on for the pilot (11 Dec founder decision) and each is routed for the elite plan", async () => {
  const { readFileSync } = await import("node:fs");
  const stages = JSON.parse(readFileSync(new URL("../cdk.json", import.meta.url), "utf8")).context.stages;
  for (const st of Object.values(stages)) assert.equal(st.pilotFeatures, "", "empty list = every feature the plan includes");
  for (const f of ["notes", "quick", "letter", "letterReview", "templates", "lens", "check", "consent", "coach", "perio", "translate", "complex"])
    assert.ok(routeFeature(f, "elite"), `${f} exists in the policy`);
});

test("the Soniox key is read whether stored as plain text or JSON", async () => {
  const { secretKey } = await import("../lambda/recording/index.mjs");
  assert.equal(secretKey(" abc123 \n"), "abc123");
  assert.equal(secretKey('{"api_key":"abc123"}'), "abc123");
  assert.equal(secretKey('{"SONIOX_API_KEY":"abc123"}'), "abc123");
  assert.equal(secretKey('{"whatever":"abc123"}'), "abc123");
  assert.equal(secretKey('{"a":"x","b":"y"}'), "");
  assert.equal(secretKey("{not json"), "");
});
