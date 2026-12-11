// The seven-day rule: who is on the clock, and whether a save can move it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { classify, expiryFrom, expiryIsSound, MAX_DAYS, DAY } from "../lambda/shared/retention.mjs";
import { makeHandler } from "../lambda/data/index.mjs";
import { makeS3, makeDdb, env, authed } from "./helpers.mjs";

const put = (col, id, data, extra = {}) => authed("u1", {
  routeKey: "PUT /data/{col}/{id}",
  pathParameters: { col, id },
  body: JSON.stringify({ data }),
  ...extra,
});

test("exemption comes from where a document lives, not what it calls itself", () => {
  assert.equal(classify("user", "settings", { type: "settings" }).exempt, true);
  assert.equal(classify("user", "n123", { type: "settings" }).exempt, false, "a note cannot opt out by labelling itself settings");
  assert.equal(classify("user", "n123", { type: "rating" }).exempt, false);
  assert.equal(classify("user", "settings", { draft: "clinical text" }).exempt, false);
  assert.equal(classify("user", "rating#one", { rating: 5, comment: "clinical text" }).exempt, false);
  assert.equal(classify("user", "n123", { type: "rating", audioSessions: ["s".repeat(12)] }).exempt, false, "naming a recording always expires");
  assert.equal(classify("templates", "t1", { body: "wording" }).exempt, true);
  assert.equal(classify("templates", "t1", { transcript: "patient said" }).exempt, false, "a transcript parked in a template is not a library item");
});

test("expiry ceiling", () => {
  const t = 1_700_000_000;
  assert.equal(expiryFrom(t), t + MAX_DAYS * DAY);
  assert.equal(expiryIsSound({ cAt: t, expiresAt: t + MAX_DAYS * DAY }, t), true);
  assert.equal(expiryIsSound({ cAt: t, expiresAt: t + 30 * DAY }, t), false);
  assert.equal(expiryIsSound({ expiresAt: undefined }, t), true);
});

test("repeated saves cannot push the expiry out", async () => {
  const db = makeDdb();
  let clock = 1_700_000_000;
  const handler = makeHandler({ db, s3: makeS3(), env: env(), now: () => clock });

  const first = JSON.parse((await handler(put("user", "n1", { fields: {}, createdAt: "2020-01-01T00:00:00Z" }))).body);
  const firstExpiry = first.expiresAt;
  assert.equal(firstExpiry, clock + MAX_DAYS * DAY);

  // Three days later the client saves again, claiming it was created just now.
  clock += 3 * DAY;
  const second = JSON.parse((await handler(put("user", "n1", { fields: { a: 1 }, createdAt: new Date(clock * 1000).toISOString() }))).body);
  assert.equal(second.expiresAt, firstExpiry, "the clock started once and stays started");

  // And again, with a createdAt in the future for good measure.
  clock += 1 * DAY;
  const third = JSON.parse((await handler(put("user", "n1", { fields: { a: 2 }, createdAt: "2099-01-01T00:00:00Z" }))).body);
  assert.equal(third.expiresAt, firstExpiry);
});

test("a record written before the server kept its own timestamp keeps its original clock", async () => {
  const t0 = 1_700_000_000;
  const legacyExpiry = t0 + MAX_DAYS * DAY;
  // Written by the earlier code: an expiry, no cAt.
  const db = makeDdb([{ pk: "u1#user", sk: "n1", d: JSON.stringify({ fields: {} }), expiresAt: legacyExpiry }]);
  let clock = t0 + 5 * DAY;
  const handler = makeHandler({ db, s3: makeS3(), env: env(), now: () => clock });

  const r = JSON.parse((await handler(put("user", "n1", { fields: { b: 1 } }))).body);
  assert.equal(r.expiresAt, legacyExpiry, "its original seven days, not a fresh seven");
});

test("a note claiming to be settings is still put on the clock", async () => {
  const db = makeDdb();
  const clock = 1_700_000_000;
  const handler = makeHandler({ db, s3: makeS3(), env: env(), now: () => clock });
  const r = JSON.parse((await handler(put("user", "n9", { type: "settings", fields: {}, audioSessions: ["abcdefghij12"] }))).body);
  assert.equal(r.retention, "7d");
  assert.equal(r.expiresAt, clock + MAX_DAYS * DAY);
});

test("real settings carry no expiry at all", async () => {
  const db = makeDdb();
  const handler = makeHandler({ db, s3: makeS3(), env: env(), now: () => 1_700_000_000 });
  const r = JSON.parse((await handler(put("user", "settings", { type: "settings", retentionDays: 7 }))).body);
  assert.equal(r.expiresAt, null);
  assert.equal(db.get("u1#user", "settings").expiresAt, undefined);
});

test("saves never replace the whole item", async () => {
  // Full-item replacement is what let the client's createdAt decide the clock, and what
  // dropped the audio link on the second save. Guard against it coming back.
  const db = makeDdb();
  const handler = makeHandler({ db, s3: makeS3(), env: env(), now: () => 1_700_000_000 });
  await handler(put("user", "n1", { fields: {} }));
  await handler(put("user", "n1", { fields: { a: 1 } }));
  assert.ok(!db.calls.includes("PutCommand"), `expected no PutCommand, saw ${db.calls.join(",")}`);
  assert.ok(db.calls.includes("UpdateCommand"));
});

test("registration profile and later optional details remain account settings", async () => {
  const db = makeDdb();
  const handler = makeHandler({ db, s3: makeS3(), env: env() });
  const profile = { name: "Fictional Clinician", email: "clinician@example.invalid",
    role: "dentist", gdc: "123456", emailVerified: true, onboarded: true };
  const write = (fields) => handler(put("user", "settings", { type: "settings", profile: { ...profile, ...fields } }));
  assert.equal((await write({})).statusCode, 200);
  assert.equal(db.get("u1#user", "settings").expiresAt, undefined);
  const optional = { practice: "Example Practice", practiceAddress: "1 Example Road", practicePhone: "01632 960000",
    qualifications: "Fictional qualification", referralContacts: "Example Clinic",
    referralDefaults: "Endodontics | Example Clinic", profileReminderDismissed: true,
    otherPractices: [{practice: "Second Practice", referralContacts: "Second Specialist", logoPos: "left"}] };
  assert.equal((await write(optional)).statusCode, 200);
  const item = db.get("u1#user", "settings");
  assert.deepEqual(JSON.parse(item.d).profile, { ...profile, ...optional });
  assert.equal(item.expiresAt, undefined);
});

test("contextual Lens aggregate accepts versioned marks without admitting consultation evidence", () => {
  const rating = {
    type:"rating", rubric:"lens-context-1.1-draft", medicalWeight:10, scoreStatus:"qualified",
    at:"2026-12-05T12:00:00Z", tpl:"exam_recall", total:88,
    scores:{medical:null, reasoning:15, planning:7.5}, themes:["planning"], strengths:["reasoning"],
  };
  assert.equal(classify("user", "rating#lens", rating).exempt, true);
  assert.equal(classify("user", "rating#lens", {...rating, medicalWeight:30}).exempt, false);
  assert.equal(classify("user", "rating#lens", {...rating, evidence:{quote:"Fictional excerpt"}}).exempt, false);
});
