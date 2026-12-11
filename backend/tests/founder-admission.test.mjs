import assert from "node:assert/strict";
import test from "node:test";
import { founderAdmission, founderGenerationCounter, founderModelAllowed } from "../lambda/shared/founder-admission.mjs";
import { makeHandler as makeDataHandler } from "../lambda/data/index.mjs";
import { makeHandler as makeTranscribeHandler } from "../lambda/transcribe/index.mjs";

const founder = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const now = Date.parse("2026-12-11T14:00:00Z");
const env = {
  FOUNDER_TEST_ONLY: "true", FOUNDER_RUN_ID: "founder-test-r1",
  FOUNDER_END_UTC: "2026-12-18T14:00:00Z", FOUNDER_ALLOWED_SUBS: founder,
};
const event = sub => ({ requestContext: { authorizer: { jwt: { claims: { sub } } } } });

test("founder allowance rejects missing, invalid, foreign and expired admissions", () => {
  assert.ok(founderAdmission({ sub: founder }, env, now));
  assert.equal(founderAdmission({ sub: other }, env, now), null);
  assert.equal(founderAdmission({ sub: founder }, { ...env, FOUNDER_ALLOWED_SUBS: founder + "," }, now), null);
  assert.equal(founderAdmission({ sub: founder }, env, Date.parse(env.FOUNDER_END_UTC)), null);
  assert.equal(founderAdmission({ sub: founder }, { ...env, FOUNDER_END_UTC: "" }, now), null);
});

test("founder inference only accepts direct London Nemotron and shares one cap across subjects", () => {
  const model = "anthropic.claude-sonnet-4-6";
  assert.ok(founderModelAllowed("arn:aws:bedrock:eu-west-2::foundation-model/anthropic.claude-sonnet-4-6", "eu-west-2"));
  assert.equal(founderModelAllowed("eu.anthropic.claude-sonnet-4-6", "eu-west-2"), false);
  assert.ok(founderModelAllowed(model, "eu-west-2"));
  assert.equal(founderModelAllowed(model, "eu-west-1"), false);
  assert.equal(founderModelAllowed("eu.another-model", "eu-west-2"), false);
  const config = { ...env, FOUNDER_ALLOWED_SUBS: [founder, other].join(",") };
  const counters = [founder, other].map(sub => founderGenerationCounter("table", founderAdmission({ sub }, config, now)));
  assert.deepEqual(counters[0], counters[1]);
  assert.equal(counters[0].ExpressionAttributeValues[":limit"], 60);
});

test("founder data guard and legacy transcription closure occur before dependency access", async () => {
  const data = makeDataHandler({ env, now: () => now / 1000 });
  assert.equal((await data(event(other))).statusCode, 403);
  const transcribe = makeTranscribeHandler({ env });
  const blocked = await transcribe(event(founder));
  assert.equal(blocked.statusCode, 403);
  assert.equal(JSON.parse(blocked.body).code, "legacy_transcription_disabled");
});
