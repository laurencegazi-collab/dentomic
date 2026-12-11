// ================= Corporate management: named clinician record-keeping audit (test account) =================
// The first page of the corporate view. A dental group can run this audit on notes written in its own practice
// software (here Software of Excellence, SOE), as a self-improvement exercise, then repeat it once clinicians write
// their notes with dentomic, to show the difference in records, consent and radiograph reporting.
// Each clinician is shown with their own results, as in a practice clinical audit; "Anonymise" replaces names with
// letters for presenting to the wider group. Clinicians and figures are fictional, generated from a fixed seed.
(function () {
  if (!window.DENTOMIC_CORPORATE) return; // corporate management switched off (js/features.js)
  const $a = (id) => document.getElementById(id);
  const escA = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const view = $a("corpView"), tabs = view && view.querySelector(".rp-tabs"); if (!view || !tabs) return;
  const GROUP_NAME = "Riverside Dental Group", RECORDS = 20, STANDARD = 90;

  let seed = 20112026;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;

  // Audit domains: % of criteria met across the clinician's 20 records. [label, short, criteria, SOE mean, dentomic mean, source]
  const DOM = [
    ["Medical history", "MH", "Medical history checked and updated at every examination; medications and allergies recorded.", 89, 99, "CQC MB8"],
    ["Examination", "Exam", "Extra-oral, soft tissues and oral cancer screen, BPE, hard tissues charted.", 78, 97.5, "CQC MB8"],
    ["Radiographs", "X-rays", "Justification, report and quality grade for every exposure (IR(ME)R 2017).", 62, 96.5, "IR(ME)R"],
    ["Risk assessment", "Risk", "Caries, periodontal, tooth surface loss and oral cancer risk recorded.", 49, 95.5, "CQC MB8"],
    ["Diagnosis", "Dx", "A diagnosis recorded for each problem, informing the plan.", 77, 97, "CQC MB8"],
    ["Consent", "Consent", "Options including no treatment, risks and benefits, and consent recorded.", 58, 96, "GDC 3"],
    ["Treatment plan and costs", "Plan", "Itemised plan with costs, NHS and private separated.", 63, 88.5, "CQC MB8"],
    ["Preventive advice", "Prevention", "Advice in line with Delivering Better Oral Health.", 54, 92, "CQC MB8"],
    ["Recall", "Recall", "Recall interval with NICE CG19 rationale.", 76, 98.5, "NICE CG19"],
  ];
  const NAMES = [
    ["Dr Sarah Mitchell", "Northcote"], ["Dr James Okafor", "Northcote"], ["Dr Priya Shah", "Northcote"], ["Dr Tom Hughes", "Northcote"], ["Dr Aisha Rahman", "Northcote"],
    ["Dr Daniel Novak", "Riverside"], ["Dr Emma Clarke", "Riverside"], ["Dr Ravi Patel", "Riverside"], ["Dr Sophie Turner", "Riverside"],
    ["Dr Michael Byrne", "Parkview"], ["Dr Hannah Lee", "Parkview"], ["Dr Omar Haddad", "Parkview"], ["Dr Chloe Bennett", "Parkview"],
    ["Dr Lukas Weber", "Hillside"], ["Dr Fatima Ali", "Hillside"], ["Dr George Evans", "Hillside"], ["Dr Mei Chen", "Hillside"],
    ["Dr Ben Carter", "Kingsgate"], ["Dr Laura Moretti", "Kingsgate"], ["Dr Kwame Asante", "Kingsgate"],
  ];
  const CLIN = NAMES.map(([name, practice], i) => {
    const a = gauss(), comm = gauss();
    const soe = DOM.map(([, , , m]) => clamp(m + a * 9 + gauss() * 7, 18, 99)), dm = DOM.map(([, , , , m]) => clamp(m - 2.5 + a * 3.8 + gauss() * 2.8, 70, 100));
    const so = mean(soe), dn = mean(dm);
    return { i, name, anon: `Clinician ${String.fromCharCode(65 + i)}`, practice, soe, dm, so, dn, gain: dn - so, consult: clamp(80 + comm * 4.5 + a * 1.2, 66, 95),
      cs: soe[5], cd: dm[5], xs: soe[2], xd: dm[2] };
  });
  const G = { so: mean(CLIN.map((c) => c.so)), dn: mean(CLIN.map((c) => c.dn)), dom: DOM.map((_, k) => [mean(CLIN.map((c) => c.soe[k])), mean(CLIN.map((c) => c.dm[k]))]),
    metS: CLIN.filter((c) => c.so >= STANDARD).length, metD: CLIN.filter((c) => c.dn >= STANDARD).length, consult: mean(CLIN.map((c) => c.consult)) };
  const best = CLIN.slice().sort((a, b) => b.gain - a.gain)[0];
  const domGain = G.dom.map(([s, d], k) => ({ k, s, d, g: d - s })).sort((a, b) => b.g - a.g);

  // ---------- State ----------
  let anon = false, sortBy = "gain", fPractice = "all", open = null;
  const nm = (c) => (anon ? c.anon : c.name);
  const f0 = (x) => Math.round(x), f1 = (x) => x.toFixed(1), sgn = (x) => (x >= 0 ? "+" : "−") + Math.abs(Math.round(x));
  const tone = (v) => (v >= STANDARD ? "ok" : v >= 75 ? "mid" : "low");
  const pill = (v) => `<span class="au-pill ${tone(v)}">${f0(v)}%</span>`;

  function rows() {
    const list = CLIN.filter((c) => fPractice === "all" || c.practice === fPractice);
    const by = { gain: (a, b) => b.gain - a.gain, name: (a, b) => nm(a).localeCompare(nm(b)), soe: (a, b) => a.so - b.so, dm: (a, b) => b.dn - a.dn, consult: (a, b) => b.consult - a.consult };
    return list.sort(by[sortBy]);
  }
  // Next focus for a clinician: their lowest domain with dentomic, then their biggest gain
  const focus = (c) => { const k = c.dm.indexOf(Math.min(...c.dm)); return DOM[k][0]; };
  const gainDom = (c) => { const g = c.dm.map((d, k) => d - c.soe[k]), k = g.indexOf(Math.max(...g)); return [DOM[k][0], c.soe[k], c.dm[k]]; };

  function detail(c) {
    const [gd, gs, gn] = gainDom(c);
    return `<div class="au-detail">
      <div class="au-dbars">${DOM.map(([l, , crit], k) => `<div class="au-dbar" data-tip="<b>${escA(l)}</b><br>${escA(crit)}<br>SOE ${f0(c.soe[k])}% · dentomic ${f0(c.dm[k])}%">
        <span class="au-dl">${escA(l)}</span>
        <span class="au-track"><i class="s" style="width:${c.soe[k]}%"></i><i class="d" style="width:${c.dm[k]}%"></i><em style="left:${STANDARD}%"></em></span>
        <span class="au-dv">${f0(c.soe[k])}% → <b>${f0(c.dm[k])}%</b></span></div>`).join("")}</div>
      <div class="au-self">
        <h4>Self-improvement summary</h4>
        <p><b>Overall:</b> ${f0(c.so)}% of record-keeping criteria met in SOE notes, ${f0(c.dn)}% with dentomic (${sgn(c.gain)} points). ${c.dn >= STANDARD ? `Meets the group's ${STANDARD}% standard.` : `Below the group's ${STANDARD}% standard.`}</p>
        <p><b>Biggest improvement:</b> ${escA(gd.toLowerCase())}, ${f0(gs)}% → ${f0(gn)}%.</p>
        <p><b>Next focus:</b> ${escA(focus(c).toLowerCase())} (${f0(Math.min(...c.dm))}%).</p>
        <p><b>Rate my consultation:</b> ${f1(c.consult)} average across the re-audit consultations${c.consult < G.consult - 2 ? "; communication is the area to develop next" : ""}.</p>
      </div></div>`;
  }
  function tableHtml() {
    const th = (k, l, cls) => `<th class="${cls || ""}"><button type="button" class="au-sort${sortBy === k ? " on" : ""}" data-sort="${k}">${l}${sortBy === k ? " ↓" : ""}</button></th>`;
    return `<div class="scroll"><table class="ctable au-table"><thead><tr>
      ${th("name", "Clinician")}<th class="num">Records</th>${th("soe", "SOE notes", "num")}${th("dm", "With dentomic", "num")}${th("gain", "Change", "num")}
      <th class="au-mini">SOE → dentomic</th><th class="num">Consent</th><th class="num">Radiographs</th>${th("consult", "Rate my consultation", "num")}<th>${STANDARD}% standard</th></tr></thead><tbody>
      ${rows().map((c) => `<tr class="au-row${open === c.i ? " open" : ""}" data-i="${c.i}" tabindex="0" aria-expanded="${open === c.i}">
        <td><div class="au-nm">${escA(nm(c))}</div><div class="rp-sub">${escA(c.practice)}</div></td>
        <td class="num">${RECORDS} + ${RECORDS}</td><td class="num">${pill(c.so)}</td><td class="num">${pill(c.dn)}</td>
        <td class="num au-gain">${sgn(c.gain)}</td>
        <td class="au-mini"><span class="au-db"><em style="left:${c.so}%"></em><i style="left:${c.so}%;width:${c.dn - c.so}%"></i><b style="left:${c.dn}%"></b><u style="left:${STANDARD}%"></u></span></td>
        <td class="num">${f0(c.cs)}% → <b>${f0(c.cd)}%</b></td><td class="num">${f0(c.xs)}% → <b>${f0(c.xd)}%</b></td>
        <td class="num"><span class="au-con">${f1(c.consult)}</span><div class="rp-sub">SOE: not measured</div></td>
        <td>${c.dn >= STANDARD ? `<span class="au-met">Met</span>` : `<span class="au-not">Not yet</span>`}${c.so >= STANDARD ? "" : `<div class="rp-sub">SOE: not met</div>`}</td></tr>
        ${open === c.i ? `<tr class="au-exp"><td colspan="10">${detail(c)}</td></tr>` : ""}`).join("")}
    </tbody></table></div>`;
  }
  function domSvg() {
    const W = 640, H = 300, L = 170, R = 50, T = 24, B = 26, n = DOM.length, rh = (H - T - B) / n, X = (v) => L + (v / 100) * (W - L - R);
    return `<svg viewBox="0 0 ${W} ${H}" class="cp-svg" role="img" aria-label="Group average by audit domain, SOE notes against dentomic">
      <rect x="${L}" y="6" width="10" height="10" rx="2" fill="#c8c3d6"/><text x="${L + 15}" y="15" class="cp-ax">SOE notes</text>
      <rect x="${L + 90}" y="6" width="10" height="10" rx="2" fill="#1c5cab"/><text x="${L + 105}" y="15" class="cp-ax">With dentomic</text>
      ${[0, 25, 50, 75, 100].map((v) => `<line x1="${X(v)}" x2="${X(v)}" y1="${T}" y2="${H - B}" class="cp-grid"/><text x="${X(v)}" y="${H - B + 15}" text-anchor="middle" class="cp-ax">${v}%</text>`).join("")}
      <line x1="${X(STANDARD)}" x2="${X(STANDARD)}" y1="${T}" y2="${H - B}" stroke="#1d6b3a" stroke-dasharray="3 3"/>
      ${DOM.map(([l], k) => { const y = T + k * rh, [s, d] = G.dom[k]; return `<g data-tip="<b>${escA(l)}</b><br>SOE ${f0(s)}% · dentomic ${f0(d)}%"><text x="${L - 8}" y="${y + rh / 2 + 4}" text-anchor="end" class="cp-lbl">${escA(l)}</text>
        <rect x="${L}" y="${y + rh * 0.14}" width="${X(s) - L}" height="${rh * 0.32}" rx="3" fill="#c8c3d6"/><rect x="${L}" y="${y + rh * 0.5}" width="${X(d) - L}" height="${rh * 0.32}" rx="3" fill="#1c5cab"/>
        <text x="${X(d) + 5}" y="${y + rh * 0.78}" class="cp-ax">${f0(d)}%</text></g>`; }).join("")}
    </svg>`;
  }

  // ---------- Page ----------
  const box = document.createElement("div"); box.id = "auView"; box.className = "rp au";
  tabs.after(box);
  function render() {
    const practices = [...new Set(CLIN.map((c) => c.practice))];
    box.innerHTML = `
      <div class="cp-head"><div><h2>Clinician record-keeping audit</h2>
        <div class="hint">${GROUP_NAME} · ${CLIN.length} dentists · ${RECORDS} consecutive examination records each, audited against GDC, CQC and NICE record-keeping criteria · Audit 1: notes written in Software of Excellence (SOE), June 2026 · Audit 2: notes written with dentomic, November 2026 · fictional clinicians and made-up data</div></div>
        <div class="cp-filters">
          <label for="auPractice">Practice<select id="auPractice"><option value="all">All practices</option>${practices.map((p) => `<option${fPractice === p ? " selected" : ""}>${escA(p)}</option>`).join("")}</select></label>
          <label class="au-anon"><input type="checkbox" id="auAnon"${anon ? " checked" : ""}> Anonymise</label>
          <button type="button" class="btn primary" id="auPdf">Download audit PDF</button><span class="status" id="auStatus" aria-live="polite"></span></div></div>
      <div class="au-frame"><b>Run it on your own software first.</b> Any group can audit its clinicians' notes in the software it already uses (SOE, Dentally, R4 and others) as a self-improvement exercise. Each clinician gets their own results against the same criteria. Re-audit after three months with dentomic to see the difference in records, consent and radiograph reporting.</div>
      <div class="cp-kpis">
        <div class="cp-kpi"><div class="k">Average record score</div><div class="v">${f0(G.so)}<small>%</small> → ${f0(G.dn)}<small>%</small></div><span class="cp-delta up">▲ ${f0(G.dn - G.so)} pts with dentomic</span></div>
        <div class="cp-kpi"><div class="k">Consent fully recorded</div><div class="v">${f0(G.dom[5][0])}<small>%</small> → ${f0(G.dom[5][1])}<small>%</small></div><span class="cp-delta up">Options, risks, benefits, consent</span></div>
        <div class="cp-kpi"><div class="k">Radiographs (IR(ME)R)</div><div class="v">${f0(G.dom[2][0])}<small>%</small> → ${f0(G.dom[2][1])}<small>%</small></div><span class="cp-delta up">Justification, report and grade</span></div>
        <div class="cp-kpi"><div class="k">Dentists meeting ${STANDARD}% standard</div><div class="v">${G.metS} → ${G.metD}<small> of ${CLIN.length}</small></div><span class="cp-delta up">SOE notes → with dentomic</span></div>
        <div class="cp-kpi accent"><div class="k">Biggest individual improvement</div><div class="v">${sgn(best.gain)}<small> pts</small></div><span class="cp-delta flat">${escA(nm(best))}: ${f0(best.so)}% → ${f0(best.dn)}%</span></div>
      </div>
      <div class="cp-card"><div class="cp-cardhead"><div><h3>Clinicians</h3><div class="hint">Share of the audit criteria met across each clinician's ${RECORDS} records. Sort by any underlined heading; select a clinician for their breakdown by domain and self-improvement summary. Rate my consultation is only available with dentomic.</div></div></div>${tableHtml()}</div>
      <div class="cp-row two">
        <div class="cp-card"><h3>By audit domain</h3><div class="hint">Group average for each part of the record. Dashed line: the group's ${STANDARD}% standard.</div>${domSvg()}</div>
        <div class="cp-card"><h3>What changed</h3><ul class="au-points">
          <li><b>Largest gains:</b> ${domGain.slice(0, 3).map((x) => `${DOM[x.k][0].toLowerCase()} (${f0(x.s)}% → ${f0(x.d)}%)`).join(", ")}. These are the parts of a record that are easiest to miss when typing notes after the appointment.</li>
          <li><b>Consent:</b> options including no treatment, risks and benefits were fully recorded in ${f0(G.dom[5][0])}% of SOE records and ${f0(G.dom[5][1])}% with dentomic, because what was discussed in the surgery is captured from the conversation.</li>
          <li><b>Consistency:</b> scores in SOE ranged from ${f0(Math.min(...CLIN.map((c) => c.so)))}% to ${f0(Math.max(...CLIN.map((c) => c.so)))}%; with dentomic, from ${f0(Math.min(...CLIN.map((c) => c.dn)))}% to ${f0(Math.max(...CLIN.map((c) => c.dn)))}%.</li>
          <li><b>Still to improve:</b> ${domGain.slice().sort((a, b) => a.d - b.d).slice(0, 2).map((x) => `${DOM[x.k][0].toLowerCase()} (${f0(x.d)}%)`).join(" and ")}: these depend on what is said in the appointment, so they suit whole-team CPD.</li>
        </ul></div>
      </div>
      <div class="hint rp-method">How the audit works: ${RECORDS} consecutive examination records per clinician are scored against the criteria for each domain (hover a domain for its criteria): GDC Standards for the Dental Team (4.1, principle 3), CQC dental mythbuster 8, IR(ME)R 2017 and NICE CG19. Audit 1 uses notes from the practice's own software; audit 2 repeats it with notes written with dentomic. Run it openly, with clinicians' knowledge, as a self-improvement exercise: share each clinician's own results with them, and use Anonymise when presenting to the wider group.</div>`;
    bindTips(box);
  }
  const tip = document.createElement("div"); tip.className = "cp-tip"; tip.hidden = true; document.body.appendChild(tip);
  function bindTips(root) {
    root.querySelectorAll("[data-tip]").forEach((el) => {
      el.addEventListener("pointermove", (e) => { tip.innerHTML = el.dataset.tip; tip.hidden = false; const r = tip.getBoundingClientRect(); tip.style.left = Math.min(e.clientX + 14, innerWidth - r.width - 8) + "px"; tip.style.top = Math.min(e.clientY + 14, innerHeight - r.height - 8) + "px"; });
      el.addEventListener("pointerleave", () => { tip.hidden = true; });
    });
  }
  box.addEventListener("click", (e) => {
    const s = e.target.closest("[data-sort]"); if (s) { sortBy = s.dataset.sort; render(); return; }
    if (e.target.id === "auPdf") { downloadPdf(); return; }
    const r = e.target.closest(".au-row"); if (r) { const i = +r.dataset.i; open = open === i ? null : i; tip.hidden = true; render(); }
  });
  box.addEventListener("keydown", (e) => { const r = e.target.closest(".au-row"); if (r && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); r.click(); } });
  box.addEventListener("change", (e) => {
    if (e.target.id === "auPractice") { fPractice = e.target.value; render(); }
    if (e.target.id === "auAnon") { anon = e.target.checked; render(); }
  });
  render();
  window.corpAuditData = () => ({ CLIN, G });

  // ---------- PDF ----------
  async function downloadPdf() {
    const st = (m, err) => setStatus("auStatus", m, err);
    if (typeof downloads === "undefined" || !downloads) { st("Downloads aren't available in this view.", true); return; }
    st(spin("Making the audit report…"));
    try {
      const JsPDF = await loadJsPdf();
      const doc = new JsPDF({ unit: "mm", format: "a4", orientation: "landscape" }), PW = 297, PH = 210, M = 14, W = PW - 2 * M;
      const INK = [43, 42, 63], MUTED = [110, 107, 132], LINE = [222, 219, 232], BLUE = [28, 92, 171], OK = [29, 107, 58], MID = [143, 83, 0], LOW = [163, 50, 47];
      const S = (s) => pdfSafe(String(s).replace(/→/g, "->").replace(/−/g, "-"));
      const font = (size, style, col) => { doc.setFont("helvetica", style || "normal"); doc.setFontSize(size); doc.setTextColor(...(col || INK)); };
      let y, page = 1;
      const footer = () => { font(7.5, "normal", MUTED); doc.text(S(`${GROUP_NAME} · clinician record-keeping audit · fictional clinicians, made-up data${anon ? " · anonymised" : ""}`), M, PH - 7); doc.text(`Page ${page}`, PW - M, PH - 7, { align: "right" }); };
      const col = (v) => (v >= STANDARD ? OK : v >= 75 ? MID : LOW);

      doc.setFillColor(239, 238, 251); doc.rect(0, 0, PW, 30, "F");
      font(8.5, "bold", BLUE); doc.text("dentomic · clinician audit", M, 10);
      font(16, "bold", INK); doc.text("Clinician record-keeping audit: SOE notes against dentomic", M, 18);
      font(8.5, "normal", MUTED); doc.text(S(`${GROUP_NAME} · ${CLIN.length} dentists · ${RECORDS} examination records each per audit · Audit 1: Software of Excellence notes (June 2026) · Audit 2: dentomic notes (November 2026) · ${STANDARD}% standard`), M, 24.5);
      y = 38;
      const kp = [["Average record score", `${f0(G.so)}% -> ${f0(G.dn)}%`], ["Consent fully recorded", `${f0(G.dom[5][0])}% -> ${f0(G.dom[5][1])}%`], ["Radiographs (IR(ME)R)", `${f0(G.dom[2][0])}% -> ${f0(G.dom[2][1])}%`], [`Meeting ${STANDARD}% standard`, `${G.metS} -> ${G.metD} of ${CLIN.length}`], ["Rate my consultation (dentomic)", f1(G.consult)]];
      const tw = (W - 4 * 4) / 5;
      kp.forEach(([l, v], i) => { const x = M + i * (tw + 4); doc.setDrawColor(...LINE); doc.setFillColor(255, 255, 255); doc.roundedRect(x, y - 6, tw, 16, 2, 2, "FD"); font(7.5, "normal", MUTED); doc.text(S(l), x + 3, y - 1.5); font(12.5, "bold", INK); doc.text(S(v), x + 3, y + 6); });
      y += 18;
      // clinician table
      // column positions (mm from the left margin): name, practice, SOE, dentomic, change, 9 domain pairs, consultation, standard
      const X = { pr: 40, so: 76, dn: 92, ch: 105, d0: 110, dw: 15.2, co: 255, st: W };
      const dx = (k) => M + X.d0 + k * X.dw;
      const head = () => { font(7.2, "bold", MUTED);
        doc.text("Clinician", M, y); doc.text("Practice", M + X.pr, y); doc.text("SOE", M + X.so, y, { align: "right" }); doc.text("dentomic", M + X.dn, y, { align: "right" }); doc.text("Change", M + X.ch, y, { align: "right" });
        DOM.forEach(([, sh], k) => doc.text(S(sh), dx(k) + X.dw / 2, y, { align: "center" })); doc.text("Consult.", M + X.co, y, { align: "right" }); doc.text("Std", M + X.st, y, { align: "right" });
        y += 1.8; doc.setDrawColor(...LINE); doc.line(M, y, M + W, y); y += 4; };
      head();
      font(6.5, "italic", MUTED); doc.text("Domain columns show SOE -> dentomic (% of criteria met).", M, y - 0.5); y += 3.5;
      rows().forEach((c) => {
        if (y > PH - 16) { footer(); doc.addPage(); page++; y = M + 4; head(); }
        font(8, "bold", INK); doc.text(S(nm(c)), M, y); font(8, "normal", MUTED); doc.text(S(c.practice), M + X.pr, y);
        font(8, "bold", col(c.so)); doc.text(`${f0(c.so)}%`, M + X.so, y, { align: "right" }); font(8, "bold", col(c.dn)); doc.text(`${f0(c.dn)}%`, M + X.dn, y, { align: "right" });
        font(8, "bold", OK); doc.text(S(sgn(c.gain)), M + X.ch, y, { align: "right" });
        DOM.forEach((_, k) => { font(7, "normal", col(c.soe[k])); doc.text(`${f0(c.soe[k])}`, dx(k) + 6.6, y, { align: "right" }); font(7, "bold", col(c.dm[k])); doc.text(`${f0(c.dm[k])}`, dx(k) + 13.6, y, { align: "right" }); });
        font(8, "normal", INK); doc.text(f1(c.consult), M + X.co, y, { align: "right" }); font(8, "bold", c.dn >= STANDARD ? OK : MID); doc.text(c.dn >= STANDARD ? "Met" : "Not yet", M + X.st, y, { align: "right" });
        y += 5.4; doc.setDrawColor(240, 238, 245); doc.line(M, y - 3.6, M + W, y - 3.6);
      });
      // group row
      font(8, "bold", INK); doc.text("Group average", M, y + 1); font(8, "bold", col(G.so)); doc.text(`${f0(G.so)}%`, M + X.so, y + 1, { align: "right" }); font(8, "bold", col(G.dn)); doc.text(`${f0(G.dn)}%`, M + X.dn, y + 1, { align: "right" });
      font(8, "bold", OK); doc.text(S(sgn(G.dn - G.so)), M + X.ch, y + 1, { align: "right" });
      DOM.forEach((_, k) => { font(7, "normal", col(G.dom[k][0])); doc.text(`${f0(G.dom[k][0])}`, dx(k) + 6.6, y + 1, { align: "right" }); font(7, "bold", col(G.dom[k][1])); doc.text(`${f0(G.dom[k][1])}`, dx(k) + 13.6, y + 1, { align: "right" }); });
      font(8, "normal", INK); doc.text(f1(G.consult), M + X.co, y + 1, { align: "right" }); font(8, "bold", OK); doc.text(`${G.metD}/${CLIN.length}`, M + X.st, y + 1, { align: "right" });
      footer();
      // page 2: domains and method
      doc.addPage(); page++; y = M + 4;
      font(12.5, "bold", INK); doc.text("By audit domain", M, y); y += 7;
      DOM.forEach(([l, , crit], k) => {
        const [s, d] = G.dom[k], bx = M + 62, bw = 110;
        font(9, "bold", INK); doc.text(S(l), M, y); font(7.5, "normal", MUTED); doc.splitTextToSize(S(crit), 60).slice(0, 2).forEach((l, j) => doc.text(l, M, y + 3.6 + j * 3.3));
        doc.setFillColor(200, 195, 214); doc.roundedRect(bx, y - 3.2, (bw * s) / 100, 2.8, 0.8, 0.8, "F"); doc.setFillColor(...BLUE); doc.roundedRect(bx, y + 0.2, (bw * d) / 100, 2.8, 0.8, 0.8, "F");
        doc.setDrawColor(...OK); doc.setLineDashPattern([0.8, 0.8], 0); doc.line(bx + bw * STANDARD / 100, y - 4, bx + bw * STANDARD / 100, y + 4); doc.setLineDashPattern([], 0);
        font(8.5, "normal", MUTED); doc.text(`SOE ${f0(s)}%`, bx + bw + 6, y - 0.8); font(8.5, "bold", INK); doc.text(`dentomic ${f0(d)}%`, bx + bw + 30, y - 0.8); font(8.5, "bold", OK); doc.text(S(sgn(d - s)), bx + bw + 64, y - 0.8);
        y += 13;
      });
      y += 2; font(12.5, "bold", INK); doc.text("Method", M, y); y += 6;
      font(8.5, "normal", MUTED);
      doc.splitTextToSize(S(`${RECORDS} consecutive examination records per clinician were scored against the criteria for each domain (GDC Standards for the Dental Team 4.1 and principle 3, CQC dental mythbuster 8, IR(ME)R 2017, NICE CG19). Audit 1 used notes written in the practice's own software (Software of Excellence); audit 2 repeated the audit three months after clinicians began writing their notes with dentomic. The audit is run openly, with clinicians' knowledge, as a self-improvement exercise: each clinician receives their own results. Rate my consultation is available only with dentomic. All clinicians and figures in this report are fictional test data.`), W).forEach((l) => { doc.text(l, M, y); y += 4; });
      footer();
      await downloads.save({ filename: `clinician-audit-soe-vs-dentomic${anon ? "-anonymised" : ""}.pdf`, data: doc.output("blob") });
      st("Audit report downloaded.");
    } catch (e) {
      const code = e && e.code; console.error("audit pdf", e && (e.stack || e));
      st(code === "declined" ? "Download cancelled." : code === "rate_limited" ? "A download is already waiting for your answer." : "Couldn't make the audit report. Try again.", code !== "declined");
    }
  }
})();
