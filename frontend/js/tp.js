// ================= Prioritise my treatment plan =================
// Orders the treatment the clinician planned into the UK phased-care sequence (relieve pain, stabilise,
// re-assess, definitive care, specialist and elective, maintain), colour coded, in its own tab where items
// can be moved, ticked off and written back into the note. dentomic only organises what the clinician
// planned: it never adds, removes or changes a treatment, tooth or material.
(function () {
  const $id = (x) => document.getElementById(x);
  const box = $id("tpBox"); if (!box) return;
  const PHASES = [
    { id: 1, key: "urgent", name: "Relieve pain and infection", desc: "What can't wait: pain, swelling and infection." },
    { id: 2, key: "stabilise", name: "Stabilise", desc: "Control active disease: prevention and oral hygiene, periodontal therapy (BSP Steps 1 and 2), caries removal and restorations, root canal treatment, extraction of unsavable teeth." },
    { id: 3, key: "reassess", name: "Re-assess", desc: "Check the response before complex care: periodontal re-evaluation (about 3 months after Step 2), caries control and engagement." },
    { id: 4, key: "definitive", name: "Definitive care", desc: "Crowns, onlays, bridges, implants and dentures, built on a stable foundation." },
    { id: 5, key: "elective", name: "Specialist and elective", desc: "Orthodontic referral once dentally fit, whitening and cosmetic work. Plan definitive aesthetic work around orthodontics." },
    { id: 6, key: "maintain", name: "Maintain", desc: "Recall and supportive care at the interval set for the patient's risk." },
  ];
  const PH = (id) => PHASES.find((p) => p.id === +id) || PHASES[3];
  const uid = () => "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  let busy = false;
  const tp = () => (typeof note !== "undefined" && note ? note.tp : null);

  // ---------- reading the plan out of the note
  function planLines(text) {
    const heads = window.NOTE_HEADS || [];
    const headIdx = (l) => heads.findIndex(([, lbl]) => new RegExp(`^\\s*${escRe(lbl)}\\s*:`, "i").test(l));
    const want = heads.findIndex(([k]) => k === "PLAN");
    const lines = String(text || "").split("\n"), at = lines.findIndex((l) => headIdx(l) === want);
    if (at < 0) return [];
    const out = [];
    const first = lines[at].replace(/^\s*Treatment plan[^:]*:\s*/i, "").trim();
    if (first && !/:\s*$/.test(first)) out.push(first);
    for (let i = at + 1; i < lines.length && headIdx(lines[i]) < 0; i++) {
      const l = lines[i].trim(); if (!l) continue;
      if (/:\s*$/.test(l) && !/^-/.test(l)) continue; // a sub-label such as "Restorative care:"
      out.push(l.replace(/^[-•*]\s*/, "").replace(/\s*\(done\)\s*$/i, ""));
    }
    return out.filter((x) => x.length > 2).slice(0, 40);
  }
  const TOOTH = /\b(?:[UL][RL][1-8A-E]|[1-4][1-8]|[5-8][1-5])\b/g;
  function painTeeth(text) {
    const set = new Set();
    String(text || "").split("\n").forEach((l) => { if (/pain|ache|tender|sensitiv|swell|abscess|throbb|infect|sinus|fractur/i.test(l)) (l.match(TOOTH) || []).forEach((t) => set.add(t)); });
    return set;
  }

  // ---------- the guideline sequence, without AI (also checks the AI's answer)
  const RULES = [
    [6, 0, /recall|supportive (periodontal )?care|maintenance|routine review|review in \d+ (months?|weeks?)/i, "Maintenance after active treatment"],
    [3, 0, /re-?evaluat|re-?assess/i, "Check the response before definitive care"],
    [5, 0, /ortho|aligner|invisalign|brace/i, "Orthodontics once dentally fit: caries and perio controlled"],
    [5, 1, /whiten|bleach/i, "Whitening before tooth-coloured cosmetic work, so it can be shade-matched"],
    [5, 2, /edge bond|composite bond|cosmetic|veneer/i, "Elective aesthetic work after disease is controlled"],
    [5, 3, /refer/i, "Specialist referral once the patient is dentally stable"],
    [1, 0, /pain|abscess|drain|extirpat|pulpotomy|pulpectomy|emergency|dressing|urgent|swelling|incision/i, "Pain and infection first"],
    [4, 1, /crown|onlay|inlay|post and core|cuspal coverage/i, "Indirect restoration once the tooth is stable"],
    [4, 2, /bridge/i, "Fixed replacement once abutments and perio are stable"],
    [4, 3, /implant/i, "Implants once periodontal disease is stable"],
    [4, 4, /denture|prosthes/i, "Prosthetics after extractions have healed and disease is controlled"],
    [2, 0, /\bohi\b|oral hygiene|prevent|fluoride|duraphat|diet|smok|interdental/i, "Prevention underpins every later phase"],
    [2, 1, /pocket chart|six-point|6ppc|perio(dontal)? chart/i, "Chart to plan and measure periodontal therapy"],
    [2, 2, /scal|debride|\bpsr\b|\brsd\b|subgingival|non-surgical|nspt|periodontal|perio|hygien|step [12]/i, "Periodontal stabilisation (BSP Steps 1 and 2)"],
    [2, 3, /extract|\bxla\b|\bexo\b|remov/i, "Remove unsavable teeth early in stabilisation"],
    [2, 4, /root canal|\brct\b|endo/i, "Root canal treatment before the tooth is restored definitively"],
    [2, 5, /composite|amalgam|\bgic\b|glass ionomer|restoration|filling|fissure|seal|\bmod\b|\bdo\b|\bmo\b/i, "Control caries before definitive work"],
  ];
  function classify(text, pain) {
    const teeth = text.match(TOOTH) || [];
    const isPain = teeth.some((t) => pain.has(t)) && !/crown|onlay|bridge|implant|denture|ortho|whiten|recall/i.test(text);
    if (isPain) return { phase: 1, rank: 1, why: "This tooth was causing symptoms: address pain first" };
    for (const [phase, rank, re, why] of RULES) if (re.test(text)) return { phase, rank, why };
    return { phase: 4, rank: 9, why: "Planned treatment" };
  }
  function byRules(text) {
    const pain = painTeeth(text);
    return planLines(text).map((t) => ({ id: uid(), text: t, ...classify(t, pain), done: false })).sort((a, b) => a.phase - b.phase || a.rank - b.rank).map(({ rank, ...x }) => x);
  }

  function prompt(noteText) {
    return `You are organising a UK dentist's own treatment plan into the phased sequence used in UK practice. You are not planning treatment.

Rules:
1. Use only treatments the clinician wrote in the note's treatment plan (or clearly planned elsewhere in the note). Never add, remove or change a treatment, tooth, surface or material, and never suggest treatment.
2. Keep each item in the clinician's words. Where one line lists several separate treatments, give each its own item.
3. Phases:
 1 Relieve pain and infection: only for a tooth the note says is painful, swollen or infected.
 2 Stabilise: oral hygiene and prevention, periodontal therapy (BSP Steps 1 and 2), caries removal and direct restorations, root canal treatment, extraction of unsavable teeth.
 3 Re-assess: periodontal re-evaluation or other review before complex care.
 4 Definitive care: crowns, onlays, bridges, implants, dentures.
 5 Specialist and elective: orthodontic referral (once dentally fit), whitening, cosmetic bonding, veneers, other referrals.
 6 Maintain: recall and supportive periodontal care.
4. Order items within each phase in the usual sequence: prevention before periodontal therapy before extractions before root canal treatment before fillings; root canal treatment before a crown on the same tooth; whitening before bonding.
5. "why" is a short reason for its place (at most 12 words), about sequencing, never about the patient's diagnosis.
6. Personal details are tokens such as [NAME_1]. Keep them as written.

Note:
"""
${noteText}
"""

Return only JSON: {"items": [{"text": string, "phase": 1 | 2 | 3 | 4 | 5 | 6, "why": string}]}`;
  }

  async function run() {
    if (busy || typeof note === "undefined" || !note) return;
    if (window.planGate && !planGate("prioritise")) return;
    const text = noteBody();
    const fallback = byRules(text);
    if (!fallback.length && !/treatment plan/i.test(text)) { note.tp = { items: [], at: new Date().toISOString(), source: "rules" }; render("There's no treatment plan in the note yet. Add one, or add items here."); showTab("tp"); return; }
    const sourceNote=note, epoch=workspaceEpoch;
    busy = true; render(); if (typeof showTab === "function") showTab("tp");
    let items = null, source = "ai";
    try {
      if (typeof sample !== "undefined" && sample && typeof askJSON === "function") {
        const red = typeof redact === "function" ? redact(text).text : text;
        const out = await askJSON(prompt(red), useModel("check", { effort: "low" }));
        const re = typeof reinsert === "function" ? reinsert : (s) => s;
        const noteTeeth = new Set(text.match(TOOTH) || []);
        items = (out && Array.isArray(out.items) ? out.items : []).map((x) => ({ id: uid(), text: re(String(x && x.text || "").trim()).slice(0, 200), phase: Math.min(6, Math.max(1, Math.round(+x.phase) || 4)), why: String(x && x.why || "").slice(0, 120), done: false }))
          .filter((x) => x.text && (x.text.match(TOOTH) || []).every((t) => noteTeeth.has(t))); // never a tooth the note doesn't mention
        if (!items.length) items = null;
      }
    } catch (e) { items = null; }
    if(workspaceDeleting || note!==sourceNote || epoch!==workspaceEpoch){busy=false;render();return;}
    if (!items) { items = fallback; source = "rules"; }
    items.sort((a, b) => a.phase - b.phase); // stable: keeps the order within a phase
    note.tp = { items, at: new Date().toISOString(), source };
    busy = false;
    if (typeof scheduleSave === "function") scheduleSave();
    render(items.length ? "" : "No treatment items were found in the plan.");
  }

  // ---------- writing the phased plan back into the note
  function planText(items) {
    const out = [];
    PHASES.forEach((p) => { const its = items.filter((x) => x.phase === p.id); if (!its.length) return; out.push(`${p.id}. ${p.name}:`); its.forEach((x) => out.push(`- ${x.text}${x.done ? " (done)" : ""}`)); });
    return out;
  }
  function writeToNote() {
    const T = tp(); if (!T || !T.items.length) return;
    const apply = (text) => {
      const heads = window.NOTE_HEADS || [];
      const headIdx = (l) => heads.findIndex(([, lbl]) => new RegExp(`^\\s*${escRe(lbl)}\\s*:`, "i").test(l));
      const want = heads.findIndex(([k]) => k === "PLAN"), lbl = heads[want] ? heads[want][1] : "Treatment plan";
      const lines = String(text || "").split("\n"), body = [`${lbl}:`, ...planText(T.items)];
      const at = lines.findIndex((l) => headIdx(l) === want);
      if (at >= 0) { let end = at + 1; while (end < lines.length && headIdx(lines[end]) < 0) end++; while (end > at + 1 && !lines[end - 1].trim()) end--; lines.splice(at, end - at, ...body); }
      else { let pos = lines.findIndex((l) => headIdx(l) > want); if (pos < 0) { while (lines.length && !lines[lines.length - 1].trim()) lines.pop(); lines.push("", ...body); } else lines.splice(pos, 0, ...body, ""); }
      return lines.join("\n");
    };
    if (window.toolEdit) toolEdit(apply); else note.text = apply(noteBody());
    if (typeof renderNote === "function") renderNote();
    if (typeof scheduleSave === "function") scheduleSave();
    render("The phased plan is in the note under Treatment plan. Check it before copying.");
  }

  // ---------- the tab
  function render(msg) {
    const T = tp(), items = T ? T.items : [];
    const counts = PHASES.map((p) => items.filter((x) => x.phase === p.id).length);
    const total = items.length, done = items.filter((x) => x.done).length;
    const needsReassess = counts[1] > 0 && (counts[3] + counts[4]) > 0 && counts[2] === 0;
    const bar = total ? `<div class="tp-bar" role="img" aria-label="${PHASES.map((p, i) => counts[i] ? `${p.name} ${counts[i]}` : "").filter(Boolean).join(", ")}">${PHASES.map((p, i) => counts[i] ? `<span class="tp-c${p.id}" style="flex:${counts[i]}">${counts[i]}</span>` : "").join("")}</div>
      <div class="tp-legend">${PHASES.map((p, i) => counts[i] ? `<span><i class="tp-c${p.id}"></i>${esc(p.name)}</span>` : "").join("")}<span class="tp-prog">${done} of ${total} done</span></div>` : "";
    const phaseHtml = (p) => {
      const its = items.filter((x) => x.phase === p.id);
      if (!its.length) return p.id === 3 && needsReassess ? `<div class="tp-ph tp-ph3 tp-check"><div class="tp-ph-h"><span class="tp-num">3</span><b>${esc(p.name)}</b><span class="hint">Checkpoint</span></div><p class="hint">${esc(p.desc)}</p></div>` : "";
      return `<div class="tp-ph tp-ph${p.id}"><div class="tp-ph-h"><span class="tp-num">${p.id}</span><b>${esc(p.name)}</b><span class="hint">${its.length} ${its.length === 1 ? "item" : "items"}</span></div><p class="hint tp-desc">${esc(p.desc)}</p>
        <ol class="tp-items">${its.map((x) => `<li class="${x.done ? "done" : ""}" data-id="${esc(x.id)}">
          <input type="checkbox" data-tp="done" aria-label="Done"${x.done ? " checked" : ""}>
          <div class="tp-txt"><input type="text" data-tp="text" value="${esc(x.text)}" aria-label="Treatment">${x.why ? `<div class="hint">${esc(x.why)}</div>` : ""}</div>
          <select data-tp="phase" aria-label="Phase">${PHASES.map((q) => `<option value="${q.id}"${q.id === x.phase ? " selected" : ""}>${q.id}. ${esc(q.name)}</option>`).join("")}</select>
          <span class="tp-mv"><button type="button" class="btn link" data-tp="up" aria-label="Move up">↑</button><button type="button" class="btn link" data-tp="down" aria-label="Move down">↓</button><button type="button" class="btn link" data-tp="del" aria-label="Remove from this view">✕</button></span>
        </li>`).join("")}</ol></div>`;
    };
    box.innerHTML = `
      <div class="tp-head"><div><h2>Treatment plan</h2><p class="hint">Your plan in the UK phased-care order: pain first, then stabilise, re-assess, definitive care, specialist and elective, then maintenance. dentomic only orders what you planned. It never adds or removes treatment, and the order is yours to change.</p></div>
        <div class="tp-acts"><button type="button" class="btn green" id="tpRun"${busy || !note ? " disabled" : ""}>${busy ? "Prioritising…" : T ? "Prioritise again" : "Prioritise my treatment plan"}</button><button type="button" class="btn primary" id="tpWrite"${total && !busy ? "" : " disabled"}>Write into note</button></div></div>
      ${busy ? `<p class="hint">${typeof spin === "function" ? spin("Ordering the plan…") : "Ordering the plan…"}</p>` : ""}
      ${!note ? `<p class="hint">Draft a clinical note with a treatment plan, then press Prioritise my treatment plan.</p>` : !T && !busy ? `<p class="hint">Press Prioritise my treatment plan to put the note's treatment in order.</p>` : ""}
      ${bar}
      <div class="tp-phases">${PHASES.map(phaseHtml).join("")}</div>
      ${note && T ? `<div class="tp-add"><input type="text" id="tpNew" placeholder="Add an item, e.g. UR6 MO composite" aria-label="Add a treatment item"><select id="tpNewPh" aria-label="Phase">${PHASES.map((q) => `<option value="${q.id}"${q.id === 2 ? " selected" : ""}>${q.id}. ${esc(q.name)}</option>`).join("")}</select><button type="button" class="btn" id="tpAdd">Add</button></div>` : ""}
      ${T && T.source === "rules" && total ? `<p class="hint">Ordered with dentomic's built-in sequencing rules.</p>` : ""}
      <div class="status" id="tpStatus" aria-live="polite">${msg ? esc(msg) : ""}</div>`;
  }
  const save = () => { if (typeof scheduleSave === "function") scheduleSave(); };
  box.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.id === "tpRun") return run();
    if (b.id === "tpWrite") return writeToNote();
    const T = tp(); if (!T) return;
    if (b.id === "tpAdd") { const v = $id("tpNew").value.trim(); if (!v) return; T.items.push({ id: uid(), text: v.slice(0, 200), phase: +$id("tpNewPh").value, why: "", done: false }); T.items.sort((a, c) => a.phase - c.phase); save(); render(); return; }
    const li = b.closest("li[data-id]"); if (!li) return;
    const i = T.items.findIndex((x) => x.id === li.dataset.id); if (i < 0) return;
    const a = b.dataset.tp;
    if (a === "del") T.items.splice(i, 1);
    if (a === "up" || a === "down") {
      const ph = T.items[i].phase, same = T.items.map((x, k) => [x, k]).filter(([x]) => x.phase === ph).map(([, k]) => k), pos = same.indexOf(i), j = same[pos + (a === "up" ? -1 : 1)];
      if (j === undefined) return; [T.items[i], T.items[j]] = [T.items[j], T.items[i]];
    }
    save(); render();
  });
  box.addEventListener("change", (e) => {
    const t = e.target, T = tp(); if (!T) return;
    const li = t.closest("li[data-id]"), x = li && T.items.find((y) => y.id === li.dataset.id); if (!x) return;
    if (t.dataset.tp === "done") { x.done = t.checked; li.classList.toggle("done", t.checked); save(); render(); return; }
    if (t.dataset.tp === "text") { x.text = t.value.trim().slice(0, 200) || x.text; save(); return; }
    if (t.dataset.tp === "phase") { x.phase = +t.value; T.items.sort((a, c) => a.phase - c.phase); save(); render(); }
  });
  box.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.id === "tpNew") { e.preventDefault(); $id("tpAdd").click(); } });

  window.tpCancelSession=()=>{busy=false;};
  window.tpRefresh = () => { const b = $id("tpPrioritise"); if (b) b.disabled = typeof note === "undefined" || !note || busy; if (!busy) render(); };
  window.tpRun = run;
  window.tpByRules = byRules; // used by the tests
  const head = $id("tpPrioritise"); if (head) head.addEventListener("click", run);
  render();
})();
