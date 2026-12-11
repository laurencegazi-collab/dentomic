// Speechmatics EU1 job helpers. Their batch service keeps the audio, transcript and job
// config for 7 days by default, so every job we create has to be deleted explicitly —
// including jobs that failed, timed out or were abandoned when a browser was closed.
//
// Two rules here, both learned the hard way on 1 Dec 2026:
//   1. A failed delete is never reported as a success, and never silently dropped. Every
//      caller gets the status back and can queue a retry.
//   2. An empty job list and a failed job list are different answers. `listJobs` used to
//      return [] for both, so a Speechmatics outage looked exactly like "nothing to clean"
//      and the nightly sweep reported success while jobs sat there for their full 7 days.
import { SecretsManagerClient, GetSecretValueCommand } from "@aws-sdk/client-secrets-manager";

const sm = new SecretsManagerClient({});
let cached;

// Test seams. The suite swaps these for fakes so nothing reaches the network or Secrets Manager.
export const http = { fetch: (...a) => fetch(...a) };
export const keys = {
  get: async (secretId) => {
    if (!cached) cached = JSON.parse((await sm.send(new GetSecretValueCommand({ SecretId: secretId }))).SecretString).apiKey;
    return cached;
  },
};

export const apiKey = (secretId) => keys.get(secretId);

export async function smFetch(base, secretId, path, init = {}) {
  return http.fetch(base + path, { ...init, headers: { ...(init.headers || {}), authorization: `Bearer ${await keys.get(secretId)}` } });
}

// A job's tracking reference is `{clinicianId}/{sessionId}` so a job can be traced back to
// the consultation it belongs to. Jobs created before this change carry the clinician id alone.
export const jobReference = (sub, sessionId) => `${sub}/${sessionId}`;
export function referenceOwner(reference) {
  const [sub, sessionId] = String(reference || "").split("/");
  return { sub: sub || null, sessionId: sessionId || null };
}

// Worth another attempt later: a network failure, a rate limit, or anything 5xx.
// Not worth retrying: 400 (malformed id) and 401/403 (our key is wrong — retrying all night
// will not fix it, so it is surfaced as a failure instead).
const retryableStatus = (s) => s === 429 || (s >= 500 && s <= 599);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Deletes one job. Returns { ok, status, retryable }.
// A 404 counts as ok: the job is not at Speechmatics any more, which is the outcome we wanted.
export async function deleteJob(base, secretId, jobId) {
  try {
    const r = await smFetch(base, secretId, `/jobs/${encodeURIComponent(jobId)}?force=true`, { method: "DELETE" });
    if (r.ok || r.status === 404) return { ok: true, status: r.status, retryable: false };
    return { ok: false, status: r.status, retryable: retryableStatus(r.status) };
  } catch (e) {
    return { ok: false, status: 0, retryable: true, error: e?.name || "FetchError" };
  }
}

// Same, with a few quick attempts for the transient cases. Used wherever a single pass is the
// only pass — a clinician pressing Delete is not coming back to try again.
export async function deleteJobWithRetry(base, secretId, jobId, { attempts = 3, baseDelayMs = 250 } = {}) {
  let last = { ok: false, status: 0, retryable: true };
  for (let i = 0; i < attempts; i++) {
    last = await deleteJob(base, secretId, jobId);
    if (last.ok || !last.retryable) return { ...last, attempts: i + 1 };
    if (i < attempts - 1) await sleep(baseDelayMs * 2 ** i);
  }
  return { ...last, attempts };
}

export async function getJob(base, secretId, jobId) {
  try {
    const r = await smFetch(base, secretId, `/jobs/${encodeURIComponent(jobId)}`);
    if (!r.ok) return null;
    return (await r.json()).job || null;
  } catch { return null; }
}

// Lists jobs newest first, up to `max`.
// Returns { jobs, complete, error }. `complete` is false when a page could not be fetched or
// when `max` was reached with more still to come — so a caller can tell "there is nothing to
// clean up" apart from "I could not find out what there is to clean up". Never throws.
export async function listJobs(base, secretId, max = 500) {
  const out = [];
  let createdBefore;
  let complete = true;
  let error = null;
  while (out.length < max) {
    const q = new URLSearchParams({ limit: "100" });
    if (createdBefore) q.set("created_before", createdBefore);
    let page;
    try {
      const r = await smFetch(base, secretId, `/jobs?${q}`);
      if (!r.ok) { complete = false; error = `http_${r.status}`; break; }
      page = (await r.json()).jobs;
      if (!Array.isArray(page)) { complete = false; error = "invalid_listing"; break; }
    } catch (e) { complete = false; error = e?.name || "FetchError"; break; }
    if (!page.length) break;
    out.push(...page);
    const last = page[page.length - 1]?.created_at;
    if (!last || last === createdBefore) { if (page.length >= 100) { complete = false; error = "pagination_stalled"; } break; }
    createdBefore = last;
    if (page.length < 100) break;         // last page: the listing is genuinely finished
    if (out.length >= max) complete = false; // hit our own cap, more may remain
  }
  return { jobs: out.slice(0, max), complete, error };
}
