// Live consultation transcription with Soniox (EU region).
//
// The browser asks this function for a recording policy, then for a single-use temporary Soniox key,
// and streams microphone audio straight to Soniox's EU endpoint. The long-lived Soniox key never
// leaves AWS. Soniox keeps nothing from a real-time stream, and dentomic does not store the audio:
// the transcript comes back to the browser and is saved with the note like any other text.
//
// Routes (all behind the Cognito JWT authoriser):
//   POST /recording/{sessionId}/policy    which provider, model and region the session will use
//   POST /recording/{sessionId}/grant     a single-use EU key, capped per clinician per day
//   POST /recording/{sessionId}/finalise  acknowledgement only; the transcript is not sent or stored here
//
// Never logs transcripts, keys, request bodies or clinician identifiers.
import { createHash } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { SecretsManagerClient, GetSecretValueCommand } from "@aws-sdk/client-secrets-manager";
import { dentalVocabulary } from "../shared/dental-vocabulary.mjs";
import { founderAdmission } from "../shared/founder-admission.mjs";

export const SONIOX_EU_API = "https://api.eu.soniox.com/v1/auth/temporary-api-key";
export const MODEL = "stt-rt-v6";
const SESSION_RE = /^[A-Za-z0-9_-]{1,100}$/;
const PURPOSES = new Set(["consultation", "perio"]);
const OPS = new Set(["policy", "grant", "finalise"]);

const reply = (statusCode, body) => ({ statusCode, headers: { "content-type": "application/json", "cache-control": "no-store" }, body: JSON.stringify(body) });

// Soniox context terms: at most 232 strings of up to 120 characters and under 9,500 bytes in total
// (the browser rejects anything larger).
export function contextTerms(vocab = dentalVocabulary) {
  const terms = [];
  const seen = new Set();
  for (const v of vocab) {
    const t = String(v?.content || "").trim();
    if (!t || t.length > 120 || seen.has(t.toLowerCase())) continue;
    const next = [...terms, t];
    if (next.length > 232 || Buffer.byteLength(JSON.stringify(next)) > 9000) break;
    terms.push(t); seen.add(t.toLowerCase());
  }
  return terms;
}

export function makeHandler({ db, fetchImpl = (...a) => fetch(...a), getSecret, env = process.env, now = () => Date.now() }) {
  const revision = env.RECORDING_REVISION || "soniox-eu-v6-1";
  const maxSession = Math.min(Math.max(parseInt(env.MAX_SESSION_SECONDS || "5400", 10) || 5400, 60), 7200);
  const dailyLimit = Math.max(parseInt(env.GRANTS_PER_DAY || "60", 10) || 60, 1);
  const terms = contextTerms();

  async function plan(sub) {
    if (!env.ENTITLEMENTS_TABLE) return "free";
    const item = (await db.send(new GetCommand({ TableName: env.ENTITLEMENTS_TABLE, Key: { pk: sub, sk: "plan" }, ConsistentRead: true }))).Item;
    return item?.status === "active" ? item.plan : "free";
  }

  // Reserve one grant for today before minting. A failed mint still counts, so a broken client
  // cannot loop on the provider.
  async function reserveGrant(sub) {
    const day = new Date(now()).toISOString().slice(0, 10);
    await db.send(new UpdateCommand({
      TableName: env.ENTITLEMENTS_TABLE,
      Key: { pk: sub, sk: `usage#recording#${day}` },
      UpdateExpression: "SET expiresAt = if_not_exists(expiresAt, :exp) ADD grants :one",
      ConditionExpression: "attribute_not_exists(grants) OR grants < :limit",
      ExpressionAttributeValues: { ":one": 1, ":limit": dailyLimit, ":exp": Math.floor(now() / 1000) + 3 * 86400 },
    }));
  }

  return async function handler(event) {
    const claims = event.requestContext?.authorizer?.jwt?.claims;
    const sub = claims?.sub;
    if (!sub) return reply(401, { code: "not_signed_in" });
    if (env.FOUNDER_TEST_ONLY === "true" && !founderAdmission(claims, env, now())) return reply(403, { code: "founder_access_required" });
    if (env.TRANSCRIPTION_PROVIDER && env.TRANSCRIPTION_PROVIDER !== "soniox") return reply(409, { code: "provider_not_selected" });

    const sessionId = event.pathParameters?.sessionId || "";
    const op = event.pathParameters?.op || "";
    if (!SESSION_RE.test(sessionId) || !OPS.has(op)) return reply(400, { code: "bad_request" });
    let body = {};
    try { if (event.body) body = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body); }
    catch { return reply(400, { code: "bad_request" }); }
    const purpose = body.purpose || "consultation";
    if (!PURPOSES.has(purpose)) return reply(400, { code: "bad_request" });

    try {
      if (op === "policy") {
        return reply(200, { sessionId, purpose, mode: "realtime", provider: "soniox", model: MODEL, region: "eu", revision });
      }

      if (op === "finalise") {
        // Nothing is stored: the browser saves the transcript with the note through the data API.
        const chars = typeof body.text === "string" ? body.text.length : 0;
        console.log(JSON.stringify({ stage: "recording-finalised", complete: body.complete === true, chars }));
        return reply(200, { sessionId, acknowledged: true });
      }

      // op === "grant"
      if (!["free", "hygienist", "premium", "elite"].includes(await plan(sub))) return reply(403, { code: "subscription_required" });
      try { await reserveGrant(sub); }
      catch (e) { if (e?.name === "ConditionalCheckFailedException") return reply(429, { code: "recording_limit" }); throw e; }

      const key = await getSecret();
      const res = await fetchImpl(SONIOX_EU_API, {
        method: "POST",
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
        body: JSON.stringify({
          usage_type: "transcribe_websocket",
          expires_in_seconds: 60,
          single_use: true,
          max_session_duration_seconds: maxSession,
          // Pseudonymous: a hash of the clinician id, so Soniox usage logs can be reconciled without identifying anyone.
          client_reference_id: createHash("sha256").update(`dentomic:${sub}`).digest("hex").slice(0, 24),
        }),
      });
      if (!res.ok) {
        console.error(JSON.stringify({ stage: "recording-grant", status: res.status }));
        return reply(502, { code: res.status === 429 ? "rate_limited" : "transcription_unavailable" });
      }
      const j = await res.json();
      if (typeof j?.api_key !== "string" || !Number.isFinite(Date.parse(j?.expires_at))) return reply(502, { code: "transcription_unavailable" });
      return reply(200, {
        sessionId, purpose, revision,
        provider: "soniox", region: "eu", model: MODEL,
        credentialType: "temporary", usageType: "transcribe_websocket", singleUse: true,
        maxSessionSeconds: maxSession,
        expiresAt: new Date(j.expires_at).toISOString(),
        temporaryKey: j.api_key,
        context: { terms },
      });
    } catch (e) {
      console.error(JSON.stringify({ stage: "recording-failed", error: e?.name || "Error" }));
      return reply(500, { code: "server_error" });
    }
  };
}

// The key may be stored as plain text or as JSON ({"api_key": "..."} or similar), as the console writes it.
export function secretKey(raw) {
  const text = String(raw || "").trim();
  if (!text.startsWith("{")) return text;
  try {
    const j = JSON.parse(text);
    for (const k of ["api_key", "apiKey", "SONIOX_API_KEY", "soniox_api_key", "key", "value"]) if (typeof j[k] === "string" && j[k].trim()) return j[k].trim();
    const only = Object.values(j).filter((v) => typeof v === "string" && v.trim());
    return only.length === 1 ? only[0].trim() : "";
  } catch { return ""; }
}

let cached;
const sm = new SecretsManagerClient({});
async function getSecret() {
  if (cached && cached.at > Date.now() - 10 * 60_000) return cached.value;
  const r = await sm.send(new GetSecretValueCommand({ SecretId: process.env.SONIOX_SECRET_ID }));
  cached = { value: secretKey(r.SecretString), at: Date.now() };
  return cached.value;
}

export const handler = makeHandler({
  db: DynamoDBDocumentClient.from(new DynamoDBClient({})),
  getSecret,
});
