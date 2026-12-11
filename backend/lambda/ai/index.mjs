// AI drafting: notes, letters and checks through Amazon Bedrock EU inference profiles.
// Streams the reply back so the app can show "Writing the note: …" as it goes.
// Never logs prompts or replies: they contain patient information.
import { CognitoJwtVerifier } from "aws-jwt-verify";
import { BedrockRuntimeClient, ConverseStreamCommand } from "@aws-sdk/client-bedrock-runtime";
import { routeFeature } from "../shared/ai-policy.mjs";
import { NEVER_INVENT } from "../shared/boundary.mjs";
import { consumeDraftStream } from "../shared/ai-stream.mjs";
import { founderAdmission, founderGenerationCounter, founderModelAllowed } from "../shared/founder-admission.mjs";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));

const verifier = CognitoJwtVerifier.create({
  userPoolId: process.env.USER_POOL_ID,
  tokenUse: "access",
  clientId: process.env.CLIENT_ID,
});
// London Sonnet allows 5 requests a minute for the whole account: wait and retry a throttled call (up to 6 tries,
// adaptive back-off) instead of failing the clinician's request at once.
const bedrock = new BedrockRuntimeClient({ maxAttempts: 6, retryMode: "adaptive" });
const founderMode = process.env.FOUNDER_TEST_ONLY === "true";
const founderBedrock = founderMode ? new BedrockRuntimeClient({
  region: "eu-west-2", endpoint: "https://bedrock-runtime.eu-west-2.amazonaws.com", maxAttempts: 1,
}) : null;

// The app asks for a tier, never a model: model choice stays on the server.
const MAX_PROMPT_CHARS = 400_000;
const MAX_IMAGES = 6;
const MAX_IMAGE_BYTES = 3_750_000;
const IMAGE_FORMATS = new Set(["jpeg", "png", "webp", "gif"]);
const JSON_SYSTEM = "Reply with one valid JSON object only. No prose before or after it, and no code fences.";
const FOUNDER_SCOPE = "Document the fictional consultation only. Distinguish recorded clinical decisions from missing documentation. Do not add or judge clinical findings, diagnoses, treatments, investigations, prescriptions, referrals or urgency. Draft for clinician review.";

// Features the pilot allows (comma-separated feature names). Unset means every feature the plan includes.
const PILOT_FEATURES = (process.env.PILOT_FEATURES || "").split(",").map(x => x.trim()).filter(Boolean);

export const handler = awslambda.streamifyResponse(async (event, responseStream) => {
  let out;
  const open = (statusCode) => {
    out = awslambda.HttpResponseStream.from(responseStream, {
      statusCode,
      headers: { "content-type": "application/x-ndjson", "cache-control": "no-store" },
    });
    return out;
  };
  const send = (obj) => out.write(JSON.stringify(obj) + "\n");
  const fail = (statusCode, code, message) => { open(statusCode); send({ t: "error", code, message }); out.end(); };

  // 1. Who is asking: a valid, unexpired dentomic access token is required.
  let claims;
  try {
    const auth = event.headers?.authorization || event.headers?.Authorization || "";
    claims = await verifier.verify(auth.replace(/^Bearer\s+/i, ""));
  } catch {
    return fail(401, "not_signed_in", "Sign in again.");
  }
  const admission = founderMode ? founderAdmission(claims, process.env) : null;
  if (founderMode && !admission) return fail(403, "founder_access_required", "Founder testing access is closed.");

  // 2. What they want.
  let body;
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString("utf8") : event.body || "";
    body = JSON.parse(raw);
  } catch {
    return fail(400, "bad_request", "Request body must be JSON.");
  }
  const prompt = typeof body.prompt === "string" ? body.prompt : "";
  if (!prompt.trim() || prompt.length > MAX_PROMPT_CHARS ||
    founderMode && Buffer.byteLength(prompt + JSON_SYSTEM + FOUNDER_SCOPE) + 1024 > 36000)
    return fail(400, "bad_request", "Prompt missing or too long.");
  if (founderMode && body.images?.length) return fail(400, "bad_image", "Images are unavailable in founder testing.");
  const feature = body.feature ?? "notes";
  if (typeof feature !== "string" || feature.length > 32) return fail(400,"bad_request","Invalid feature.");
  if (PILOT_FEATURES.length && !PILOT_FEATURES.includes(feature)) return fail(403,"feature_disabled","This feature is switched off for the pilot.");
  let route, modelId, plan;
  try {
    const pk = claims.sub;
    const item = (await db.send(new GetCommand({TableName:process.env.ENTITLEMENTS_TABLE,Key:{pk,sk:"plan"},ConsistentRead:true}))).Item;
    plan = item?.status === "active" ? item.plan : "free";
    route = routeFeature(feature,plan);
    if (!route) return fail(403,"subscription_required","This feature is not included in your plan.");
    modelId = process.env[`MODEL_${route.modelKey}`];
    if (!modelId || founderMode && !founderModelAllowed(modelId, process.env.AWS_REGION))
      return fail(503,"model_unavailable","Model not configured.");
    if (body.images?.length && plan !== "elite") return fail(403,"subscription_required","Images require Elite.");
  } catch { return fail(503,"account_unavailable","Account service unavailable."); }

  const content = [];
  const images = Array.isArray(body.images) ? body.images.slice(0, MAX_IMAGES) : [];
  for (const img of images) {
    const format = String(img?.format || "").toLowerCase().replace("jpg", "jpeg");
    if (!IMAGE_FORMATS.has(format) || typeof img.data !== "string") return fail(400, "bad_image", "Unsupported image.");
    const bytes = Buffer.from(img.data, "base64");
    if (bytes.length > MAX_IMAGE_BYTES) return fail(413, "image_too_large", "An image is too large.");
    content.push({ image: { format, source: { bytes } } });
  }
  content.push({ text: prompt });

  // Reserve an attempt atomically before inference. Failed attempts also count.
  try {
    const now = new Date(); const month = now.toISOString().slice(0,7);
    if (admission) {
      await db.send(new UpdateCommand(founderGenerationCounter(process.env.ENTITLEMENTS_TABLE, admission)));
    }
    await db.send(new UpdateCommand({TableName:process.env.ENTITLEMENTS_TABLE,Key:{pk:claims.sub,sk:`usage#${month}`},
      UpdateExpression:"SET expiresAt = if_not_exists(expiresAt,:expiry) ADD #bucket :one",
      ConditionExpression:"attribute_not_exists(#bucket) OR #bucket < :limit",
      ExpressionAttributeNames:{"#bucket":route.bucket},ExpressionAttributeValues:{":one":1,":limit":route.limit,":expiry":Math.floor(Date.now()/1000)+90*86400}}));
  } catch(e) { return fail(e.name === "ConditionalCheckFailedException" ? 429 : 503,e.name === "ConditionalCheckFailedException" ? "usage_limit" : "account_unavailable","Usage allowance or account service unavailable."); }
  const started = Date.now();
  // 3. Ask the model and stream the reply.
  try {
    if (admission && Date.now() >= admission.cutoff)
      return fail(403, "founder_access_required", "Founder testing access is closed.");
    const systemInstruction = [NEVER_INVENT, founderMode ? FOUNDER_SCOPE : "", body.json ? JSON_SYSTEM : ""].filter(Boolean).join("\n\n");
    const maxTokens = Math.min(Math.max(Number.isFinite(body.maxTokens) ? body.maxTokens : route.maxTokens, 128),
      route.maxTokens, founderMode ? (feature === "consent" ? 5000 : 4000) : Infinity);
    const res = await (founderBedrock || bedrock).send(new ConverseStreamCommand({
      modelId,
      messages: [{ role: "user", content }],
      ...(systemInstruction ? { system: [{ text: systemInstruction }] } : {}),
      inferenceConfig: { maxTokens, temperature: 0.2 },
    }));
    open(200);
    const result = await consumeDraftStream(res.stream, send);
    if (result.t === "error") {
      send({ t: "error", code: result.code, message: "Draft unavailable or incomplete. Retry before use." });
      out.end();
      console.error(JSON.stringify({ stage: "ai-stream-failed", code: result.code }));
      return;
    }
    const { text, stop, usage } = result;
    send({ t: "done", text, stop });
    out.end();
    // Record model and token metrics without user identifiers or draft text.
    console.log(JSON.stringify({ stage: "ai-complete", feature, modelId, latencyMs: Date.now()-started, in: usage?.inputTokens, out: usage?.outputTokens, stop }));
  } catch (e) {
    const name = e?.name || "Error";
    console.error(JSON.stringify({ stage: "ai-failed" }));
    const code = name === "ThrottlingException" ? "rate_limited"
      : name === "AccessDeniedException" ? "model_unavailable"
      : name === "ValidationException" ? "bad_request"
      : "ai_error";
    if (out) { send({ t: "error", code }); out.end(); }
    else fail(code === "rate_limited" ? 429 : 502, code, "The AI service didn't answer.");
  }
});
