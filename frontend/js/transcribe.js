// ================= Chunked transcription (AWS version) =================
// Records the consultation in short chunks and sends each one to the backend while recording carries on.
// The backend (aws/transcribe) stores the chunk, encrypted, with its session (kept so the clinician can check
// anything misheard, deleted with the session, 7 days at most) and transcribes it with Speechmatics Batch
// Melia 1, about a third of the price of real-time. By the time Stop is pressed, every chunk but the last is
// already transcribed, so the note can be drafted a few seconds later.
//
// Chunk sizes by plan (js/plans.js "live" and "fastest"): Elite cuts every 30-45 seconds and carries the
// transcript on a real-time stream besides, so the words appear while the clinician is still talking. Premium
// cuts every 45-75 seconds, at a pause in speech where possible, so at most about a minute of audio is left to
// transcribe after Stop. Free and Hygiene cut every 4-5 minutes (fewer, larger jobs; the last part is
// transcribed after Stop, as before).
//
// Perio voice charting needs each number within a second, so while it's on (setLive(true), from js/perio.js) a
// second, real-time stream runs beside the chunks: Speechmatics real-time (enhanced, EU), opened with a 60-second
// key from the backend. Its words go only to the perio chart; the transcript still comes from the chunks, so
// nothing is written twice. Real-time is billed only while the chart is being dictated. If it can't connect,
// the chart falls back to the chunks' words (a few seconds behind).
//
// It looks to the app exactly like the built-in dictation (start, stop, onPartial, onFinal, onLevel, onState),
// so recording, pausing, the mic level and the transcript box all work unchanged. Turned on by
// window.DENTOMIC_API.transcribeUrl (js/features.js); the claude.ai trial site keeps the browser's dictation.
(function () {
  // Chunk lengths are set by what the backend does with a chunk: it starts a SEPARATE Speechmatics batch job
  // for each one. At 4-10 seconds a 20-minute appointment would be 150 to 300 jobs, which is slow, expensive
  // and will hit the rate limit the Lambda reports as 429. These lengths keep a 20-minute appointment to
  // roughly 30 jobs on Elite and 20 on Premium, while still giving words during the appointment.
  const INSTANT = { minMs: 30000, maxMs: 45000, overlapMs: 1500 };  // Elite ("fastest")
  const FAST = { minMs: 45000, maxMs: 75000, overlapMs: 1500 };     // Premium
  const STD = { minMs: 240000, maxMs: 300000, overlapMs: 1500 };    // Free, Hygiene
  const SILENCE_RMS = 0.012, SILENCE_HOLD_MS = 350;                // a pause long enough to cut at safely
  const RT_URL = "wss://eu.rt.speechmatics.com/v2", RT_RATE = 16000;
  const PERIO_VOCAB = ["zero", "nil", "charting ready", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "undo", "skip tooth", "buccal", "palatal", "lingual", "distobuccal", "mesiobuccal", "distopalatal", "mesiopalatal", "distolingual", "mesiolingual",
    "bleeding", "furcation", "mobility", "recession", "missing", "UR", "UL", "LL", "LR"].map((content) => ({ content }));
  // Microphone audio → 16 kHz 16-bit PCM frames for the real-time stream (runs on the audio thread).
  const WORKLET = `class P extends AudioWorkletProcessor{constructor(o){super();this.r=o.processorOptions.ratio;this.t=0;this.b=new Int16Array(1600);this.n=0}
  process(i){const c=i[0]&&i[0][0];if(!c)return true;while(this.t<c.length){const k=Math.floor(this.t),f=this.t-k,a=c[k],z=k+1<c.length?c[k+1]:a;
  const v=Math.max(-1,Math.min(1,a+(z-a)*f));this.b[this.n++]=v<0?v*32768:v*32767;if(this.n===this.b.length){this.port.postMessage(this.b.buffer.slice(0));this.n=0}this.t+=this.r}
  this.t-=c.length;return true}}registerProcessor("dm-pcm",P);`;
  const MIME = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/webm", "audio/mp4"].find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || "";

  // ---------- stitching: words in the overlap between two chunks are heard twice; keep them once
  const norm = (w) => String(w || "").toLowerCase().replace(/[^a-z0-9'£%]/g, "");
  // prev: the earlier chunk's words [{w, s, e}] (seconds, from its own start); next: the later chunk's words;
  // overlapS: seconds of audio both chunks contain (0 when the cut fell in a pause).
  function stitch(prev, next, overlapS) {
    if (!overlapS || !next.length || !prev.length) return next;
    const prevEnd = prev.length ? prev[prev.length - 1].e : 0;
    const tail = prev.filter((x) => x.s >= prevEnd - overlapS - 0.6).map((x) => norm(x.w)).filter(Boolean);
    const headIdx = next.map((x, i) => [i, x]).filter(([, x]) => x.s <= overlapS + 0.6);
    const head = headIdx.map(([, x]) => norm(x.w));
    // Longest run at the end of the earlier chunk that also appears in the start of the later one.
    let best = { len: 0, end: -1 };
    for (let len = Math.min(tail.length, head.length); len >= 1 && !best.len; len--) {
      const want = tail.slice(tail.length - len).join(" ");
      for (let j = 0; j + len <= head.length; j++) if (head.slice(j, j + len).join(" ") === want) { best = { len, end: j + len - 1 }; break; }
    }
    // One short common word ("the", "and") isn't proof of a match; fall back to the timing.
    if (best.len === 1 && tail[tail.length - 1].length < 4) best = { len: 0, end: -1 };
    if (best.len) return next.slice(headIdx[best.end][0] + 1);
    return next.filter((x) => x.e > overlapS);
  }
  // Words to text, following Speechmatics' attachment of punctuation to the word before.
  function wordsText(words) {
    let out = "";
    words.forEach((x) => { const p = x.p || (/^[.,!?;:]$/.test(x.w) ? "attach" : ""); out += p === "attach" || !out ? x.w : " " + x.w; });
    return out.trim();
  }

  // ---------- where the time goes, so the wait after Stop is a number rather than an impression
  // One entry per transcribed chunk. dnTranscribeSummary() prints the medians; the raw rows are in
  // dnTranscribeTimings if they want to be exported. Nothing leaves the browser and no audio or text
  // is kept here, only durations.
  const timings = [];
  window.dnTranscribeTimings = timings;
  function logTiming(meta, uploadMs, startMs, jobMs) {
    const row = { seq: meta.seq, audioS: +((meta.ms || 0) / 1000).toFixed(1), uploadS: +(uploadMs / 1000).toFixed(2),
      startS: +(startMs / 1000).toFixed(2), jobS: +(jobMs / 1000).toFixed(2), totalS: +((uploadMs + startMs + jobMs) / 1000).toFixed(2) };
    timings.push(row);
    console.log(`dentomic chunk ${row.seq}: ${row.audioS}s audio \u2192 upload ${row.uploadS}s, start ${row.startS}s, job ${row.jobS}s, total ${row.totalS}s`);
  }
  const median = (xs) => { const a = xs.slice().sort((x, y) => x - y); return a.length ? +(a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2).toFixed(2) : 0; };
  window.dnTranscribeSummary = function () {
    if (!timings.length) { console.log("No chunks transcribed yet. (Elite streams instead, so it records none.)"); return null; }
    const out = { chunks: timings.length, audioS: median(timings.map((t) => t.audioS)), uploadS: median(timings.map((t) => t.uploadS)),
      startS: median(timings.map((t) => t.startS)), jobS: median(timings.map((t) => t.jobS)), totalS: median(timings.map((t) => t.totalS)),
      worstTotalS: Math.max(...timings.map((t) => t.totalS)) };
    console.log(`${out.chunks} chunks. Medians: ${out.audioS}s of audio took ${out.totalS}s (upload ${out.uploadS}s, start ${out.startS}s, Speechmatics ${out.jobS}s). Worst ${out.worstTotalS}s.`);
    return out;
  };

  function create(cfg) {
    // cfg.transcribeUrl is ".../transcribe"; the real routes are /transcribe/upload, /start and /{jobId}.
    const BASE = String(cfg.transcribeUrl || "").replace(/\/+$/, "");
    const H = { partial: [], final: [], level: [], state: [], issue: [], activity: [], livePartial: [], liveFinal: [] };
    const emit = (k, v) => H[k].forEach((f) => { try { f(v); } catch (e) { console.error(e); } });
    let session = null, stream = null, ctx = null, analyser = null, levelTimer = null;
    let cur = null, seq = 0, recStartedAt = 0, quietSince = 0, lastActivity = 0, stopping = null, running = false;
    let nextEmit = 0, results = new Map(), pending = new Set(), lastWords = [];
    let liveWanted = false, live = null, chartWanted = false, streamGeneration=0; // live = { ws, node, ready, seqNo }
    // 26 Nov 2026: on Elite, the real-time stream carries the transcript itself, so words appear while the
    // clinician is still talking instead of after a batch job finishes. The chunks are still uploaded to S3,
    // because the audio has to be there for the clinician to check the note against, but no batch job is
    // started for them while the stream is doing the work. If the stream drops, rtCarry goes false and the
    // chunks start being transcribed again from that point, so nothing is lost. Perio voice charting opens
    // the same stream on Premium too, but only while the chart is being dictated, and it is billed for
    // exactly that long.
    let rtCarry = false;
    // 26 Nov 2026, evening: only Elite streams. Real-time Melia is $0.40 an hour against $0.129 for
    // batch, three times the cost for the same audio, and "the fastest notes" is what Elite sells.
    // Premium stays on the chunks at 45-75 seconds, so at most about a minute of audio is left to
    // transcribe when Stop is pressed. Keyed to "fastest" (Elite only), not "live" (Premium and Elite).
    const wantsRT = () => !!(typeof window.planCan === "function" && window.planCan("fastest"));
    const sizes = () => {
      const can = typeof window.planCan === "function" ? window.planCan : null;
      if (!can) return STD;
      return can("fastest") ? INSTANT : can("live") ? FAST : STD;
    };
    const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

    // ---------- results come back in any order; they go into the transcript in order
    function flushResults() {
      while (results.has(nextEmit)) {
        const r = results.get(nextEmit); results.delete(nextEmit); nextEmit++;
        if (!r) continue;
        if (typeof r.legacyText === "string") {
          if (r.legacyText.trim()) emit("final", { text: r.legacyText.trim() });
          lastWords = []; // no timing information: never invent timestamps or discard speech
          continue;
        }
        if (!r.words) continue; // a failed chunk was reported already
        const keep = stitch(lastWords, r.words, r.overlapS);
        if (r.words.length) lastWords = r.words;
        const text = wordsText(keep);
        if (text) emit("final", { text });
      }
    }
    // The backend (DentomicApp Transcribe Lambda) does not take audio on one POST. Each chunk goes through
    // four steps, and this function carries one chunk through all of them:
    //   1. POST /transcribe/upload  {contentType, sessionId, seq}  -> {key, url, contentType}
    //   2. PUT that presigned S3 url with the audio itself (no Authorization header: the url carries it)
    //   3. POST /transcribe/start   {key}                          -> {jobId}
    //   4. GET  /transcribe/{jobId} until {status:"done", words}    (also "running" and "failed")
    // The words come back as {w, s, e, p} — the shape stitch() already expects — so only the transport
    // changed. 26 Nov 2026: before this, the client POSTed the audio to /transcribe, a route that has never
    // existed on the API, and every chunk came back 404.
    const api = (path) => BASE + path;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    async function callJSON(path, method, body) {
      const token = cfg.getToken ? await cfg.getToken() : "";
      const res = await fetch(api(path), {
        method,
        headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (res.status === 402) { const e = new Error("subscription_required"); e.code = "subscription_required"; throw e; }
      if (!res.ok) throw new Error("http_" + res.status);
      return res.json();
    }
    async function send(blob, meta) {
      const tries = [0, 700, 2000];
      for (let i = 0; i < tries.length; i++) {
        if (tries[i]) await sleep(tries[i]);
        const t0 = Date.now();
        try {
          // The backend only accepts these four, and matches on the type without its codecs.
          const ct = String(blob.type || "audio/webm").split(";")[0].trim();
          const up = await callJSON("/upload", "POST", { contentType: ct, sessionId: session, seq: meta.seq });
          const put = await fetch(up.url, { method: "PUT", headers: { "Content-Type": up.contentType }, body: blob });
          if (!put.ok) throw new Error("put_" + put.status);
          const upAt = Date.now();
          if (rtCarry) return { words: [], overlapS: 0 };   // stored for the audio record; the stream has the words
          const { jobId } = await callJSON("/start", "POST", { key: up.key });
          const startAt = Date.now();
          if (!jobId) throw new Error("no_job");
          // The poll schedule is dead time: a job can be finished before anyone asks. First ask at 800ms,
          // then every second while it is likely to land, then every 2.5s for a long one. Give up rather
          // than hang for ever. (Was 1.5s, then 4s, which could leave a finished job waiting four seconds.)
          const started = Date.now();
          let first = true;
          for (;;) {
            await sleep(first ? 800 : Date.now() - started < 30000 ? 1000 : 2500);
            first = false;
            let j;
            try { j = await callJSON("/" + encodeURIComponent(jobId), "GET"); } catch (e) {
              if (/^http_50[0234]$/.test(e.message) && Date.now() - started <= 180000) continue;
              throw e;
            }
            if (j.status === "done") {
              logTiming(meta, upAt - t0, startAt - upAt, Date.now() - startAt);
              if (Array.isArray(j.words) && j.words.every(x => x && typeof x.w === "string" && Number.isFinite(x.s) && Number.isFinite(x.e)) && (j.words.length || !j.text)) return { words: j.words, overlapS: meta.overlapMs / 1000 };
              if (typeof j.text === "string") return { legacyText: j.text };
              throw new Error("invalid_transcript_response");
            }
            if (j.status === "failed") throw new Error("job_" + (j.reason || "failed"));
            if (Date.now() - started > 180000) throw new Error("job_timeout");
          }
        } catch (e) {
          if (e && e.code === "subscription_required") throw e;
          if (i === tries.length - 1) throw e;
        }
      }
    }
    function upload(blob, meta) {
      if (!blob || blob.size < 1200) { results.set(meta.seq, { words: [], overlapS: 0 }); flushResults(); return; } // nothing but silence
      const p = send(blob, meta).then((r) => { results.set(meta.seq, r); }).catch((e) => {
        results.set(meta.seq, null);
        emit("issue", { code: e && e.code === "subscription_required" ? "subscription_required" : "chunk_failed", atMs: meta.offsetMs });
      }).finally(() => { pending.delete(p); flushResults(); });
      pending.add(p);
    }

    // ---------- one MediaRecorder per chunk, so every chunk is a complete audio file on its own
    function startChunk(overlapMs) {
      const r = new MediaRecorder(stream, MIME ? { mimeType: MIME, audioBitsPerSecond: 32000 } : undefined);
      const sz = sizes(), began = Date.now();
      const meta = { seq: seq++, offsetMs: began - recStartedAt, overlapMs: overlapMs || 0, fast: sz !== STD, fastest: sz === INSTANT };
      const parts = [];
      r.ondataavailable = (ev) => { if (ev.data && ev.data.size) parts.push(ev.data); };
      // meta.ms is how much audio this chunk holds: the timing log compares it with how long the job took.
      r.onstop = () => { meta.ms = Date.now() - began; upload(new Blob(parts, { type: r.mimeType || MIME || "audio/webm" }), meta); };
      r.start();
      const chunk = { r, began, meta };
      return chunk;
    }
    function rotate(atPause) {
      const old = cur, z = sizes();
      if (atPause) { cur = startChunk(0); old.r.stop(); return; }
      cur = startChunk(z.overlapMs);                                  // no pause found: overlap, then stitch
      setTimeout(() => { if (old.r.state !== "inactive") old.r.stop(); }, z.overlapMs);
    }
    function tick() {
      if (!analyser) return;
      const buf = new Float32Array(analyser.fftSize); analyser.getFloatTimeDomainData(buf);
      let sum = 0; for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
      const rms = Math.sqrt(sum / buf.length);
      emit("level", { rms });
      if (!running || !cur) return;
      const now = Date.now(), age = now - cur.began, z = sizes();
      if (rms < SILENCE_RMS) { if (!quietSince) quietSince = now; } else { quietSince = 0; if (now - lastActivity > 1000) { lastActivity = now; emit("activity", {}); } } // speech heard: no "nothing heard" warning
      if (age >= z.minMs && quietSince && now - quietSince >= SILENCE_HOLD_MS) { quietSince = 0; rotate(true); }
      else if (age >= z.maxMs) rotate(false);
    }

    // ---------- the real-time stream (perio voice charting)
    async function liveOpen() {
      if (live || !running || !liveWanted || !ctx || !stream) return;
      const me = live = { ws: null, node: null, ready: false, seqNo: 0, failed: false, generation:streamGeneration };
      const fail = (why) => {
        if (live !== me || me.failed) return; me.failed = true; liveClose(true);
        console.warn("real-time stream unavailable:", why);
        // The reason travels with the issue: without it the only record is a console line, which is
        // not reachable on a phone, and this fails on a practice network more often than anywhere else.
        window.dnLastLiveError = why;
        if (rtCarry) { rtCarry = false; emit("issue", { code: "live_fallback", why }); } // chunks take over from here
        else emit("issue", { code: "live_failed", why });
      };
      try {
        const token = cfg.getToken ? await cfg.getToken() : "";
        const res = await fetch(BASE + "/rt-token", { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: "{}" });
        if (!res.ok) throw new Error("key " + res.status);
        const { token: key } = await res.json();   // POST /transcribe/rt-token -> {token, expiresIn}
        if (live !== me || !running) return;
        if (!ctx.audioWorklet) throw new Error("no audio worklet");
        if (!create.workletURL) create.workletURL = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
        await ctx.audioWorklet.addModule(create.workletURL);
        const ws = me.ws = new WebSocket(`${cfg.rtUrl || RT_URL}?jwt=${encodeURIComponent(key)}`);
        ws.binaryType = "arraybuffer";
        ws.onopen = () => ws.send(JSON.stringify({
          message: "StartRecognition",
          audio_format: { type: "raw", encoding: "pcm_s16le", sample_rate: RT_RATE },
          // Melia, the same model the batch jobs run on (the Transcribe Lambda sends it as
          // transcription_config.model from SM_MODEL). Both paths have to agree, or a note drafted from
          // the live stream and one drafted from a chunk come off different models. If the account has
          // no real-time Melia the socket errors, fail() runs, and the chunks take over, so the worst
          // case is the speed we had yesterday rather than a lost appointment.
          // 28 Nov 2026: Speechmatics answered StartRecognition with protocol_error. "model" is a BATCH
          // field — the Lambda sends it there as SM_MODEL — and the real-time socket does not accept it;
          // it takes operating_point instead. It was set to "enhanced" here before and that was wrong in
          // the same way, so this socket has most likely never opened, and what looked like live
          // transcription on 26 Nov was the chunks arriving about two seconds after each cut.
          transcription_config: { language: "en", operating_point: "enhanced", output_locale: "en-GB", enable_partials: true, max_delay: 0.7, additional_vocab: chartWanted ? PERIO_VOCAB : (window.dnSonicVocab ? window.dnSonicVocab() : window.DN_CORE_VOCAB) || PERIO_VOCAB },
        }));
        ws.onmessage = (ev) => {
          if(me.generation!==streamGeneration || me.failed)return;
          let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
          if (m.message === "RecognitionStarted") {
            me.ready = true;
            const src = ctx.createMediaStreamSource(stream);
            me.node = new AudioWorkletNode(ctx, "dm-pcm", { processorOptions: { ratio: ctx.sampleRate / RT_RATE } });
            me.node.port.onmessage = (e) => { if (me.ready && ws.readyState === 1) { ws.send(e.data); me.seqNo++; } };
            src.connect(me.node); me.src = src;
          } else if (m.message === "AddPartialTranscript") {
            const t = m.metadata && m.metadata.transcript;
            if (t && t.trim()) { emit("livePartial", { text: t.trim() }); if (rtCarry) emit("partial", { text: t.trim() }); }
          } else if (m.message === "AddTranscript") {
            const t = m.metadata && m.metadata.transcript;
            if (t && t.trim()) { const words=(Array.isArray(m.results)?m.results:[]).filter(r=>r.type==="word"); const scores=words.map(r=>r.alternatives?.[0]?.confidence).filter(Number.isFinite); const confidence=scores.length?Math.min(...scores):null; if(live===me&&!me.closing)emit("liveFinal", { text: t.trim(), confidence }); if (rtCarry) emit("final", { text: t.trim() }); }
          }
          else if (m.message === "Error") fail(m.type || "error");
        };
        ws.onerror = () => fail("socket error");
        ws.onclose = (ev) => { if (live === me && !me.closing) fail("closed " + ev.code); };
      } catch (e) { fail(e.message); }
    }
    function liveClose(failed) {
      const me = live; if (!me) return; live = null; me.closing = true; me.ready = false;
      try { if (me.src) me.src.disconnect(); if (me.node) me.node.disconnect(); } catch (e) {}
      const ws = me.ws;
      if (ws && ws.readyState === 1 && !failed) { try { ws.send(JSON.stringify({ message: "EndOfStream", last_seq_no: me.seqNo })); } catch (e) {} setTimeout(() => { try { ws.close(); } catch (e) {} }, 1500); }
      else if (ws) { try { ws.close(); } catch (e) {} }
    }
    function setLive(on,opts={}) { chartWanted=!!on; liveWanted=chartWanted||rtCarry; if(liveWanted)liveOpen();else liveClose(false); }

    async function start() {
      if (running) return;
      if (!window.MediaRecorder) { const e = new Error("unsupported"); e.code = "unsupported"; throw e; }
      if (!session) session = uuid();
      try {
        const dev = typeof mic !== "undefined" && mic && mic.deviceId ? { deviceId: { exact: mic.deviceId } } : true;
        stream = await navigator.mediaDevices.getUserMedia({ audio: window.dnSonicConstraints ? window.dnSonicConstraints(typeof mic !== "undefined" ? mic.deviceId : "default", chartWanted) : (dev === true ? { echoCancellation: true, noiseSuppression: true } : { ...dev, echoCancellation: true, noiseSuppression: true }) });
      } catch (err) {
        const e = new Error(err && err.name === "NotAllowedError" ? "not_granted" : "failed"); e.code = e.message; throw e;
      }
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const src = ctx.createMediaStreamSource(stream); analyser = ctx.createAnalyser(); analyser.fftSize = 1024; src.connect(analyser);
      recStartedAt = recStartedAt || Date.now();
      running = true; quietSince = 0;
      cur = startChunk(0);
      levelTimer = setInterval(tick, 50);
      emit("state", { state: "listening" });
      rtCarry = wantsRT();
      if (rtCarry) liveWanted = true;   // the stream is the transcript on these plans, not just perio charting
      if (liveWanted) liveOpen();
      // The microphone stopping by itself (unplugged, taken by another app) pauses the recording.
      stream.getAudioTracks().forEach((t) => { t.onended = () => { if (running) stop("ended"); }; });
    }
    // Stop or pause: the last chunk is sent, and this resolves once every chunk is in the transcript.
    function stop(reason) {
      if (stopping) return stopping;
      stopping = (async () => {
        running = false; clearInterval(levelTimer); levelTimer = null;
        liveClose(false);
        if (cur && cur.r.state !== "inactive") { const done = new Promise((r) => cur.r.addEventListener("stop", r, { once: true })); cur.r.stop(); await done; }
        cur = null;
        if (stream) stream.getTracks().forEach((t) => t.stop());
        stream = null; analyser = null; if (ctx) { try { await ctx.close(); } catch (e) {} ctx = null; }
        while (pending.size) await Promise.allSettled([...pending]);
        flushResults();
        emit("state", { state: "idle", reason: reason === "ended" ? "interrupted" : undefined });
      })().finally(() => { stopping = null; });
      return stopping;
    }

    return {
      kind: "chunked", background: true,
      start, stop: () => stop(),
      // Perio voice charting: real-time words for the chart while it's being dictated.
      setLive, liveActive: () => !!(live && live.ready),
      onLivePartial: (f) => H.livePartial.push(f), onLiveFinal: (f) => H.liveFinal.push(f),
      // A new appointment: new session id, so its audio is stored and deleted separately.
      newSession() { streamGeneration++;chartWanted=false;liveWanted=false;rtCarry=false;session = null; seq = 0; nextEmit = 0; results = new Map(); lastWords = []; recStartedAt = 0; },
      // The session id has to leave this recorder, or nothing else can delete the audio it uploaded.
      // Until 1 Dec 2026 it was private: the note was therefore never linked to its recording, no delete
      // path could name the session, and the audio stayed in S3 until the day-7 lifecycle rule removed it.
      get sessionId() { return session; },
      onPartial: (f) => H.partial.push(f), onFinal: (f) => H.final.push(f), onLevel: (f) => H.level.push(f), onState: (f) => H.state.push(f), onIssue: (f) => H.issue.push(f), onActivity: (f) => H.activity.push(f),
    };
  }

  window.DentomicChunked = { create, stitch, wordsText };
  if (typeof module !== "undefined" && module.exports) module.exports = { stitch, wordsText };
})();
