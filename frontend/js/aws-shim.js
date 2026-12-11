/*
 * dentomic AWS connector.
 * The app was built against claude.use("sample" | "dictation" | "db" | "user" | "downloads" | "account").
 * This file provides the same calls, backed by dentomic's own AWS backend in London:
 *   sample     -> Bedrock EU (AI drafting, streamed)
 *   dictation  -> 16 kHz chunks while recording -> S3 London -> Speechmatics EU1 batch (job deleted after);
 *                 audio kept with the session, deleted with the note (7 days max); live mode for perio charting
 *   db         -> DynamoDB London (notes expire after 7 days)
 *   user       -> Cognito sign-in
 * Load order in index.html: js/aws-config.js, then this file, then the app's own scripts.
 *
 * Sign-in rules (DPIA, 20 Nov 2026):
 *   - Untrusted device (default): tokens kept for this browser session only; signed out after 60 minutes idle
 *     (window.dentomicAuth.setIdleMinutes to change) and when the browser closes.
 *   - Trusted device (clinician's own laptop/PC, chosen at sign-in): stays signed in for up to 30 days.
 */
(function () {
  "use strict";
  const C = window.DENTOMIC_AWS;
  if (!C) { console.warn("dentomic: js/aws-config.js is missing, so AWS features are off."); return; }

  // ---------------- Sign-in (Cognito managed login, PKCE) ----------------
  const LS = window.localStorage, SS = window.sessionStorage;
  const K = { trust: "dn_trust", refresh: "dn_rt", idle: "dn_idle_min", verifier: "dn_pkce", state: "dn_state", trustNext: "dn_trust_next" };
  let tokens = null; // { access, id, exp }
  let refreshing = null;

  const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const rand = (n = 32) => b64url(crypto.getRandomValues(new Uint8Array(n)));
  const decode = (jwt) => { try { return JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); } catch (e) { return {}; } };
  const trusted = () => LS.getItem(K.trust) === "1";
  const store = () => (trusted() ? LS : SS);
  const redirectUri = () => location.origin + "/";

  async function signIn(trustThisDevice) {
    const verifier = rand(48);
    const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
    const state = rand(16);
    SS.setItem(K.verifier, verifier); SS.setItem(K.state, state);
    SS.setItem(K.trustNext, trustThisDevice ? "1" : "0");
    const q = new URLSearchParams({ response_type: "code", client_id: C.clientId, redirect_uri: redirectUri(), scope: "openid email profile", state, code_challenge_method: "S256", code_challenge: challenge });
    location.assign(`${C.authDomain}/oauth2/authorize?${q}`);
  }
  async function signUp(trustThisDevice) {
    const verifier = rand(48);
    const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
    const state = rand(16);
    SS.setItem(K.verifier, verifier); SS.setItem(K.state, state); SS.setItem(K.trustNext, trustThisDevice ? "1" : "0");
    const q = new URLSearchParams({ response_type: "code", client_id: C.clientId, redirect_uri: redirectUri(), scope: "openid email profile", state, code_challenge_method: "S256", code_challenge: challenge });
    location.assign(`${C.authDomain}/signup?${q}`);
  }

  async function tokenRequest(params) {
    const res = await fetch(`${C.authDomain}/oauth2/token`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: C.clientId, ...params }) });
    if (!res.ok) throw Object.assign(new Error("sign-in failed"), { code: "not_signed_in" });
    return res.json();
  }
  function keep(t) {
    tokens = { access: t.access_token, id: t.id_token, exp: (decode(t.access_token).exp || 0) * 1000 };
    if (t.refresh_token) { LS.removeItem(K.refresh); SS.removeItem(K.refresh); store().setItem(K.refresh, t.refresh_token); }
  }
  async function finishRedirect() {
    const p = new URLSearchParams(location.search);
    const code = p.get("code");
    if (!code) return false;
    const ok = p.get("state") && p.get("state") === SS.getItem(K.state);
    const verifier = SS.getItem(K.verifier);
    history.replaceState(null, "", location.pathname + location.hash);
    if (!ok || !verifier) return false;
    if (SS.getItem(K.trustNext) === "1") LS.setItem(K.trust, "1"); else LS.removeItem(K.trust);
    [K.verifier, K.state, K.trustNext].forEach((k) => SS.removeItem(k));
    keep(await tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri(), code_verifier: verifier }));
    return true;
  }
  async function accessToken() {
    if (tokens && tokens.exp - Date.now() > 120000) return tokens.access;
    const rt = store().getItem(K.refresh);
    if (!rt) throw Object.assign(new Error("Sign in again."), { code: "not_signed_in" });
    refreshing = refreshing || tokenRequest({ grant_type: "refresh_token", refresh_token: rt }).then((t) => { keep(t); return t; }).finally(() => { refreshing = null; });
    try { await refreshing; } catch (e) { clearSession(); throw e; }
    return tokens.access;
  }
  function clearSession() { tokens = null; LS.removeItem(K.refresh); SS.removeItem(K.refresh); }
  async function signOut(reason) {
    const rt = LS.getItem(K.refresh) || SS.getItem(K.refresh);
    clearSession();
    // Nothing from this clinician stays in the browser after signing out (shared surgery computers).
    try { Object.keys(LS).filter((k) => k.startsWith("dn_") && !["dn_mic", "dn_idle_min"].includes(k)).forEach((k) => LS.removeItem(k)); LS.setItem("dn_signed_out", "1"); } catch (e) {}
    if (rt) { try { await fetch(`${C.authDomain}/oauth2/revoke`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: C.clientId, token: rt }) }); } catch (e) {} }
    if (reason) SS.setItem("dn_signed_out_reason", reason);
    location.assign(`${C.authDomain}/logout?${new URLSearchParams({ client_id: C.clientId, logout_uri: redirectUri() })}`);
  }
  const signedIn = () => !!(tokens || store().getItem(K.refresh));
  // The app shows its public page while signed out (js/layout.js reads dn_signed_out). Until a sign-in that has
  // just come back from Cognito is finished, treat the visitor as signed out; js/aws-app.js updates it after.
  try { if (signedIn() && !new URLSearchParams(location.search).get("code")) LS.removeItem("dn_signed_out"); else LS.setItem("dn_signed_out", "1"); } catch (e) {}

  // Idle log-out on untrusted devices.
  let lastActive = Date.now();
  ["pointerdown", "keydown", "wheel", "touchstart"].forEach((e) => window.addEventListener(e, () => { lastActive = Date.now(); }, { passive: true }));
  setInterval(() => {
    if (!signedIn() || trusted()) return;
    const mins = Math.min(Math.max(+LS.getItem(K.idle) || 60, 5), 480);
    if (Date.now() - lastActive > mins * 60000 && !dictActive()) signOut("idle");
  }, 30000);

  window.dentomicAuth = {
    ready: () => ready,
    signIn, signUp, signOut: () => signOut(null), isSignedIn: signedIn, isTrustedDevice: trusted,
    setIdleMinutes: (m) => LS.setItem(K.idle, String(m)),
    user: () => (tokens ? decode(tokens.id) : null),
  };

  // ---------------- Helpers ----------------
  async function api(method, path, body) {
    const res = await fetch(C.apiUrl + path, { method, headers: { authorization: `Bearer ${await accessToken()}`, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.code || "request_failed"), { code: data.code || (res.status === 401 ? "not_signed_in" : "request_failed"), status: res.status });
    return data;
  }
  const blobToB64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = no; r.readAsDataURL(blob); });

  // ---------------- sample: AI drafting ----------------
  async function callAI(prompt, opts, json) {
    opts = opts || {};
    const images = [];
    for (const b of opts.images || []) {
      const format = String(b.type || "image/jpeg").split("/")[1] || "jpeg";
      images.push({ format, data: await blobToB64(b) });
    }
    const res = await fetch(C.aiUrl, {
      method: "POST", signal: opts.signal,
      headers: { authorization: `Bearer ${await accessToken()}`, "content-type": "application/json" },
      body: JSON.stringify({ prompt, feature: opts.feature || "notes", json: !!json, images, maxTokens: opts.maxTokens }),
    });
    if (!res.body) throw Object.assign(new Error("ai_error"), { code: "ai_error" });
    const reader = res.body.getReader(), dec = new TextDecoder();
    let buf = "", text = "", done = null, err = null;
    for (;;) {
      const { value, done: end } = await reader.read();
      if (end) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line) continue;
        let ev; try { ev = JSON.parse(line); } catch (e) { continue; }
        if (ev.t === "delta") { text += ev.text; if (typeof opts.onText === "function") { try { opts.onText({ text }); } catch (e) {} } }
        else if (ev.t === "done") done = ev.text;
        else if (ev.t === "error") err = ev;
      }
    }
    if (err) throw Object.assign(new Error(err.message || err.code), { code: err.code });
    if (done == null) throw Object.assign(new Error("Incomplete AI response"), {code:"incomplete_output"});
    return done;
  }
  function extractJSON(text) {
    const s = String(text || "").replace(/^```(?:json)?\s*|\s*```$/g, "");
    const m = s.match(/\{[\s\S]*\}/);
    return JSON.parse(m ? m[0] : s);
  }
  const sample = (prompt, opts) => callAI(prompt, opts, false).then((text) => ({ text }));
  sample.json = async (prompt, opts) => {
    const text = await callAI(prompt, opts, true);
    try { return extractJSON(text); } catch (e) { throw Object.assign(new Error("invalid_json"), { code: "invalid_json", text }); }
  };
  sample.limits = async () => ({ images: { maxCount: 6, maxBytes: 3750000 } });

  // ---------------- dictation: chunked transcription while recording, live mode for perio ----------------
  // Chunked (default): 16 kHz audio is cut into WAV chunks at natural pauses (target length set by
  //   window.DENTOMIC_CHUNK_SECONDS, default 45 s). Each chunk is uploaded and transcribed while recording
  //   continues, so at Stop only the last short chunk is left. Transcripts are emitted in order.
  //   Chunks are kept with the session (playback) and deleted with the note, 7 days at most.
  // Live (perio voice charting, dict.setMode("live")): audio streams to Speechmatics EU real-time with a
  //   60-second key; partial and final text arrive as you speak. Nothing is stored.
  const RATE = 16000;
  let activeRec = null;
  function dictActive() { return !!activeRec || !!document.querySelector(".btn.rec.on"); }
  const newSessionId = () => (crypto.randomUUID ? crypto.randomUUID() : rand(16));

  function wav(int16) {
    const buf = new ArrayBuffer(44 + int16.length * 2), v = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, "RIFF"); v.setUint32(4, 36 + int16.length * 2, true); w(8, "WAVE"); w(12, "fmt ");
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, RATE, true);
    v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, int16.length * 2, true);
    new Int16Array(buf, 44).set(int16);
    return new Blob([buf], { type: "audio/wav" });
  }
  const toInt16 = (f32) => { const o = new Int16Array(f32.length); for (let i = 0; i < f32.length; i++) { const s = Math.max(-1, Math.min(1, f32[i])); o[i] = s < 0 ? s * 0x8000 : s * 0x7fff; } return o; };
  function resampler(fromRate) {
    if (fromRate === RATE) return (x) => x;
    const ratio = fromRate / RATE; let carry = 0;
    return (x) => { const n = Math.floor((x.length - carry) / ratio); const o = new Float32Array(Math.max(n, 0)); for (let i = 0; i < n; i++) { const p = carry + i * ratio, j = Math.floor(p), t = p - j; o[i] = x[j] * (1 - t) + (x[j + 1] !== undefined ? x[j + 1] : x[j]) * t; } carry = carry + n * ratio - x.length; return o; };
  }
  const WORKLET = "registerProcessor('dn-tap',class extends AudioWorkletProcessor{process(i){const c=i[0]&&i[0][0];if(c)this.port.postMessage(c.slice(0));return true}})";

  function makeDictation() {
    const h = { partial: [], final: [], level: [], state: [] };
    const emit = (k, v) => h[k].forEach((f) => { try { f(v); } catch (e) {} });
    let mode = "chunked", sessionId = null, seq = 0;
    let stream = null, ctx = null, node = null, resample = null;
    let pcm = [], pcmLen = 0, quietRun = 0;
    let queue = Promise.resolve(), pending = [], failed = false;
    let ws = null, wsSent = 0, wsReady = null, wsDone = null;

    const target = () => Math.min(Math.max(+window.DENTOMIC_CHUNK_SECONDS || 45, 10), 300) * RATE;

    function cutChunk() {
      if (!pcmLen) return;
      const all = new Float32Array(pcmLen); let o = 0;
      for (const p of pcm) { all.set(p, o); o += p.length; }
      pcm = []; pcmLen = 0; quietRun = 0;
      if (all.length < RATE) return; // under a second: nothing worth sending
      const n = seq++, blob = wav(toInt16(all)), sid = sessionId;
      const job = transcribeChunk(blob, sid, n);
      pending.push(job);
      // Emit transcripts strictly in recording order.
      queue = queue.then(() => job).then((text) => { if (text && text.trim()) emit("final", { text: text.trim() }); }, () => { failed = true; });
    }

    function onAudio(frame) {
      const x = resample(frame);
      if (!x.length) return;
      let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i];
      const rms = Math.sqrt(s / x.length);
      emit("level", { rms });
      if (mode === "live") {
        if (ws && ws.readyState === 1) { ws.send(toInt16(x).buffer); wsSent++; }
        return;
      }
      pcm.push(x); pcmLen += x.length;
      quietRun = rms < 0.01 ? quietRun + x.length : 0;
      const t = target();
      // Cut at the first 0.4 s pause after the target length, or at target + 15 s regardless.
      if ((pcmLen >= t && quietRun >= 0.4 * RATE) || pcmLen >= t + 15 * RATE) cutChunk();
    }

    async function openLive() {
      const { token } = await api("POST", "/transcribe/rt-token", {});
      ws = new WebSocket(`wss://eu.rt.speechmatics.com/v2?jwt=${encodeURIComponent(token)}`);
      ws.binaryType = "arraybuffer"; wsSent = 0;
      wsReady = new Promise((ok, no) => {
        ws.onopen = () => ws.send(JSON.stringify({ message: "StartRecognition", audio_format: { type: "raw", encoding: "pcm_s16le", sample_rate: RATE }, transcription_config: { language: "en", operating_point: "enhanced", enable_partials: true, max_delay: 1 } }));
        ws.onerror = () => no(Object.assign(new Error("live_unavailable"), { code: "live_unavailable" }));
        wsDone = new Promise((done) => {
          ws.onmessage = (e) => {
            let m; try { m = JSON.parse(e.data); } catch (x) { return; }
            if (m.message === "RecognitionStarted") ok();
            else if (m.message === "AddPartialTranscript" && m.metadata?.transcript) emit("partial", { text: m.metadata.transcript });
            else if (m.message === "AddTranscript" && m.metadata?.transcript?.trim()) emit("final", { text: m.metadata.transcript.trim() });
            else if (m.message === "EndOfTranscript") done();
            else if (m.message === "Error") { no(Object.assign(new Error(m.reason || "live_error"), { code: "live_unavailable" })); done(); }
          };
          ws.onclose = () => done();
        });
      });
      await wsReady;
    }

    async function start() {
      if (activeRec) return;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
      } catch (e) {
        throw Object.assign(new Error(e.name), { code: e.name === "NotAllowedError" ? "not_granted" : e.name === "AbortError" ? "dismissed" : "mic_error" });
      }
      try { ctx = new AudioContext({ sampleRate: RATE }); } catch (e) { ctx = new AudioContext(); }
      resample = resampler(ctx.sampleRate);
      await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" })));
      node = new AudioWorkletNode(ctx, "dn-tap");
      node.port.onmessage = (e) => onAudio(e.data);
      ctx.createMediaStreamSource(stream).connect(node);
      stream.getAudioTracks().forEach((t) => t.addEventListener("ended", () => { if (activeRec) emit("state", { state: "idle", reason: "ended" }); }));
      if (!sessionId) sessionId = newSessionId();
      failed = false;
      if (mode === "live") { try { await openLive(); } catch (e) { teardown(); throw e; } }
      activeRec = true;
      emit("state", { state: "listening" });
    }

    function teardown() {
      try { node && node.disconnect(); } catch (e) {}
      try { ctx && ctx.close(); } catch (e) {}
      stream && stream.getTracks().forEach((t) => t.stop());
      node = null; ctx = null; stream = null; activeRec = null;
    }

    async function stop() {
      if (!activeRec) return;
      teardown();
      emit("state", { state: "idle", reason: "stopped" });
      if (mode === "live") {
        if (ws && ws.readyState === 1) { ws.send(JSON.stringify({ message: "EndOfStream", last_seq_no: wsSent })); await Promise.race([wsDone, new Promise((ok) => setTimeout(ok, 8000))]); }
        try { ws && ws.close(); } catch (e) {} ws = null;
        return;
      }
      cutChunk();
      await queue;
      pending = [];
      if (failed && typeof window.recMsg === "function") window.recMsg("warn", "Part of the recording couldn't be transcribed.", " Check your connection. The audio is saved with this session, so you can play it back and add anything missing.");
    }

    async function transcribeChunk(blob, sid, n) {
      const up = await api("POST", "/transcribe/upload", { sessionId: sid, seq: n, contentType: "audio/wav" });
      const put = await fetch(up.url, { method: "PUT", headers: { "content-type": up.contentType }, body: blob });
      if (!put.ok) throw Object.assign(new Error("upload_failed"), { code: "upload_failed" });
      const { jobId } = await api("POST", "/transcribe/start", { key: up.key });
      const started = Date.now();
      for (;;) {
        await new Promise((ok) => setTimeout(ok, Date.now() - started < 30000 ? 1500 : 4000));
        const r = await api("GET", `/transcribe/${encodeURIComponent(jobId)}`);
        if (r.status === "done") return r.text || "";
        if (r.status === "failed") throw Object.assign(new Error("transcription_failed"), { code: "transcription_failed" });
        if (Date.now() - started > 10 * 60000) { api("DELETE", `/transcribe/${encodeURIComponent(jobId)}`).catch(() => {}); throw Object.assign(new Error("timeout"), { code: "timeout" }); }
      }
    }

    return {
      background: true,
      start, stop,
      onPartial: (f) => h.partial.push(f),
      onFinal: (f) => h.final.push(f),
      onLevel: (f) => h.level.push(f),
      onState: (f) => h.state.push(f),
      // For the app: "live" for perio voice charting, "chunked" for consultations.
      setMode: (m) => { if (!activeRec) mode = m === "live" ? "live" : "chunked"; },
      // Session = one consultation. Save sessionId on the note (as audioSession) so the audio is deleted with it.
      newSession: () => { if (!activeRec) { sessionId = newSessionId(); seq = 0; } return sessionId; },
      get sessionId() { return sessionId; },
    };
  }

  // Playback and deletion of a session's recording (for the note screen).
  // Deletion is confirmed, never assumed. On 1 Dec 2026 a DELETE returned 200 with deleted:true for a session
  // whose audio was still in S3, so the clinician was told the recording had gone when it had not. The client
  // now re-reads the session afterwards and treats anything still listed as a failure.
  async function audioParts(sessionId) {
    try { return (await api("GET", `/audio/${encodeURIComponent(sessionId)}`)).parts || []; }
    catch (e) { if (e && (e.status === 404 || e.code === "not_found")) return []; throw e; }
  }
  window.dentomicAudio = {
    parts: (sessionId) => audioParts(sessionId),
    remove: async (sessionId) => {
      const res = await api("DELETE", `/audio/${encodeURIComponent(sessionId)}`);
      const left = await audioParts(sessionId);
      if (left.length) throw Object.assign(new Error("audio_not_deleted"), { code: "audio_not_deleted", sessionId, remaining: left.length });
      return res;
    },
  };

  // ---------------- db: Firestore-style documents ----------------
  function colName(path) {
    if (path === "templates" || path === "sops") return path;
    if (/^data\/users\/[^/]+$/.test(path)) return "user";
    throw Object.assign(new Error("unknown collection " + path), { code: "unknown_collection" });
  }
  function makeDb() {
    const cols = {};
    function collection(path) {
      const name = colName(path);
      if (cols[name]) return cols[name];
      const cache = new Map(); const subs = [];
      let loaded = false, timer = null;
      const snap = (fromCache) => ({
        docs: [...cache.entries()].map(([id, data]) => ({ id, exists: true, data: () => data })),
        size: cache.size, empty: !cache.size, metadata: { fromCache: !!fromCache },
      });
      const notify = (fromCache) => subs.forEach(([ok]) => { try { ok(snap(fromCache)); } catch (e) {} });
      async function load() {
        try {
          const r = await api("GET", `/data/${name}`);
          cache.clear(); r.docs.forEach((d) => cache.set(d.id, d.data)); loaded = true; notify(false);
        } catch (e) { subs.forEach(([, no]) => { if (no) try { no(e); } catch (x) {} }); }
      }
      const doc = (id) => {
        id = id || (crypto.randomUUID ? crypto.randomUUID() : rand(12));
        return {
          id,
          async set(data, o) { const merge = !!(o && o.merge); const retentionDays = typeof window.dentomicRetentionDays === "function" ? window.dentomicRetentionDays() : undefined; await api("PUT", `/data/${name}/${encodeURIComponent(id)}`, { data, merge, retentionDays }); cache.set(id, merge ? { ...(cache.get(id) || {}), ...data } : data); notify(true); },
          async update(data) { return this.set(data, { merge: true }); },
          async get() { if (!loaded) await load(); const d = cache.get(id); return { id, exists: d !== undefined, data: () => d }; },
          async delete() { await api("DELETE", `/data/${name}/${encodeURIComponent(id)}`); cache.delete(id); notify(true); },
        };
      };
      const c = {
        doc,
        async add(data) { const r = await api("POST", `/data/${name}`, { data }); cache.set(r.id, data); notify(true); return doc(r.id); },
        onSnapshot(ok, no) {
          subs.push([ok, no]);
          if (loaded) ok(snap(false)); else load();
          if (!timer) timer = setInterval(() => { if (document.visibilityState === "visible") load(); }, 120000);
          return () => { const i = subs.findIndex((s) => s[0] === ok); if (i >= 0) subs.splice(i, 1); };
        },
      };
      cols[name] = c;
      return c;
    }
    return { collection };
  }

  // ---------------- user, downloads ----------------
  const user = { id: async () => { await accessToken(); return decode(tokens.access).sub; }, profile: async () => { await accessToken(); const i = decode(tokens.id); return { email: i.email, name: i.name, gdcNumber: i["custom:gdcNumber"], practice: i["custom:practice"] }; } };
  const downloads = {
    async save({ filename, data }) {
      const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
      const a = Object.assign(document.createElement("a"), { href: url, download: filename || "download" });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    },
  };

  // ---------------- transcription adapter for js/transcribe.js (the app's chunked recorder) ----------------
  // Each chunk: upload link -> PUT to S3 London -> Speechmatics EU1 job -> poll until done -> words with timings.
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function sendChunk(blob, meta) {
    const contentType = String(blob.type || "audio/wav").split(";")[0];
    const up = await api("POST", "/transcribe/upload", { sessionId: meta.session, seq: meta.seq, contentType });
    const put = await fetch(up.url, { method: "PUT", headers: { "content-type": up.contentType }, body: blob });
    if (!put.ok) throw Object.assign(new Error("upload_failed"), { code: "upload_failed" });
    const { jobId } = await api("POST", "/transcribe/start", { key: up.key });
    const began = Date.now(); let wait = 1200;
    for (;;) {
      await sleep(wait); wait = Math.min(wait * 1.25, 4000);
      const r = await api("GET", `/transcribe/${encodeURIComponent(jobId)}`);
      if (r.status === "done") return { words: r.words || [] };
      if (r.status === "failed") throw Object.assign(new Error("transcription_failed"), { code: "transcription_failed" });
      if (Date.now() - began > 10 * 60000) { api("DELETE", `/transcribe/${encodeURIComponent(jobId)}`).catch(() => {}); throw Object.assign(new Error("timeout"), { code: "timeout" }); }
    }
  }
  // With Soniox live transcription the chunked Speechmatics recorder must not be offered: app.js boot() picks it
  // first whenever DENTOMIC_API is set, which would upload audio to S3 instead of streaming to Soniox EU.
  // (Found on 11 Dec: the first pilot build still recorded through the chunked path.)
  window.DENTOMIC_API = C.transcription === "soniox" ? null : {
    transcribeUrl: C.apiUrl + "/transcribe",
    getToken: accessToken,
    send: sendChunk,
    liveKey: async () => ({ key: (await api("POST", "/transcribe/rt-token", {})).token }),
  };

  // ---------------- Soniox (EU) live transcription ----------------
  // The browser asks the backend for a single-use EU key and streams straight to Soniox, which keeps nothing.
  // dentomic stores no audio on this path; the transcript is saved with the note like any other text.
  async function makeSonioxDictation() {
    const { createSonioxDictation } = await import("./soniox-dictation.mjs");
    const request = (op, id, body) => {
      const payload = { purpose: body && body.purpose };
      if (op === "finalise") payload.complete = !!(body && body.complete); // the transcript itself is never sent
      return api("POST", `/recording/${encodeURIComponent(id)}/${op}`, payload);
    };
    return createSonioxDictation({ request });
  }

  // ---------------- claude.use ----------------
  const ready = (async () => {
    try { await finishRedirect(); } catch (e) { console.warn("dentomic: sign-in didn't complete"); }
    if (signedIn()) { try { await accessToken(); } catch (e) {} }
  })();
  const capabilities = {
    sample: () => (signedIn() ? sample : null),
    dictation: () => {
      if (!(signedIn() && navigator.mediaDevices && window.AudioContext && window.AudioWorkletNode)) return null;
      return C.transcription === "soniox" ? makeSonioxDictation() : makeDictation();
    },
    db: () => (signedIn() ? makeDb() : null),
    user: () => (signedIn() ? user : null),
    downloads: () => downloads,
    account: () => null, // billing (Stripe) not connected yet
  };
  window.claude = {
    use: async (name) => { await ready; const f = capabilities[name]; return f ? f() : null; },
  };
})();
