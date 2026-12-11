// Used by the founder-only deployment candidate before any record or provider call.
const subject = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const runId = /^[a-z0-9][a-z0-9-]{5,63}$/;
const londonModel = "arn:aws:bedrock:eu-west-2::foundation-model/nvidia.nemotron-super-3-120b";

export function founderAdmission(claims, env, now = Date.now()) {
  const ids = (env.FOUNDER_ALLOWED_SUBS || "").split(",");
  const cutoff = Date.parse(env.FOUNDER_END_UTC || "");
  if (
    env.FOUNDER_TEST_ONLY !== "true" || !runId.test(env.FOUNDER_RUN_ID || "") ||
    !Number.isFinite(now) || !Number.isFinite(cutoff) || now >= cutoff ||
    ids.length > 4 || !ids.every(id => subject.test(id)) || !ids.includes(claims?.sub)
  ) return null;
  return { runId: env.FOUNDER_RUN_ID, cutoff };
}

export function founderModelAllowed(model, region) {
  return region === "eu-west-2" && model === londonModel;
}

export function founderGenerationCounter(table, admission) {
  return {
    TableName: table,
    Key: { pk: "FOUNDER#"+admission.runId, sk: "generation-attempts" },
    UpdateExpression: "ADD attempts :one",
    ConditionExpression: "attribute_not_exists(attempts) OR attempts < :limit",
    ExpressionAttributeValues: { ":one": 1, ":limit": 60 },
  };
}
