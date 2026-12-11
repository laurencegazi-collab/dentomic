// ================= Elite: dentomic learns how you write =================
// When the clinician edits a drafted note, the edits are compared with the AI draft and turned into short
// style rules ("Write 'LA' as 'local anaesthetic'", "Put the BPE before soft tissues"). The rules go into
// every later drafting prompt, so notes come out the way this clinician writes them. Rules change how
// things are written, never what is recorded: nothing that wasn't said can be added by a rule.
// Changes written by dentomic's own tools (perio summary, BSP diagnosis, prioritised plan) go through
// toolEdit(), which applies them to the draft as well, so they are never learned as the clinician's style.
(function () {
  const $id = (x) => document.getElementById(x);
  const MAX_RULES = 30, MAX_IN_PROMPT = 25;
  const KINDS = { wording: "Wording", abbreviation: "Abbreviations", format: "Layout", order: "Order", detail: "Detail", omit: "Leave out" };
  let rules = [], paused = false, busy = false;
  // Rules and their examples must never carry patient details (prompt rule 4). The model is told this, but it is also
  // enforced here: an example with a redaction token, a tooth, a date or a long number is dropped, and a rule whose own
  // text names a person, date or number is rejected. Applied to new rules and to rules already saved.
  const PATIENTISH = /\[[A-Z]+(_[A-Z]+)*_?\d*\]|\b(?:U|L)(?:L|R)\s?[1-8A-E]\b|\b(?:UL|UR|LL|LR|ULQ|URQ|LLQ|LRQ)\s?[1-8]\b|\btooth\s?\d{2}\b|\b\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}\b|\b\d{5,}\b/i;
  const IDENTIFYING = /\[[A-Z]+(_[A-Z]+)*_?\d*\]|\b\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}\b|\b\d{5,}\b/; // a rule's own text may name a notation (e.g. "write teeth as UL6"), never a person, date or number
  const clean = (r) => { if (r && r.example && PATIENTISH.test(r.example)) r.example = ""; return r; };
  try { const s = JSON.parse(localStorage.getItem("dn_style") || "null"); if (s && Array.isArray(s.rules)) { rules = s.rules.filter(ok); paused = !!s.paused; } } catch (e) {}
  function ok(r) { return r && typeof r.text === "string" && r.text.trim() && r.text.length <= 200 && !IDENTIFYING.test(r.text) && !!clean(r); }
  const can = () => (typeof planCan === "function" ? planCan("style") : true);
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const uid = () => "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function persist() {
    try { localStorage.setItem("dn_style", JSON.stringify({ rules, paused })); } catch (e) {}
    if (typeof saveSettings === "function") saveSettings();
  }

  // ---------- what goes into the drafting prompts
  window.noteStyleBlock = function () {
    if (!can() || paused) return "";
    const on = rules.filter((r) => r.on !== false).sort((a, b) => (b.n || 1) - (a.n || 1)).slice(0, MAX_IN_PROMPT);
    if (!on.length) return "";
    return `\nThe clinician's own writing style, learned from their edits to earlier notes. Use it only where compatible with the mandatory UK clinical language and factual fidelity standard. It changes presentation, never clinical facts or certainty.\n${on.map((r) => `- ${r.text}`).join("\n")}\n`;
  };
  window.styleSettings = () => ({ rules, paused });
  window.styleApplySettings = (data) => {
    const s = data && data.style; if (!s || !Array.isArray(s.rules)) return;
    rules = s.rules.filter(ok).slice(0, MAX_RULES); paused = !!s.paused;
    try { localStorage.setItem("dn_style", JSON.stringify({ rules, paused })); } catch (e) {}
    render();
  };

  // ---------- dentomic's own edits are applied to the draft too
  window.toolEdit = function (fn) {
    if (typeof note === "undefined" || !note) return;
    note.text = fn(typeof noteBody === "function" ? noteBody() : note.text || "");
    if (typeof note.draft === "string") note.draft = fn(note.draft);
  };
  window.styleMarkDraft = function () { if (typeof note !== "undefined" && note && typeof noteBody === "function") { note.draft = noteBody(); note.styleSeen = ""; } };

  // ---------- line diff between the draft and the clinician's version
  function hunks(a, b) {
    const A = a.split("\n").map((l) => l.trim()).filter(Boolean), B = b.split("\n").map((l) => l.trim()).filter(Boolean);
    const n = A.length, m = B.length;
    if (n * m > 90000) return [];
    const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const out = []; let cur = null, i = 0, j = 0;
    const flush = () => { if (cur && (cur.before.length || cur.after.length)) out.push(cur); cur = null; };
    while (i < n || j < m) {
      if (i < n && j < m && A[i] === B[j]) { flush(); i++; j++; }
      else if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) { (cur = cur || { before: [], after: [] }).after.push(B[j++]); }
      else { (cur = cur || { before: [], after: [] }).before.push(A[i++]); }
    }
    flush();
    return out;
  }
  const hash = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return String(h); };

  function prompt(hs) {
    const existing = rules.map((r) => `${r.id}: ${r.text}`).join("\n") || "(none yet)";
    const shown = hs.slice(0, 14).map((h, k) => `Edit ${k + 1}\nBefore: ${h.before.join(" / ") || "(nothing)"}\nAfter: ${h.after.join(" / ") || "(deleted)"}`).join("\n\n");
    return `A UK dentist edited an AI-drafted clinical note. Below are the parts they changed. Work out the lasting writing-style preferences these edits show, so future notes can be drafted the way this clinician writes.

Rules:
1. Style only: wording and terminology, abbreviations, layout and format, the order things appear in, level of detail, and things they always delete.
2. Ignore corrections of fact for this patient (a tooth, a finding, a dose, a date, a misheard word, something added because it happened). Those are not style.
3. A rule must never make a future note include something the clinician didn't say in that appointment. "Write X as Y" is fine; "always record Z" is only allowed for how something said is written.
4. No patient details, tooth numbers, names, tokens such as [NAME_1], or clinical findings in a rule.
5. Each rule is one short imperative sentence (at most 25 words), with a short example in the form "before → after".
6. Don't repeat an existing rule. If an edit confirms one, put its id in "confirmed". If an edit contradicts one, put its id in "replaced" and give the new rule.
7. One edit is weak evidence: only make a rule when the edit clearly shows a general preference. Return empty lists if the edits show no lasting style.

Existing rules:
${existing}

Edits:
${shown}

Return only JSON: {"rules": [{"text": string, "kind": "wording" | "abbreviation" | "format" | "order" | "detail" | "omit", "example": string}], "confirmed": [string], "replaced": [string]}`;
  }

  // Learn from one note. Fire-and-forget from copy and session changes; awaited by the "Learn now" button.
  window.styleCapture = async function (n, manual) {
    if (!n || n.isExample || n.demo || typeof n.draft !== "string" || busy) return null;
    if (!can() || paused) return null;
    const now = typeof n.text === "string" ? n.text : null; if (now === null) return manual ? { none: true } : null;
    const h = hash(now); if (n.styleSeen === h && !manual) return null;
    let hs = hunks(n.draft, now);
    const changed = hs.reduce((s, x) => s + x.before.join("").length + x.after.join("").length, 0);
    if (!hs.length || changed < 6) { n.styleSeen = h; return { none: true }; }
    if (typeof sample === "undefined" || !sample || typeof askJSON !== "function") return null;
    busy = true; render();
    try {
      const red = (s) => (typeof redact === "function" ? redact(s).text : s);
      hs = hs.map((x) => ({ before: x.before.map(red), after: x.after.map(red) }));
      const out = await askJSON(prompt(hs), useModel("check", { effort: "low" }));
      n.styleSeen = h;
      const added = [];
      const rep = new Set((out && Array.isArray(out.replaced) ? out.replaced : []).map(String));
      rules = rules.filter((r) => !rep.has(r.id));
      (out && Array.isArray(out.confirmed) ? out.confirmed : []).forEach((id) => { const r = rules.find((x) => x.id === String(id)); if (r) { r.n = (r.n || 1) + 1; r.at = new Date().toISOString(); } });
      (out && Array.isArray(out.rules) ? out.rules : []).forEach((r) => {
        const text = String(r && r.text || "").trim().replace(/\s+/g, " ");
        if (!text || text.length > 200 || IDENTIFYING.test(text)) return;
        const same = rules.find((x) => norm(x.text) === norm(text));
        if (same) { same.n = (same.n || 1) + 1; return; }
        const nr = { id: uid(), text, kind: KINDS[r.kind] ? r.kind : "wording", example: (() => { const e = String(r.example || "").slice(0, 160); return PATIENTISH.test(e) ? "" : e; })(), n: 1, on: true, at: new Date().toISOString() };
        rules.unshift(nr); added.push(nr);
      });
      if (rules.length > MAX_RULES) rules = rules.sort((a, b) => (b.n || 1) - (a.n || 1) || Date.parse(b.at || 0) - Date.parse(a.at || 0)).slice(0, MAX_RULES);
      persist();
      if (added.length) toast(added);
      return { added };
    } catch (e) { return { error: e }; }
    finally { busy = false; render(); }
  };

  function toast(added) {
    const el = $id("styleNote"); if (!el) return;
    el.hidden = false;
    el.innerHTML = `<b>dentomic learned ${added.length === 1 ? "something" : added.length + " things"} about how you write:</b> ${added.slice(0, 3).map((r) => esc(r.text)).join(" · ")} <button type="button" class="btn link" data-style="open">See my writing style</button>`;
  }

  // ---------- the "My writing style" card on Your profile
  function render() {
    const box = $id("styleCard"); if (!box) return;
    if (!can()) {
      box.innerHTML = `<div class="st-head"><div><b>My writing style</b> <span class="st-tag">Elite</span><div class="hint">On Elite, dentomic learns from every edit you make to a note, so the next notes come out the way you'd write them. Most clinicians stop editing within a few weeks.</div></div><button type="button" class="btn small" data-style="plans">See Elite</button></div>`;
      return;
    }
    const on = rules.filter((r) => r.on !== false).length;
    box.innerHTML = `<div class="st-head"><div><b>My writing style</b> <span class="st-tag">Elite</span><div class="hint">${rules.length ? `${rules.length} ${rules.length === 1 ? "rule" : "rules"} learned from your edits, ${on} in use. They change how notes are worded and laid out, never what is recorded.` : "Edit a drafted note the way you like it, then copy it or move to another session. dentomic learns from the changes."}</div></div>
      <div class="st-acts"><label class="tick"><input type="checkbox" data-style="pause"${paused ? " checked" : ""}> Pause learning</label><button type="button" class="btn small" data-style="now"${busy ? " disabled" : ""}>${busy ? "Learning…" : "Learn from the current note"}</button></div></div>
      ${rules.length ? `<ul class="st-list">${rules.map((r) => `<li class="${r.on === false ? "off" : ""}" data-id="${esc(r.id)}"><span class="st-kind">${esc(KINDS[r.kind] || "Wording")}</span><div><div>${esc(r.text)}</div>${r.example ? `<div class="hint">${esc(r.example)}</div>` : ""}</div><span class="st-n" title="Times your edits showed this">×${r.n || 1}</span><label class="switch"><input type="checkbox" data-style="toggle"${r.on === false ? "" : " checked"}><span class="sw" aria-hidden="true"></span><span class="sr-only">Use this rule</span></label><button type="button" class="btn link" data-style="del" aria-label="Delete this rule">Delete</button></li>`).join("")}</ul>` : ""}
      ${rules.length ? `<div class="actions" style="justify-content:flex-start"><button type="button" class="btn link" data-style="clear">Forget all learned style</button></div>` : ""}
      <div class="status" id="styleStatus" aria-live="polite"></div>`;
  }
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-style]"); if (!b || b.type === "checkbox") return;
    const a = b.dataset.style;
    if (a === "open") { if (typeof openProfile === "function") openProfile(); else { const btn = $id("profileBtn"); if (btn) btn.click(); } setTimeout(() => { const c = $id("styleCard"); if (c) c.scrollIntoView({ behavior: "smooth", block: "center" }); }, 150); return; }
    if (a === "plans") { if (typeof openAccount === "function") openAccount(); return; }
    if (a === "now") {
      const r = await window.styleCapture(typeof note !== "undefined" ? note : null, true);
      const msg = !r ? "Draft a note and edit it first." : r.error ? "Couldn't learn from this note just now. Try again in a minute." : r.none ? "No edits to learn from in this note yet." : r.added && r.added.length ? `Learned ${r.added.length} new ${r.added.length === 1 ? "rule" : "rules"}.` : "Your edits matched what dentomic already knows.";
      if ($id("styleStatus")) setStatus("styleStatus", msg, !!(r && r.error)); return;
    }
    const li = b.closest("li[data-id]");
    if (a === "del" && li) { rules = rules.filter((r) => r.id !== li.dataset.id); persist(); render(); }
    if (a === "clear" && confirm("Forget everything dentomic has learned about how you write?")) { rules = []; persist(); render(); }
  });
  document.addEventListener("change", (e) => {
    const t = e.target; if (!t.dataset || !t.dataset.style) return;
    if (t.dataset.style === "pause") { paused = t.checked; persist(); render(); }
    if (t.dataset.style === "toggle") { const li = t.closest("li[data-id]"), r = li && rules.find((x) => x.id === li.dataset.id); if (r) { r.on = t.checked; li.classList.toggle("off", !t.checked); persist(); } }
  });
  window.styleRender = render;
  render();
})();
