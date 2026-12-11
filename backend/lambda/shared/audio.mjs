// Shared session-audio helpers, used by the data, transcribe and purge functions.
// One rule everywhere: audio is deleted by key prefix, and a delete is only reported
// as successful once a re-list shows nothing left under that prefix.
import { ListObjectsV2Command, DeleteObjectsCommand, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";

export const SESSION_RE = /^[\w-]{8,64}$/;

// Audio for one consultation always lives at `{clinicianId}/{sessionId}/{seq}.{ext}`,
// so it is reachable from the session id alone and never depends on a stored pointer.
export const sessionPrefix = (sub, sessionId) => `${sub}/${sessionId}/`;

// Small coordination markers live under this prefix, never inside a session's own prefix.
// They hold no clinical content — only ids and attempt counts — and the bucket's 7-day
// lifecycle rule expires them, so nothing here accumulates.
export const CONTROL_PREFIX = "_control/";
export const tombKey = (sub, sessionId) => `${CONTROL_PREFIX}tomb/${sub}/${sessionId}`;
export const smJobKey = (jobId) => `${CONTROL_PREFIX}smjob/${jobId}`;
export const smSessionKey = (sub, sessionId) => `${CONTROL_PREFIX}smsession/${sub}/${sessionId}`;

// A saved note may name its recordings as `audioSessions` (array, current app) or
// `audioSession` (single id, earlier app). Accept both, ignore anything malformed.
export function sessionIdsFrom(data) {
  const raw = []
    .concat(Array.isArray(data?.audioSessions) ? data.audioSessions : [])
    .concat(data?.audioSession ? [data.audioSession] : []);
  return [...new Set(raw.map((x) => String(x || "")).filter((x) => SESSION_RE.test(x)))];
}

export async function listPrefix(s3, Bucket, Prefix) {
  const keys = [];
  let ContinuationToken;
  do {
    const r = await s3.send(new ListObjectsV2Command({ Bucket, Prefix, ContinuationToken }));
    for (const o of r.Contents || []) keys.push(o.Key);
    ContinuationToken = r.NextContinuationToken;
  } while (ContinuationToken);
  return keys;
}

// Deletes every object under a session's prefix, then re-lists to prove it.
// Returns { objectsDeleted, remaining }. remaining > 0 means the delete did NOT succeed.
export async function deleteSessionAudio(s3, Bucket, sub, sessionId) {
  if (!Bucket || !SESSION_RE.test(String(sessionId || ""))) return { objectsDeleted: 0, remaining: 0, skipped: true };
  const Prefix = sessionPrefix(sub, sessionId);
  let objectsDeleted = 0;
  for (let pass = 0; pass < 3; pass++) {
    const keys = await listPrefix(s3, Bucket, Prefix);
    if (!keys.length) break;
    for (let i = 0; i < keys.length; i += 1000) {
      const Objects = keys.slice(i, i + 1000).map((Key) => ({ Key }));
      const r = await s3.send(new DeleteObjectsCommand({ Bucket, Delete: { Objects, Quiet: true } }));
      objectsDeleted += Objects.length - (r.Errors?.length || 0);
    }
  }
  const remaining = (await listPrefix(s3, Bucket, Prefix)).length;
  return { objectsDeleted, remaining };
}

// ---------------- Tombstones ----------------
// A presigned upload link stays valid for its full 15 minutes, so a chunk can land *after* the
// consultation was deleted and recreate audio that nothing names — the exact orphan class the
// sweep had to clear 312 objects of. Deleting a session therefore marks it, every upload link
// request checks the mark, and the nightly run re-sweeps marked sessions to catch anything that
// slipped through on a link issued moments before the mark was written.
export async function markSessionDeleted(s3, Bucket, sub, sessionId) {
  if (!Bucket) return false;
  try {
    await s3.send(new PutObjectCommand({ Bucket, Key: tombKey(sub, sessionId), Body: "1", ContentType: "text/plain" }));
    return true;
  } catch { return false; }
}

// Fails closed: if the check itself errors we treat the session as deleted and refuse the
// upload, because handing out a write link for a session we cannot vouch for is the worse
// outcome. The clinician sees an upload failure; no silent resurrection of deleted audio.
export async function isSessionDeleted(s3, Bucket, sub, sessionId) {
  if (!Bucket) return false;
  try {
    await s3.send(new GetObjectCommand({ Bucket, Key: tombKey(sub, sessionId) }));
    return true;
  } catch (e) {
    const code = e?.name || "";
    if (code === "NoSuchKey" || code === "NotFound" || e?.$metadata?.httpStatusCode === 404) return false;
    return true;
  }
}

export async function listTombstones(s3, Bucket) {
  const out = [];
  let ContinuationToken;
  do {
    const r = await s3.send(new ListObjectsV2Command({ Bucket, Prefix: `${CONTROL_PREFIX}tomb/`, ContinuationToken }));
    for (const o of r.Contents || []) {
      const [, , sub, sessionId] = String(o.Key).split("/");
      if (!sub || !SESSION_RE.test(String(sessionId || ""))) continue;
      out.push({ key: o.Key, sub, sessionId, at: new Date(o.LastModified || 0).getTime() });
    }
    ContinuationToken = r.NextContinuationToken;
  } while (ContinuationToken);
  return out;
}

// ---------------- Pending supplier cleanup ----------------
// Written when a Speechmatics delete fails, so the retry survives the invocation that failed.
// Kept in S3 rather than the notes table so the transcribe function needs no table access.
export async function queueSupplierCleanup(s3, Bucket, Key, info) {
  if (!Bucket) return false;
  try {
    await s3.send(new PutObjectCommand({ Bucket, Key, Body: JSON.stringify(info), ContentType: "application/json" }));
    return true;
  } catch { return false; }
}

export async function readControl(s3, Bucket, Key) {
  try {
    const r = await s3.send(new GetObjectCommand({ Bucket, Key }));
    const text = typeof r.Body?.transformToString === "function" ? await r.Body.transformToString() : String(r.Body ?? "");
    return JSON.parse(text || "{}");
  } catch { return null; }
}

export async function dropControl(s3, Bucket, Key) {
  try { await s3.send(new DeleteObjectCommand({ Bucket, Key })); return true; } catch { return false; }
}

export async function listControl(s3, Bucket, sub) {
  return listPrefix(s3, Bucket, `${CONTROL_PREFIX}${sub}/`);
}

// One pass over the bucket, grouped into sessions. Used by the orphan sweep.
// Control markers are skipped: their keys would otherwise parse as a session and the sweep
// would treat its own bookkeeping as orphaned audio.
export async function listAllSessions(s3, Bucket) {
  const sessions = new Map(); // `${sub}/${sessionId}` -> { sub, sessionId, objects, newest }
  let ContinuationToken;
  do {
    const r = await s3.send(new ListObjectsV2Command({ Bucket, ContinuationToken }));
    for (const o of r.Contents || []) {
      const key = String(o.Key);
      if (key.startsWith(CONTROL_PREFIX)) continue;
      const [sub, sessionId] = key.split("/");
      if (!sub || !sessionId || !SESSION_RE.test(sessionId)) continue;
      const id = `${sub}/${sessionId}`;
      const cur = sessions.get(id) || { sub, sessionId, objects: 0, newest: 0 };
      cur.objects += 1;
      cur.newest = Math.max(cur.newest, new Date(o.LastModified || 0).getTime());
      sessions.set(id, cur);
    }
    ContinuationToken = r.NextContinuationToken;
  } while (ContinuationToken);
  return [...sessions.values()];
}

// Backstop for legacy untagged objects; never touches control markers.
export async function expireOldAudio(s3, Bucket, cutoff) {
  let token, count = 0;
  do {
    const r = await s3.send(new ListObjectsV2Command({ Bucket, ContinuationToken: token }));
    const keys = (r.Contents || []).filter(o => !o.Key.startsWith(CONTROL_PREFIX) && new Date(o.LastModified).getTime() <= cutoff);
    for (let i=0;i<keys.length;i+=1000) {
      const Objects=keys.slice(i,i+1000).map(o=>({Key:o.Key}));
      const result=await s3.send(new DeleteObjectsCommand({Bucket,Delete:{Objects,Quiet:true}}));
      if (result.Errors?.length) throw new Error("audio_age_delete_failed");
      count+=Objects.length;
    }
    token=r.NextContinuationToken;
  } while(token);
  return count;
}
