// ================= Corporate management: group learning overview (test account) =================
// Anonymous, combined figures only. Every note is analysed and every consultation rated, and only the totals
// reach this view: no clinician names, no patient data, and no access to any clinician's account. A breakdown
// is hidden whenever fewer than 5 clinicians contribute to it, so no one can be singled out.
// The data is made up (30 clinicians, 5 practices, June to November 2026), generated from a fixed seed.
(function () {
  if (!window.DENTOMIC_CORPORATE) return; // corporate management switched off (js/features.js)
  const $c = (id) => document.getElementById(id);
  const escH = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MIN_GROUP = 5;

  // ---------- Made-up data ----------
  let seed = 7302026;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const MONTHS = ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"], MONTHS_LONG = ["June", "July", "August", "September", "October", "November"];
  const PRACTICES = [["Northcote", 7], ["Riverside", 7], ["Parkview", 6], ["Hillside", 6], ["Kingsgate", 4]];
  const AREAS = [["tone", "Tone"], ["rapport", "Rapport"], ["listening", "Listening"], ["questions", "Questions asked"], ["coverage", "Clinical coverage"]];
  const AREA_BASE = { tone: 82, rapport: 80, listening: 74, questions: 70, coverage: 77 };
  const AREA_GAIN = { tone: 0.3, rapport: 0.4, listening: 1.3, questions: 0.9, coverage: 0.6 };
  // label, CQC standard, starting % of notes missing it, monthly drift, group CPD month index (or -1), CPD effect, suggested CPD, GDC outcome
  const ITEMS = [
    ["Radiograph justification & report", "IR(ME)R", 24, -0.3, 2, 0.42, "Radiograph justification, grading and reporting", "C"],
    ["Risks discussed", "Reg 11", 21, -0.4, 4, 0.62, "Consent: discussing and recording material risks", "A"],
    ["Options incl. no treatment", "Reg 11", 17, -0.2, 4, 0.7, "Consent: options including no treatment (Montgomery)", "A"],
    ["Local anaesthetic agent & dose", "Reg 12", 9, -0.1, -1, 1, "Recording local anaesthetic agent, concentration and dose", "C"],
    ["Oral cancer screen", "Reg 17", 12, -0.2, -1, 1, "Mouth cancer screening and recording soft tissues", "C"],
    ["Recall interval & rationale", "Reg 17", 13, -0.5, -1, 1, "NICE CG19 recall intervals and recording the reason", "C"],
    ["Caries risk", "Reg 12", 10, -0.2, -1, 1, "Caries risk assessment and recording", "C"],
    ["Smoking & alcohol advice", "Reg 9", 18, 0.2, -1, 1, "Delivering Better Oral Health: tobacco and alcohol advice", "C"],
    ["BPE scores", "Reg 17", 6, -0.1, -1, 1, "BSP periodontal screening and charting", "C"],
    ["Post-op instructions", "Reg 12", 8, 0, -1, 1, "Post-operative instructions and safety-netting", "C"],
  ];
  const CPD_EVENTS = [[2, "Radiograph reporting CPD"], [4, "Consent CPD"]];
  const TYPES = [["New patient examination", -2], ["Recall examination", 3], ["Urgent appointment", -8], ["Filling", 2], ["Crown, bridge or veneer", -1], ["Root canal treatment", -6], ["Extraction", -3], ["Periodontal therapy", -4], ["Dentures", 0]];
  const TYPE_SHARE = [0.07, 0.31, 0.12, 0.2, 0.08, 0.06, 0.07, 0.05, 0.04];

  const clinicians = [];
  PRACTICES.forEach(([p, n]) => { for (let i = 0; i < n; i++) clinicians.push({ practice: p, consult: 77 + gauss() * 6, note: 81 + gauss() * 5.5, perMonth: Math.round(120 + gauss() * 30), weak: ITEMS.map(() => Math.max(0, gauss() * 4)), area: AREAS.map(() => gauss() * 4) }); });
  // per clinician per month: everything is reduced to totals straight away
  const cells = []; // {practice, m, notes, rated, noteSum, consultSum, bands[5], missed[items], areaSum[areas], typeNotes[], typeSum[]}
  clinicians.forEach((c) => MONTHS.forEach((_, m) => {
    const notes = Math.max(40, Math.round(c.perMonth + gauss() * 12)), rated = notes; // every consultation is rated
    const cMean = clamp(c.consult + m * 0.7 + gauss() * 1.5, 45, 97), nMean = clamp(c.note + m * 0.9 + (m >= 2 ? 1.2 : 0) + (m >= 4 ? 1.4 : 0) + gauss() * 1.3, 45, 98);
    const bands = [0, 0, 0, 0, 0];
    for (let k = 0; k < rated; k++) { const s = cMean + gauss() * 7.5; bands[s < 60 ? 0 : s < 70 ? 1 : s < 80 ? 2 : s < 90 ? 3 : 4]++; }
    const missed = ITEMS.map(([, , base, drift, cpdM, eff], i) => clamp((base + drift * m + c.weak[i] + gauss() * 1.4) * (cpdM >= 0 && m >= cpdM ? eff : 1) * (1 - (nMean - 81) * 0.02), 0, 70));
    const areaSum = AREAS.map(([k], i) => clamp(AREA_BASE[k] + (c.consult - 77) * 0.8 + c.area[i] + AREA_GAIN[k] * m + gauss() * 1.2, 40, 99) * rated);
    const typeNotes = TYPE_SHARE.map((s) => Math.max(1, Math.round(notes * s * (0.8 + rnd() * 0.4))));
    const typeSum = TYPES.map(([, off], i) => clamp(nMean + off + gauss() * 2, 40, 99) * typeNotes[i]);
    cells.push({ practice: c.practice, m, notes, rated, noteSum: nMean * notes, consultSum: cMean * rated, bands, missed: missed.map((r) => (r / 100) * notes), areaSum, typeNotes, typeSum });
  }));

  // ---------- Aggregation ----------
  let fPractice = "all", fMonths = 6;
  const sum = (a) => a.reduce((s, x) => s + x, 0);
  function agg(practice) {
    const pool = cells.filter((c) => practice === "all" || c.practice === practice);
    const nClin = practice === "all" ? clinicians.length : clinicians.filter((c) => c.practice === practice).length;
    const months = MONTHS.map((_, m) => {
      const cs = pool.filter((c) => c.m === m), notes = sum(cs.map((c) => c.notes)), rated = sum(cs.map((c) => c.rated));
      return {
        notes, rated, note: sum(cs.map((c) => c.noteSum)) / notes, consult: sum(cs.map((c) => c.consultSum)) / rated,
        bands: [0, 1, 2, 3, 4].map((b) => sum(cs.map((c) => c.bands[b])) / rated),
        missed: ITEMS.map((_, i) => (sum(cs.map((c) => c.missed[i])) / notes) * 100),
        areas: AREAS.map((_, i) => sum(cs.map((c) => c.areaSum[i])) / rated),
        types: TYPES.map((_, i) => sum(cs.map((c) => c.typeSum[i])) / sum(cs.map((c) => c.typeNotes[i]))),
      };
    });
    return { nClin, months };
  }

  // ---------- Tooltip ----------
  const tip = document.createElement("div"); tip.className = "cp-tip"; tip.hidden = true; tip.setAttribute("role", "status"); document.body.appendChild(tip);
  function showTip(html, x, y) { tip.innerHTML = html; tip.hidden = false; const r = tip.getBoundingClientRect(); tip.style.left = Math.min(x + 14, innerWidth - r.width - 8) + "px"; tip.style.top = Math.min(y + 14, innerHeight - r.height - 8) + "px"; }
  const hideTip = () => { tip.hidden = true; };
  function bindTips(root) {
    root.querySelectorAll("[data-tip]").forEach((el) => {
      el.addEventListener("pointermove", (e) => showTip(el.dataset.tip, e.clientX, e.clientY));
      el.addEventListener("pointerleave", hideTip);
      el.addEventListener("focus", () => { const r = el.getBoundingClientRect(); showTip(el.dataset.tip, r.left + r.width / 2, r.top); });
      el.addEventListener("blur", hideTip);
    });
  }

  // ---------- Charts ----------
  const C1 = "#2a78d6", C2 = "#eb6834";
  const SEQ = ["#cde2fb", "#b7d3f6", "#9ec5f4", "#86b6ef", "#6da7ec", "#5598e7", "#3987e5", "#2a78d6", "#256abf", "#1c5cab", "#184f95", "#104281", "#0d366b"];
  const BANDS = [["Under 60", "#86b6ef"], ["60–69", "#5598e7"], ["70–79", "#2a78d6"], ["80–89", "#1c5cab"], ["90 and over", "#0d366b"]];
  const seqColor = (v, lo, hi) => SEQ[clamp(Math.round(((v - lo) / (hi - lo)) * (SEQ.length - 1)), 0, SEQ.length - 1)];
  const inkOn = (hex) => (SEQ.indexOf(hex) >= 6 ? "#fff" : "#2b2a3f");
  const f1 = (x) => x.toFixed(1), f0 = (x) => x.toFixed(0);

  function trendChart(ms, m0) {
    const W = 640, H = 290, L = 40, R = 150, T = 34, B = 34, n = ms.length;
    const s = [["Note analysis", C2, ms.map((x) => x.note)], ["Consultation", C1, ms.map((x) => x.consult)]];
    const all = s.flatMap((x) => x[2]), lo = Math.floor((Math.min(...all) - 2) / 5) * 5, hi = Math.ceil((Math.max(...all) + 2) / 5) * 5;
    const X = (i) => L + (n === 1 ? 0 : (i / (n - 1)) * (W - L - R)), Y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    const ticks = []; for (let v = lo; v <= hi; v += 5) ticks.push(v);
    // end labels, nudged apart if they collide
    const ends = s.map(([nm, col, v]) => ({ nm, col, y: Y(v[n - 1]), v: v[n - 1] })).sort((a, b) => a.y - b.y);
    if (ends[1].y - ends[0].y < 16) { const mid = (ends[0].y + ends[1].y) / 2; ends[0].y = mid - 8; ends[1].y = mid + 8; }
    const ev = CPD_EVENTS.filter(([mi]) => mi >= m0).map(([mi, l]) => { const x = X(mi - m0); return `<line x1="${x}" x2="${x}" y1="${T - 6}" y2="${H - B}" class="cp-ev"/><text x="${x + 5}" y="${T - 10}" class="cp-evl">${escH(l)}</text>`; }).join("");
    const cols = ms.map((x, i) => { const w = n > 1 ? (W - L - R) / (n - 1) : W - L - R; return `<rect x="${X(i) - w / 2}" y="${T}" width="${w}" height="${H - T - B}" fill="transparent" class="cp-col" data-tip="<b>${MONTHS_LONG[i + m0]} 2026</b><br><span class='sw' style='background:${C2}'></span>Note analysis ${f1(x.note)}<br><span class='sw' style='background:${C1}'></span>Consultation ${f1(x.consult)}<br>${x.notes.toLocaleString("en-GB")} notes"/>`; }).join("");
    return `<svg viewBox="0 0 ${W} ${H}" class="cp-svg" role="img" aria-label="Line chart of the group's average note analysis and consultation scores by month">
      ${ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="cp-grid"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end" class="cp-ax">${v}</text>`).join("")}
      ${ms.map((_, i) => `<text x="${X(i)}" y="${H - B + 20}" text-anchor="middle" class="cp-ax">${MONTHS[i + m0]}</text>`).join("")}
      ${ev}<line class="cp-cross" x1="0" x2="0" y1="${T}" y2="${H - B}" visibility="hidden"/>
      ${s.map(([, col, v]) => `<path d="${v.map((y, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(y).toFixed(1)}`).join("")}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>${v.map((y, i) => `<circle cx="${X(i)}" cy="${Y(y)}" r="${i === n - 1 ? 4.5 : 3}" fill="${col}" stroke="#fff" stroke-width="2"/>`).join("")}`).join("")}
      ${ends.map((e) => `<text x="${X(n - 1) + 12}" y="${e.y + 4}" class="cp-lbl">${e.nm} ${f1(e.v)}</text>`).join("")}
      ${cols}</svg>`;
  }
  function missedRows(first, last) {
    const rows = ITEMS.map((it, i) => ({ it, now: last.missed[i], then: first.missed[i] })).sort((a, b) => b.now - a.now);
    const max = Math.max(...rows.map((r) => Math.max(r.now, r.then)), 1);
    return { top: rows.slice(0, 3), html: `<div class="cp-mrows">${rows.map((r, idx) => { const d = r.now - r.then; return `
      <div class="cp-mrow" tabindex="0" data-tip="<b>${escH(r.it[0])}</b><br>Missing from ${f1(r.now)}% of notes where it applied<br>${f1(r.then)}% at the start of the period">
        <span class="cp-ml">${escH(r.it[0])} <span class="src cqc">${escH(r.it[1])}</span>${idx < 3 ? ` <span class="cp-prio">CPD priority</span>` : ""}</span>
        <span class="cp-mt"><i style="width:${(r.now / max) * 100}%"></i><em style="left:${(r.then / max) * 100}%"></em></span>
        <span class="cp-mv">${f0(r.now)}%</span>
        <span class="cp-md ${d <= -1 ? "good" : d >= 1 ? "bad" : ""}">${d <= -1 ? "▼" : d >= 1 ? "▲" : "■"} ${Math.abs(d).toFixed(0)}</span></div>`; }).join("")}</div>` };
  }
  function dumbbell(first, last, m0, m1) {
    const W = 520, rowH = 38, T = 28, L = 136, R = 44, H = T + AREAS.length * rowH + 30;
    const vals = AREAS.flatMap((_, i) => [first.areas[i], last.areas[i]]), lo = Math.floor((Math.min(...vals) - 3) / 5) * 5, hi = Math.min(100, Math.ceil((Math.max(...vals) + 3) / 5) * 5);
    const X = (v) => L + ((v - lo) / (hi - lo)) * (W - L - R), ticks = []; for (let v = lo; v <= hi; v += 5) ticks.push(v);
    return `<svg viewBox="0 0 ${W} ${H}" class="cp-svg" role="img" aria-label="Rate my consultation scores by area, ${MONTHS_LONG[m0]} against ${MONTHS_LONG[m1]}">
      <g class="cp-leg"><circle cx="${L}" cy="10" r="5" fill="#fff" stroke="#9a97ad" stroke-width="2"/><text x="${L + 10}" y="14" class="cp-ax">${MONTHS_LONG[m0]}</text>
      <circle cx="${L + 90}" cy="10" r="5.5" fill="${C1}"/><text x="${L + 100}" y="14" class="cp-ax">${MONTHS_LONG[m1]}</text></g>
      ${ticks.map((v) => `<line x1="${X(v)}" x2="${X(v)}" y1="${T}" y2="${H - 26}" class="cp-grid"/><text x="${X(v)}" y="${H - 8}" text-anchor="middle" class="cp-ax">${v}</text>`).join("")}
      ${AREAS.map(([, l], i) => { const y = T + i * rowH + rowH / 2, a = first.areas[i], b = last.areas[i]; return `<g tabindex="0" data-tip="<b>${l}</b><br>${MONTHS_LONG[m0]} ${f1(a)} → ${MONTHS_LONG[m1]} ${f1(b)} (${b - a >= 0 ? "+" : ""}${f1(b - a)})">
        <rect x="0" y="${y - rowH / 2}" width="${W}" height="${rowH}" fill="transparent"/>
        <text x="${L - 14}" y="${y + 4}" text-anchor="end" class="cp-lbl">${l}</text>
        <line x1="${X(a)}" x2="${X(b)}" y1="${y}" y2="${y}" stroke="#b7d3f6" stroke-width="4" stroke-linecap="round"/>
        <circle cx="${X(a)}" cy="${y}" r="5" fill="#fff" stroke="#9a97ad" stroke-width="2"/><circle cx="${X(b)}" cy="${y}" r="6" fill="${C1}" stroke="#fff" stroke-width="2"/>
        <text x="${X(b) + 11}" y="${y + 4}" class="cp-val">${f0(b)}</text></g>`; }).join("")}
    </svg>`;
  }
  function bandsChart(ms, m0) {
    const W = 520, H = 250, L = 44, R = 10, T = 12, B = 30, n = ms.length, gap = 14, bw = (W - L - R - gap * (n - 1)) / n;
    const Y = (p) => T + (1 - p) * (H - T - B);
    return `<svg viewBox="0 0 ${W} ${H}" class="cp-svg" role="img" aria-label="Share of consultations in each score band by month">
      ${[0, 0.25, 0.5, 0.75, 1].map((p) => `<line x1="${L}" x2="${W - R}" y1="${Y(p)}" y2="${Y(p)}" class="cp-grid"/><text x="${L - 6}" y="${Y(p) + 4}" text-anchor="end" class="cp-ax">${p * 100}%</text>`).join("")}
      ${ms.map((mo, i) => { let acc = 0; const x = L + i * (bw + gap); return mo.bands.map((p, b) => { const y1 = Y(acc + p), y0 = Y(acc); acc += p; const h = Math.max(0, y0 - y1 - 2); return `<rect x="${x}" y="${y1 + 1}" width="${bw}" height="${h}" rx="${b === 4 ? 4 : 0}" fill="${BANDS[b][1]}" tabindex="0" data-tip="<b>${MONTHS_LONG[i + m0]}</b><br>Score ${BANDS[b][0]}: ${f0(p * 100)}% of consultations"/>`; }).join("") + `<text x="${x + bw / 2}" y="${H - B + 18}" text-anchor="middle" class="cp-ax">${MONTHS[i + m0]}</text>`; }).join("")}
    </svg>
    <div class="cp-legend">${BANDS.map(([l, c]) => `<span><i style="background:${c}"></i>${l}</span>`).join("")}</div>`;
  }
  function typeHeat(ms, m0) {
    return `<table class="cp-heat"><thead><tr><th></th>${ms.map((_, i) => `<th scope="col">${MONTHS[i + m0]}</th>`).join("")}<th scope="col">Change</th></tr></thead><tbody>
      ${TYPES.map(([t], ti) => { const a = ms[0].types[ti], b = ms[ms.length - 1].types[ti]; return `<tr><th scope="row">${escH(t)}</th>${ms.map((mo, i) => { const v = mo.types[ti], bg = seqColor(v, 70, 96); return `<td tabindex="0" style="background:${bg};color:${inkOn(bg)}" data-tip="<b>${escH(t)}</b><br>${MONTHS_LONG[i + m0]}: note analysis ${f1(v)}">${f0(v)}</td>`; }).join("")}<td class="cp-chg ${b - a >= 1 ? "good" : b - a <= -1 ? "bad" : ""}">${b - a >= 0 ? "+" : ""}${f1(b - a)}</td></tr>`; }).join("")}
      </tbody></table><div class="cp-ramp"><span>70</span><i style="background:linear-gradient(90deg,${SEQ.join(",")})"></i><span>96</span><span class="hint" style="margin-left:6px">Note analysis score</span></div>`;
  }

  // ---------- Render ----------
  const delta = (d, unit, goodUp) => { const good = goodUp ? d >= 0.5 : d <= -0.5, bad = goodUp ? d <= -0.5 : d >= 0.5; return `<span class="cp-delta ${good ? "up" : bad ? "down" : "flat"}">${d >= 0.5 ? "▲" : d <= -0.5 ? "▼" : "■"} ${Math.abs(d).toFixed(1)}${unit} since ${MONTHS_LONG[6 - fMonths]}</span>`; };
  function render() {
    const view = $c("corpView"), A = agg(fPractice);
    $c("cpSub").textContent = `Riverside Dental Group · ${fPractice === "all" ? "5 practices" : fPractice} · ${A.nClin} clinicians · ${MONTHS_LONG[6 - fMonths]} to November 2026 · made-up test data`;
    const blocked = A.nClin < MIN_GROUP;
    $c("cpBody").hidden = blocked; $c("cpBlocked").hidden = !blocked;
    if (blocked) { $c("cpBlocked").innerHTML = `<b>Hidden to protect anonymity.</b> ${escH(fPractice)} has ${A.nClin} clinicians, and results are only shown when at least ${MIN_GROUP} contribute, so no one can be identified. Choose All practices to include them in the group figures.`; return; }
    const m0 = 6 - fMonths, ms = A.months.slice(m0), first = ms[0], last = ms[ms.length - 1];
    const notes = sum(ms.map((x) => x.notes)), req = 100 - avg(ITEMS.map((_, i) => last.missed[i]));
    const reqThen = 100 - avg(ITEMS.map((_, i) => first.missed[i]));
    const mr = missedRows(first, last);
    $c("cpKpis").innerHTML = `
      <div class="cp-kpi"><div class="k">Notes analysed</div><div class="v">${notes.toLocaleString("en-GB")}</div><span class="cp-delta flat">Every note, every consultation rated</span></div>
      <div class="cp-kpi"><div class="k">Note analysis score</div><div class="v">${f1(last.note)}</div>${delta(last.note - first.note, " pts", true)}</div>
      <div class="cp-kpi"><div class="k">Consultation score</div><div class="v">${f1(last.consult)}</div>${delta(last.consult - first.consult, " pts", true)}</div>
      <div class="cp-kpi"><div class="k">Required record items present</div><div class="v">${f0(req)}%</div>${delta(req - reqThen, " pts", true)}</div>
      <div class="cp-kpi accent"><div class="k">Top learning priority</div><div class="v sm">${escH(mr.top[0].it[0])}</div><span class="cp-delta flat">Missing from ${f0(mr.top[0].now)}% of notes</span></div>`;
    $c("cpTrend").innerHTML = trendChart(ms, m0);
    $c("cpMissed").innerHTML = mr.html;
    $c("cpAreas").innerHTML = dumbbell(first, last, m0, 5);
    $c("cpBands").innerHTML = bandsChart(ms, m0);
    $c("cpTypes").innerHTML = typeHeat(ms, m0);
    // learning plan: top 3 gaps, with where they're most often missed
    const weakType = (i) => { const t = TYPES.map(([n], ti) => [n, last.types[ti]]).sort((a, b) => a[1] - b[1]); return t[i % 2][0]; };
    $c("cpPlan").innerHTML = mr.top.map((r, k) => `<div class="cp-plan">
      <div class="cp-pn">${k + 1}</div>
      <div><h4>${escH(r.it[6])}</h4>
      <p>${escH(r.it[0])} is missing from ${f0(r.now)}% of notes where it applies${r.then - r.now >= 1 ? `, down from ${f0(r.then)}%` : ""}. Most often in ${escH(weakType(k).toLowerCase())} notes.</p>
      <div class="cp-tags"><span class="src cqc">${escH(r.it[1])}</span><span class="cp-tag">GDC development outcome ${r.it[7]}</span><span class="cp-tag">Suggested: 1 hour verifiable CPD, whole team</span></div></div></div>`).join("");
    const areaGain = AREAS.map(([, l], i) => [l, last.areas[i] - first.areas[i], last.areas[i]]).sort((a, b) => b[1] - a[1]);
    const cpdWins = CPD_EVENTS.filter(([mi]) => mi > m0).map(([mi, l]) => { const idx = ITEMS.findIndex((it) => it[4] === mi); const before = A.months[mi - 1].missed[idx], after = last.missed[idx]; return `<li><b>${escH(l)}</b> (${MONTHS_LONG[mi]}): ${escH(ITEMS[idx][0].toLowerCase())} missing fell from ${f0(before)}% to ${f0(after)}% of notes.</li>`; }).join("");
    $c("cpWins").innerHTML = `<ul class="cp-points">${cpdWins}<li><b>${escH(areaGain[0][0])}</b> has improved most in consultations, up ${f1(areaGain[0][1])} points to ${f0(areaGain[0][2])}.</li><li>${f0(last.bands[3] * 100 + last.bands[4] * 100)}% of consultations now score 80 or more, from ${f0(first.bands[3] * 100 + first.bands[4] * 100)}% in ${MONTHS_LONG[m0]}.</li></ul>`;
    bindTips(view);
  }
  const avg = (a) => (a.length ? sum(a) / a.length : 0);

  // ---------- Events ----------
  const view = $c("corpView");
  view.addEventListener("pointermove", (e) => {
    const svg = $c("cpTrend").querySelector("svg"); if (!svg) return;
    const col = e.target.closest(".cp-col"), cross = svg.querySelector(".cp-cross");
    if (col) { const x = +col.getAttribute("x") + +col.getAttribute("width") / 2; cross.setAttribute("x1", x); cross.setAttribute("x2", x); cross.setAttribute("visibility", "visible"); } else cross.setAttribute("visibility", "hidden");
  });
  $c("cpPractice").addEventListener("change", (e) => { fPractice = e.target.value; render(); });
  $c("cpPeriod").addEventListener("click", (e) => { const b = e.target.closest("[data-m]"); if (!b) return; fMonths = +b.dataset.m; $c("cpPeriod").querySelectorAll("[data-m]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); render(); });

  // ---------- Switching views ----------
  function setView(v) {
    const corp = v === "corp";
    document.body.classList.toggle("corp-on", corp);
    view.hidden = !corp;
    document.querySelectorAll("#userSwitch [data-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === v)));
    if (corp) { render(); window.scrollTo(0, 0); } else hideTip();
    if (window.hideHome && corp) hideHome(); // switching to the corporate view opens the dashboard
    if (window.homeSync) homeSync();
    if (window.renderProfileChip) renderProfileChip(); // Dr Ian Gordon (corporate) or the clinician's own name
    if (corp && window.corpTab) corpTab("audit"); // the clinician audit comes first
    if (window.closeTemplates) closeTemplates(); // each view has its own Templates window
    try { sessionStorage.setItem("dn_view", v); } catch (e) {}
  }
  $c("userSwitch").addEventListener("click", (e) => { const b = e.target.closest("[data-view]"); if (b) setView(b.dataset.view); });
  try { if (sessionStorage.getItem("dn_view") === "corp") setView("corp"); } catch (e) {}
  window.corporateView = setView;
})();
