// In-memory doubles for S3, DynamoDB and the Speechmatics HTTP API.
// Nothing here touches AWS or the network. The handlers take their clients as arguments
// (`makeHandler({ db, s3, env })`), so these are passed in directly rather than injected
// through globals — which is what stopped the earlier suite from being runnable.
import { http, keys } from "../lambda/shared/speechmatics.mjs";

export const HOUR = 3600_000;
export const OLD = () => new Date(Date.now() - 50 * HOUR);
export const FRESH = () => new Date();

// ---------------- S3 ----------------
// Keys map to { Body, LastModified }. `undeletable` simulates a delete that reports an error,
// which is how a partial failure is tested.
export function makeS3(keys = [], { undeletable = new Set(), failList = false } = {}) {
  const store = new Map(keys.map((k) => [k.Key, { LastModified: k.LastModified || FRESH(), Body: k.Body ?? "" }]));
  const calls = [];
  return {
    store,
    calls,
    async send(cmd) {
      const n = cmd.constructor.name;
      calls.push(n);
      const i = cmd.input || {};
      if (n === "ListObjectsV2Command") {
        if (failList) throw Object.assign(new Error("list failed"), { name: "ServiceUnavailable" });
        const Prefix = i.Prefix || "";
        return { Contents: [...store.entries()].filter(([k]) => k.startsWith(Prefix)).map(([Key, v]) => ({ Key, LastModified: v.LastModified })) };
      }
      if (n === "DeleteObjectsCommand") {
        const Errors = [];
        for (const { Key } of i.Delete.Objects) { if (undeletable.has(Key)) Errors.push({ Key }); else store.delete(Key); }
        return { Errors };
      }
      if (n === "PutObjectCommand") { store.set(i.Key, { LastModified: FRESH(), Body: String(i.Body ?? "") }); return {}; }
      if (n === "DeleteObjectCommand") { store.delete(i.Key); return {}; }
      if (n === "GetObjectCommand") {
        if (!store.has(i.Key)) throw Object.assign(new Error("no such key"), { name: "NoSuchKey", $metadata: { httpStatusCode: 404 } });
        const v = store.get(i.Key);
        return { Body: { transformToString: async () => String(v.Body ?? "") } };
      }
      throw new Error("unexpected S3 command " + n);
    },
  };
}

// ---------------- DynamoDB (document client) ----------------
// Supports exactly the shapes the handlers use. The UpdateExpression evaluator below covers
// `SET a = :v, b = if_not_exists(b, :v), c = if_not_exists(b, :v) + :n [REMOVE d]`, which is
// the whole grammar the retention clock relies on — including the detail that matters most:
// if_not_exists reads the value as it was *before* this update.
function evalOperand(token, item, values) {
  const t = token.trim();
  const fn = t.match(/^if_not_exists\(\s*([\w.]+)\s*,\s*(:[\w]+)\s*\)$/);
  if (fn) {
    const [, path, val] = fn;
    return item[path] !== undefined ? item[path] : values[val];
  }
  if (t.startsWith(":")) return values[t];
  return item[t];
}

function applyUpdate(item, expr, values) {
  const before = { ...item };
  const out = { ...item };
  const removeAt = expr.search(/\bREMOVE\b/);
  const setPart = (removeAt === -1 ? expr : expr.slice(0, removeAt)).replace(/^\s*SET\s+/i, "");
  const removePart = removeAt === -1 ? "" : expr.slice(removeAt).replace(/^\s*REMOVE\s+/i, "");

  // Split assignments on commas that are not inside parentheses.
  const parts = [];
  let depth = 0, cur = "";
  for (const ch of setPart) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) { parts.push(cur); cur = ""; continue; }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur);

  for (const p of parts) {
    const [lhs, rhs] = p.split("=");
    if (!rhs) continue;
    const terms = rhs.split("+");
    let v = evalOperand(terms[0], before, values);
    for (const extra of terms.slice(1)) v = Number(v) + Number(evalOperand(extra, before, values));
    out[lhs.trim()] = v;
  }
  for (const f of removePart.split(",").map((x) => x.trim()).filter(Boolean)) delete out[f];
  return out;
}

export function makeDdb(items = [], { failWrite = false } = {}) {
  const rows = new Map(items.map((i) => [`${i.pk}|${i.sk}`, { ...i }]));
  const calls = [];
  return {
    rows,
    calls,
    all: () => [...rows.values()],
    get: (pk, sk) => rows.get(`${pk}|${sk}`),
    async send(cmd) {
      const n = cmd.constructor.name;
      calls.push(n);
      const i = cmd.input || {};
      if (n === "GetCommand") return { Item: rows.get(`${i.Key.pk}|${i.Key.sk}`) };
      if (n === "DeleteCommand") { rows.delete(`${i.Key.pk}|${i.Key.sk}`); return {}; }
      if (n === "QueryCommand") {
        const pk = i.ExpressionAttributeValues[":pk"];
        return { Items: [...rows.values()].filter((r) => r.pk === pk) };
      }
      if (n === "ScanCommand") return { Items: [...rows.values()] };
      if (n === "UpdateCommand") {
        if (failWrite) throw Object.assign(new Error("write failed"), { name: "ProvisionedThroughputExceededException" });
        const key = `${i.Key.pk}|${i.Key.sk}`;
        const cur = rows.get(key) || { pk: i.Key.pk, sk: i.Key.sk };
        const next = applyUpdate(cur, i.UpdateExpression, i.ExpressionAttributeValues || {});
        rows.set(key, next);
        return { Attributes: next };
      }
      if (n === "BatchWriteCommand") {
        const table = Object.keys(i.RequestItems)[0];
        for (const req of i.RequestItems[table]) {
          if (req.DeleteRequest) rows.delete(`${req.DeleteRequest.Key.pk}|${req.DeleteRequest.Key.sk}`);
        }
        return { UnprocessedItems: {} };
      }
      throw new Error("unexpected DynamoDB command " + n);
    },
  };
}

// ---------------- Speechmatics ----------------
// Installs a fake over the shared module's `http.fetch` seam and returns a handle with the
// call log, so a test can assert how many delete attempts were made.
export function installSpeechmatics({ jobs = [], listStatus = 200, deleteStatus = 200, deleteFailTimes = 0, throwOnList = false } = {}) {
  const calls = { list: 0, deletes: [], transcript: 0 };
  let failsLeft = deleteFailTimes;
  const original = http.fetch;
  const originalKey = keys.get;
  keys.get = async () => "test-key";       // never reaches Secrets Manager
  http.fetch = async (url, init = {}) => {
    const u = String(url);
    const method = (init.method || "GET").toUpperCase();
    if (u.includes("/jobs?") || /\/jobs$/.test(u.split("?")[0]) && method === "GET") {
      calls.list += 1;
      if (throwOnList) throw Object.assign(new Error("network"), { name: "FetchError" });
      if (listStatus !== 200) return { ok: false, status: listStatus, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({ jobs }) };
    }
    if (method === "DELETE") {
      const id = u.split("/jobs/")[1]?.split("?")[0];
      calls.deletes.push(id);
      if (failsLeft > 0) { failsLeft -= 1; return { ok: false, status: 503, json: async () => ({}) }; }
      if (deleteStatus !== 200) return { ok: false, status: deleteStatus, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({}) };
    }
    if (u.includes("/transcript")) { calls.transcript += 1; return { ok: true, status: 200, text: async () => "words", json: async () => ({results:[{type:"word",start_time:0,end_time:0.5,alternatives:[{content:"words"}]}]}) }; }
    if (method === "POST") return { ok: true, status: 200, json: async () => ({ id: "job-new" }) };
    // Single job fetch
    const id = u.split("/jobs/")[1];
    const job = jobs.find((j) => j.id === id);
    return { ok: !!job, status: job ? 200 : 404, json: async () => ({ job }) };
  };
  return { calls, restore: () => { http.fetch = original; keys.get = originalKey; } };
}

export const env = (over = {}) => ({
  TABLE: "t", BUCKET: "b",
  SM_BASE: "https://fixture.invalid/v2",
  SECRET_ID: "fictional-secret-id",
  SM_MODEL: "melia-1", SM_LANGUAGE: "en",
  SM_RT_KEY_URL: "https://fixture.invalid/v1/api_keys?type=rt",
  ...over,
});

export const authed = (sub, extra = {}) => ({
  requestContext: { authorizer: { jwt: { claims: { sub } } } },
  ...extra,
});
