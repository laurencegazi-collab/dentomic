import { dentalVocabulary } from "../shared/dental-vocabulary.mjs";
import { parseTranscript } from "../shared/transcript.mjs";
// Transcription and session audio.
// - Chunked batch: while recording, the browser uploads short chunks to S3 (London) and starts a
//   Speechmatics EU1 job for each. The Speechmatics job is deleted as soon as its transcript is
//   collected, and also when it fails, times out or is abandoned. A delete that does not succeed
//   is queued for the nightly run rather than forgotten.
// - Audio is kept encrypted with its session (so the clinician can play it back while checking the
//   note) and deleted with the note, or after 7 days at most by the bucket's lifecycle rule.
// - Live (perio voice charting): a 60-second Speechmatics real-time key; the browser streams
//   directly to the EU endpoint. Nothing is stored for live sessions.
// Never logs transcripts, audio, signed URLs, tokens or request bodies.
import { S3Client, PutObjectCommand, GetObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { getSignedUrl as realGetSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  deleteSessionAudio, sessionPrefix, SESSION_RE,
  markSessionDeleted, isSessionDeleted, queueSupplierCleanup, smJobKey,
} from "../shared/audio.mjs";
import { smFetch, deleteJob, deleteJobWithRetry, listJobs, getJob, jobReference, referenceOwner, apiKey } from "../shared/speechmatics.mjs";

const AUDIO_TYPES = { "audio/wav": "wav", "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a" };

const reply = (statusCode, body) => ({ statusCode, headers: { "content-type": "application/json", "cache-control": "no-store" }, body: JSON.stringify(body) });
const ownsKey = (sub, k) => typeof k === "string" && k.startsWith(sub + "/") && /^[\w-]+\/[\w-]{8,64}\/\d{4}\.(wav|webm|ogg|m4a)$/.test(k);

export function makeHandler({ s3, env = process.env, getSignedUrl = realGetSignedUrl, fetchImpl = (...a) => fetch(...a) }) {
  const { BUCKET, SECRET_ID, SM_BASE, SM_MODEL, SM_LANGUAGE, SM_RT_KEY_URL } = env;

  // A job we could not delete is written down so the nightly run retries it. Losing the id is
  // how a job ends up sitting at Speechmatics for its full seven days.
  async function noteFailedJobDelete(jobId, why) {
    if (!await queueSupplierCleanup(s3, BUCKET, smJobKey(jobId), { jobId, queuedAt: new Date().toISOString(), attempts: 1, why: why || null })) throw new Error("supplier_queue_failed");
  }

  // Deletes any Speechmatics job still holding audio or a transcript for this session.
  // Jobs are normally deleted as each chunk's transcript is collected; this catches the ones
  // left behind when a recording was abandoned mid-way.
  // Returns { deleted, failed, listComplete } — an unreadable job list is reported, not
  // mistaken for an empty one.
  async function deleteSessionJobs(sub, sessionId) {
    let deleted = 0;
    const failed = [];
    const want = jobReference(sub, sessionId);
    const { jobs, complete } = await listJobs(SM_BASE, SECRET_ID, 200);
    for (const j of jobs) {
      let ref = j.config?.tracking?.reference;
      if (ref === undefined) { const detail = await getJob(SM_BASE, SECRET_ID, j.id); if (!detail) { failed.push(j.id); continue; } ref = detail.config?.tracking?.reference; }
      if (ref !== want) continue;
      const r = await deleteJobWithRetry(SM_BASE, SECRET_ID, j.id);
      if (r.ok) deleted += 1;
      else { failed.push(j.id); await noteFailedJobDelete(j.id, `status_${r.status}`); }
    }
    return { deleted, failed, listComplete: complete };
  }

  return async function handler(event) {
    const sub = event.requestContext?.authorizer?.jwt?.claims?.sub;
    if (!sub) return reply(401, { code: "not_signed_in" });
    if (env.FOUNDER_TEST_ONLY === "true")
      return reply(403, { code: "legacy_transcription_disabled" });
    const route = event.routeKey;
    let body = {};
    try { if (event.body) body = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body); }
    catch { return reply(400, { code: "bad_request" }); }

    try {
      // 1. Upload link for one chunk of a session.
      if (route === "POST /transcribe/upload") {
        const contentType = String(body.contentType || "audio/wav").split(";")[0].trim();
        const ext = AUDIO_TYPES[contentType];
        const seq = Number(body.seq);
        const sessionId = String(body.sessionId || "");
        if (!ext || !SESSION_RE.test(sessionId) || !Number.isInteger(seq) || seq < 0 || seq > 9999) return reply(400, { code: "bad_request" });
        // A link issued before the consultation was deleted stays valid for its full 15 minutes,
        // so every new link is refused once the session has been deleted. Without this, a chunk
        // landing late recreates audio that no record names.
        if (await isSessionDeleted(s3, BUCKET, sub, sessionId)) return reply(409, { code: "session_deleted" });
        const k = `${sessionPrefix(sub, sessionId)}${String(seq).padStart(4, "0")}.${ext}`;
        const url = await getSignedUrl(s3, new PutObjectCommand({ Bucket: BUCKET, Key: k, ContentType: contentType, Tagging: "retention=audio" }), { expiresIn: 900, hoistableHeaders: new Set(["x-amz-tagging"]) });
        return reply(200, { key: k, url, contentType });
      }

      // 2. Start a Speechmatics job for an uploaded chunk. Speechmatics reads it through a 1-hour link.
      if (route === "POST /transcribe/start") {
        if (!ownsKey(sub, body.key)) return reply(403, { code: "forbidden" });
        const sessionId = String(body.key).split("/")[1];
        if (await isSessionDeleted(s3, BUCKET, sub, sessionId)) return reply(409, { code: "session_deleted" });
        const fetchUrl = await getSignedUrl(s3, new GetObjectCommand({ Bucket: BUCKET, Key: body.key }), { expiresIn: 3600 });
        const config = {
          type: "transcription",
          transcription_config: { model: SM_MODEL, language: SM_LANGUAGE, diarization: "speaker", additional_vocab: dentalVocabulary },
          fetch_data: { url: fetchUrl },
          tracking: { reference: jobReference(sub, sessionId) },
        };
        const form = new FormData();
        form.append("config", JSON.stringify(config));
        const res = await smFetch(SM_BASE, SECRET_ID, "/jobs", { method: "POST", body: form });
        if (!res.ok) {
          console.error(JSON.stringify({ stage: "start", status: res.status }));
          return reply(502, { code: res.status === 429 ? "rate_limited" : "transcription_failed" });
        }
        const { id } = await res.json();
        if (await isSessionDeleted(s3, BUCKET, sub, sessionId)) {
          const result = await deleteJobWithRetry(SM_BASE, SECRET_ID, id);
          if (!result.ok) await noteFailedJobDelete(id, "late_start");
          return reply(409, { code: "session_deleted" });
        }
        return reply(200, { jobId: id });
      }

      // 3. Short-lived real-time key for perio voice charting (streamed straight from the browser
      //    to Speechmatics EU). The key itself is never logged.
      if (route === "POST /transcribe/rt-token") {
        const res = await fetchImpl(SM_RT_KEY_URL, { method: "POST", headers: { authorization: `Bearer ${await apiKey(SECRET_ID)}`, "content-type": "application/json" }, body: JSON.stringify({ ttl: 60 }) });
        if (!res.ok) { console.error(JSON.stringify({ stage: "rt-token", status: res.status })); return reply(502, { code: "live_unavailable" }); }
        const j = await res.json();
        return reply(200, { token: j.key_value, expiresIn: 60 });
      }

      // 4. Session audio: play back or delete the whole consultation's recording.
      if (route === "GET /audio/{sessionId}" || route === "DELETE /audio/{sessionId}") {
        const sessionId = event.pathParameters?.sessionId || "";
        if (!SESSION_RE.test(sessionId)) return reply(400, { code: "bad_request" });

        if (route === "DELETE /audio/{sessionId}") {
          if (!await markSessionDeleted(s3, BUCKET, sub, sessionId)) return reply(503, { code: "delete_marker_failed", deleted: false });
          const { objectsDeleted, remaining } = await deleteSessionAudio(s3, BUCKET, sub, sessionId);
          if (remaining > 0) {
            // Never report success while anything is still there: the app and the clinician are told instead.
            console.error(JSON.stringify({ stage: "audio-delete", objectsDeleted, remaining }));
            return reply(500, { code: "delete_unverified", deleted: false, objectsDeleted, remaining });
          }
          // Marked before the supplier call: the mark is what stops a late chunk upload, and it
          // must be in place whether or not Speechmatics answers.
          // Tombstone was written before deleting audio.

          let jobs = { deleted: 0, failed: [], listComplete: true };
          let supplier = "complete";
          try { jobs = await deleteSessionJobs(sub, sessionId); }
          catch (e) {
            console.error(JSON.stringify({ stage: "sm-job-delete", failed: true }));
            jobs = { deleted: 0, failed: [], listComplete: false };
          }
          // Local deletion stands on its own. The supplier's copy is only called complete when
          // the job list was readable and every delete in it succeeded.
          if (!jobs.listComplete || jobs.failed.length) {
            supplier = "pending";
            if (!await queueSupplierCleanup(s3, BUCKET, `_control/smsession/${sub}/${sessionId}`, { sub, sessionId, queuedAt: new Date().toISOString(), attempts: 1, listComplete: jobs.listComplete })) return reply(503, { code: "supplier_queue_failed", deleted: false, localDeleted: true });
          }
          console.log(JSON.stringify({ stage: "audio-delete", objectsDeleted, jobsDeleted: jobs.deleted, jobsFailed: jobs.failed.length, supplier }));
          return reply(200, { deleted: true, objectsDeleted, jobsDeleted: jobs.deleted, remaining: 0, supplierCleanup: supplier });
        }

        const r = await s3.send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix: sessionPrefix(sub, sessionId) }));
        const keys = (r.Contents || []).map((o) => o.Key).sort();
        const parts = await Promise.all(keys.map((k) => getSignedUrl(s3, new GetObjectCommand({ Bucket: BUCKET, Key: k }), { expiresIn: 600 })));
        return reply(200, { parts });
      }

      // 5. Poll or cancel a chunk's job. Only the clinician who started it can see it.
      const jobId = event.pathParameters?.jobId;
      if (!jobId || !/^[\w-]{4,64}$/.test(jobId)) return reply(400, { code: "bad_request" });
      const jr = await smFetch(SM_BASE, SECRET_ID, `/jobs/${encodeURIComponent(jobId)}`);
      if (jr.status === 404) return reply(404, { code: "not_found" });
      if (!jr.ok) return reply(502, { code: "job_status_unavailable" });
      const job = (await jr.json()).job || {};
      const ref = job.config?.tracking?.reference;
      // Accept both the current `{clinicianId}/{sessionId}` reference and the earlier clinician-only one.
      if (referenceOwner(ref).sub !== sub && ref !== sub) return reply(403, { code: "forbidden" });

      if (route === "DELETE /transcribe/{jobId}") {
        const r = await deleteJobWithRetry(SM_BASE, SECRET_ID, jobId);
        if (!r.ok) {
          await noteFailedJobDelete(jobId, `status_${r.status}`);
          console.error(JSON.stringify({ stage: "job-delete", status: r.status }));
          return reply(200, { status: "pending", supplierCleanup: "pending" });
        }
        return reply(200, { status: "deleted", supplierCleanup: "complete" });
      }
      if (route === "GET /transcribe/{jobId}") {
        if (["running", "queued", "pending"].includes(job.status)) return reply(200, { status: "running" });
        if (job.status !== "done") {
          const r = await deleteJobWithRetry(SM_BASE, SECRET_ID, jobId);
          if (!r.ok) await noteFailedJobDelete(jobId, `status_${r.status}`);
          return reply(200, { status: "failed", reason: job.status || "unknown" });
        }
        const tr = await smFetch(SM_BASE, SECRET_ID, `/jobs/${encodeURIComponent(jobId)}/transcript?format=json-v2`);
        if (!tr.ok) return reply(502, { code: "transcript_unavailable" });
        let parsed;
        try { parsed = parseTranscript(await tr.json()); } catch { return reply(502, { code: "invalid_transcript" }); }
        const { words, text } = parsed;
        const del = await deleteJobWithRetry(SM_BASE, SECRET_ID, jobId);
        if (!del.ok) await noteFailedJobDelete(jobId, `status_${del.status}`);
        console.log(JSON.stringify({ stage: "done", seconds: job.duration || null, chars: text.length, supplier: del.ok ? "complete" : "pending" }));
        return reply(200, { status: "done", words, text, supplierCleanup: del.ok ? "complete" : "pending" });
      }
      return reply(404, { code: "not_found" });
    } catch (e) {
      console.error(JSON.stringify({ stage: "transcription-request-failed" }));
      return reply(500, { code: "server_error" });
    }
  };
}

export const handler = makeHandler({ s3: new S3Client({}) });
