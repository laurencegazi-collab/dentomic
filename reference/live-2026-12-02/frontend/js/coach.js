"use strict";
// ================= The monthly coaching report (Elite) =================
// Elite only (js/plans.js "coach"). It reads the clinician's own Rate my consultation history for a month
// (window.rateHistory from js/rate.js: date, appointment type, total and the score for each category, plus the
// themes the analysis picked out) and writes one reflective summary the clinician can keep as CPD evidence.
//
// There are no patient details in a rating, so nothing patient-identifiable reaches the model: only dates,
// appointment types, numbers and theme words. The report is the clinician's own reflection, not an assessment
// by dentomic, and it says so on the page and in anything copied out of it.
(function () {
  const $c = (id) => document.getElementById(id);
  const h = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const box = $c("coachBox");
  if (!box) return;
  const MONTH = (d) => d.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const can = (f) => !window.planCan || planCan(f);
  let busy = false, report = null, reportKey = "";

  const monthOf = (iso) => String(iso || "").slice(0, 7);
  function ratingsFor(key) {
    const all = typeof window.rateHistory === "function" ? window.rateHistory() : [];
    return all.filter((r) => monthOf(r.at) === key && !r.demo);
  }
  const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
  const lastMonth = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
  const keyName = (key) => MONTH(new Date(key + "-01T12:00:00"));

  function render() {
    if (!can("coach")) {
      box.innerHTML = `<div class="coach-lock"><b>Monthly coaching report</b>
        <p class="hint">Your month of consultation analyses, written up as a reflective summary you can keep as CPD evidence. Included in Elite.</p></div>`;
      return;
    }
    const key = reportKey || thisMonth(), rs = ratingsFor(key), prev = ratingsFor(lastMonth());
    const head = `<div class="coach-head"><div><b>Monthly coaching report</b>
        <span class="hint">${h(keyName(key))} · ${rs.length} ${rs.length === 1 ? "consultation" : "consultations"} analysed</span></div>
      <div class="coach-btns">
        <select id="coachMonth" aria-label="Month">
          <option value="${thisMonth()}"${key === thisMonth() ? " selected" : ""}>${h(keyName(thisMonth()))}</option>
          <option value="${lastMonth()}"${key === lastMonth() ? " selected" : ""}>${h(keyName(lastMonth()))}</option>
        </select>
        <button type="button" class="btn small primary" id="coachRun"${busy || rs.length < 3 ? " disabled" : ""}>${busy ? "Writing…" : report && report.key === key ? "Write it again" : "Write the report"}</button>
      </div></div>`;
    let body = "";
    if (rs.length < 3) {
      body = `<p class="hint">Three analysed consultations in a month is the least this can say anything useful about. You have ${rs.length} for ${h(keyName(key))}${prev.length ? `, and ${prev.length} for ${h(keyName(lastMonth()))}` : ""}.</p>`;
    } else if (report && report.key === key) {
      const sec = (t, items) => items && items.length ? `<h4>${h(t)}</h4><ul>${items.map((x) => `<li>${h(x)}</li>`).join("")}</ul>` : "";
      body = `<div class="coach-report" id="coachReport">
        <p>${h(report.summary)}</p>
        ${sec("What went well", report.strengths)}
        ${sec("Worth working on", report.development)}
        ${sec("What I'll do next month", report.plan)}
        ${report.cpd ? `<h4>Reflective statement for your CPD record</h4><p>${h(report.cpd)}</p>` : ""}
      </div>
      <div class="coach-btns"><button type="button" class="btn small" id="coachCopy">Copy the report</button></div>
      <p class="hint">Written from your own consultation analyses, which are based on the words in each transcript: they can't hear your tone or judge whether your clinical decisions were right. This is your reflection to check and edit, not an assessment of you by dentomic or anyone else.</p>`;
    } else {
      body = `<p class="hint">${rs.length} analysed consultations in ${h(keyName(key))}. The report looks at your scores by category, how they moved through the month, and the themes the analyses kept raising.</p>`;
    }
    box.innerHTML = head + body;
  }

  function digest(rs) {
    const cats = {};
    rs.forEach((r) => Object.entries(r.scores || {}).forEach(([k, v]) => { if (typeof v === "number") (cats[k] = cats[k] || []).push(v); }));
    const themes = {};
    rs.forEach((r) => (r.themes || []).forEach((t) => { themes[t] = (themes[t] || 0) + 1; }));
    return {
      consultations: rs.length,
      byDate: rs.map((r) => ({ date: String(r.at).slice(0, 10), type: r.tpl || "", total: r.total })),
      categoryAverages: Object.fromEntries(Object.entries(cats).map(([k, v]) => [k, Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10])),
      recurringThemes: Object.entries(themes).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([t, n]) => `${t} (${n})`),
    };
  }

  async function run() {
    const key = reportKey || thisMonth(), rs = ratingsFor(key);
    if (busy || rs.length < 3) return;
    if (typeof askJSON !== "function") return;
    busy = true; render();
    try {
      const prev = ratingsFor(lastMonth());
      const prompt = `You are writing a UK dentist's own monthly reflective summary of how their consultations went, for their CPD record.

Here is their consultation analysis data for ${keyName(key)}. Every score is out of the maximum for that category. There are no patient details here and you must not invent any.
${JSON.stringify(digest(rs), null, 1)}
${prev.length >= 3 ? `\nThe month before, for comparison:\n${JSON.stringify(digest(prev), null, 1)}` : ""}

Write it in the dentist's own voice, first person, plain UK English and UK spelling. No bullet characters inside the strings, no headings inside the strings, no exclamation marks.

Rules:
1. Only use what is in the data. Never invent a consultation, a patient, a number or a theme.
2. The scores come from transcripts alone, so they say what was covered and explained, not whether the clinical decisions were right. Never imply the analysis judged clinical quality.
3. Be specific about numbers and movement where the data shows it, and say plainly where it does not show enough to draw a conclusion.
4. Encouraging but honest. No flattery, and no telling the dentist they are failing.

Return JSON:
{"summary": "two or three sentences on the month overall, naming the figures that matter",
 "strengths": ["two to four things the data supports, each one sentence"],
 "development": ["two to four things to work on, each one sentence, each tied to a category or a recurring theme"],
 "plan": ["two to four specific things to do next month, each one sentence and actually doable in a surgery"],
 "cpd": "a short paragraph the dentist could paste into their CPD record as a reflective statement"}`;
      const out = await askJSON(prompt, useModel("coach", { effort: "low" }));
      const arr = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim()).slice(0, 4) : []);
      const str = (v) => (typeof v === "string" && v.trim() ? v.trim() : "");
      if (!str(out && out.summary)) throw new Error("empty");
      report = { key, summary: str(out.summary), strengths: arr(out.strengths), development: arr(out.development), plan: arr(out.plan), cpd: str(out.cpd) };
    } catch (e) {
      report = null;
      const msg = typeof aiErrorMessage === "function" ? aiErrorMessage(e)[0] : "That didn't work.";
      busy = false; render();
      const b = $c("coachRun"); if (b) b.insertAdjacentHTML("afterend", `<span class="hint">${h(msg)}</span>`);
      return;
    }
    busy = false; render();
  }

  box.addEventListener("click", (e) => {
    if (e.target.closest("#coachRun")) { run(); return; }
    if (e.target.closest("#coachCopy")) {
      const el = $c("coachReport"); if (!el) return;
      const text = el.innerText.trim() + "\n\nWritten from my own dentomic consultation analyses and reviewed by me.";
      navigator.clipboard.writeText(text).then(() => { const b = $c("coachCopy"); if (b) { b.textContent = "Copied"; setTimeout(() => { b.textContent = "Copy the report"; }, 1500); } }, () => {});
    }
  });
  box.addEventListener("change", (e) => { if (e.target.id === "coachMonth") { reportKey = e.target.value; render(); } });

  // Draw it whenever My performance opens, and whenever the plan changes.
  const overlay = $c("perfOverlay");
  if (overlay) new MutationObserver(() => { if (!overlay.hidden) render(); }).observe(overlay, { attributes: true, attributeFilter: ["hidden"] });
  window.coachRender = render;
  render();
})();
