// ================= Corporate management: Riverside exam template, first three months (test account) =================
// What a dental group sees after rolling out one gold-standard examination template: anonymous, combined figures
// only, from every examination note analysed and every consultation rated. No clinician names, no patient data, and
// any breakdown with fewer than 5 clinicians is hidden. The data is made up (30 dentists, 5 practices; baseline
// June to August on their own layouts, then the template from 1 September), generated from a fixed seed so the
// report never changes. The same figures go into the downloadable PDF report.
(function () {
  if (!window.DENTOMIC_CORPORATE) return; // corporate management switched off (js/features.js)
  const $r = (id) => document.getElementById(id);
  const escR = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const view = $r("corpView"); if (!view || !window.GROUP_TEMPLATES) return;
  const TPL = GROUP_TEMPLATES.find((t) => t.id === "g_rs_exam1");
  const GROUP_NAME = "Riverside Dental Group", MIN_GROUP = 5;

  // ---------- Made-up data ----------
  let seed = 18112026;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const sum = (a) => a.reduce((s, x) => s + x, 0), mean = (a) => (a.length ? sum(a) / a.length : 0);
  const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };
  const pct = (a, p) => { const s = a.slice().sort((x, y) => x - y), i = (s.length - 1) * p, lo = Math.floor(i); return s[lo] + (s[Math.ceil(i)] - s[lo]) * (i - lo); };

  const WEEKS = ["31 Aug", "7 Sep", "14 Sep", "21 Sep", "28 Sep", "5 Oct", "12 Oct", "19 Oct", "26 Oct", "2 Nov", "9 Nov"];
  const MONTH_OF = [0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2], MONTHS = ["September", "October", "November"];
  const PRACTICES = [["Northcote", 7], ["Riverside", 7], ["Parkview", 6], ["Hillside", 6], ["Kingsgate", 4]];
  const AREAS = [["tone", "Tone"], ["rapport", "Rapport"], ["listening", "Listening"], ["questions", "Questions asked"], ["coverage", "Clinical coverage"]];
  const AREA_BASE = { tone: 82, rapport: 80, listening: 74, questions: 70 }, AREA_GAIN = { tone: 1.6, rapport: 2.4, listening: 4.6, questions: 5.4 };

  // Each heading of the template: % of notes where it applies, % recorded before the template (own layouts),
  // % with the template in its first week, and % once it has bedded in. Required = tier R in the template.
  const P = {
    "Clinician and team": [1, 34, 86, 97], "Reason for attendance": [1, 90, 98, 99.5], "Complaints and pain history": [1, 77, 88, 96],
    "Medical history": [1, 96, 99, 99.6], "Social history": [1, 61, 79, 88], "Dental history": [1, 57, 85, 95], "Dental anxiety": [1, 17, 89, 98.5],
    "Digital records": [0.56, 41, 91, 97.5], "Extra-oral examination": [1, 80, 95, 98.5], "Soft tissues and oral cancer screen": [1, 78, 94, 98],
    "Periodontal screening (BPE)": [1, 92, 98, 99.5], "Hard tissues and caries screening": [1, 69, 75, 86.5], "Occlusion": [1, 29, 54, 66],
    "Radiographs": [0.62, 67, 89, 96.5], "Risk assessment": [1, 51, 88, 96], "Diagnosis": [1, 85, 93, 97.5], "Options, risks and benefits": [0.58, 62, 84, 93],
    "Consent": [0.58, 81, 93, 98], "Preventive advice": [1, 56, 80, 89.5], "Treatment provided today": [0.36, 92, 96, 98.5], "Local anaesthetic": [0.12, 84, 93, 97.5],
    "Materials and products": [0.31, 59, 72, 81], "Prescriptions": [0.04, 72, 86, 94], "Post-operative instructions": [0.3, 66, 85, 93],
    "Treatment plan": [1, 60, 73, 84], "Recall": [1, 82, 97, 99.4],
  };
  const SECTS = TPL.sections.map((s) => ({ h: s.heading, tier: s.tier, cqc: s.cqc, src: s.src, p: P[s.heading] || [1, 70, 85, 92] }));
  const REQ = SECTS.filter((s) => s.tier === "R");

  const clinicians = [];
  PRACTICES.forEach(([p, n], pi) => { for (let i = 0; i < n; i++) clinicians.push({
    practice: p, skill: gauss(), rec: gauss(), cov: gauss(), comm: gauss(), rate: 21 + gauss() * 3.5, adopt: Math.min(5, Math.floor(rnd() * rnd() * 7)), late: rnd() < 0.6,
    pOff: [2.6, 1.0, -1.2, -3.4, 0.4][pi], weak: SECTS.map(() => gauss() * 5), area: AREAS.map(() => gauss() * 2),
  }); });
  const prog = (c, w) => clamp((w - c.adopt + 1) / 8, 0, 1);          // how far the template has bedded in for this clinician
  const share = (c, w) => (w < c.adopt ? 0.12 : w === c.adopt ? 0.62 : clamp(0.95 + (w - c.adopt) * 0.006, 0, 0.995)); // share of exam notes on the template

  // One row per clinician per period (13 baseline weeks, then each week): reduced to totals straight away.
  function cell(c, w) {
    const base = w < 0, s = base ? 0 : share(c, w), g = base ? 0 : prog(c, w);
    const exams = Math.max(8, Math.round((base ? 13 : 1) * (c.rate + gauss() * 2.5)));
    const sect = SECTS.map((x, i) => {
      const [, pre, t0, t1] = x.p;
      const own = clamp(pre + 4 + c.rec * 8.5 + c.weak[i] + c.pOff * 1.3 + gauss() * 1.5, 2, 100); // own layouts vary widely between clinicians
      const tpl = clamp(t0 + (t1 - t0) * g + c.skill * 1.6 + c.weak[i] * 0.25 + gauss() * 0.8, 2, 100);
      return s * tpl + (1 - s) * own;
    });
    const req = mean(REQ.map((x) => sect[SECTS.indexOf(x)]));
    const wk = base ? 0 : (w + 1) / WEEKS.length;
    const areas = AREAS.map(([k], i) => k === "coverage"
      ? s * clamp(80.5 + 8.8 * g + c.skill * 1.5 + c.cov * 0.9 + gauss() * 0.8, 50, 99) + (1 - s) * clamp(76.5 + c.rec * 4 + c.cov * 4.5 + c.pOff * 1.5 + gauss(), 40, 99)
      : clamp(AREA_BASE[k] + c.comm * (k === "questions" ? 4.5 : k === "listening" ? 4 : 3) + c.area[i] + AREA_GAIN[k] * wk + gauss() * 0.9, 40, 99));
    const consult = mean(areas);
    return {
      c, w, exams, onTpl: exams * s, sect, req, consult, areas,
      note: clamp(33 + 0.62 * req + gauss() * 0.6, 40, 99),
      admin: s * clamp(3.5 - 0.8 * g + gauss() * 0.3, 1.6, 6) + (1 - s) * clamp(8.6 + c.skill * -0.6 + gauss() * 0.8, 4, 14),
      // time of day: the late-afternoon dip is in communication; with the template, coverage holds up late in the day
      tod: [2.4, 0.5, (c.late ? -5.6 : -3.4) + (base ? 0 : 1.6 * g)],
    };
  }
  const BASE = clinicians.map((c) => cell(c, -1));
  const WK = WEEKS.map((_, w) => clinicians.map((c) => cell(c, w)));

  // ---------- Aggregation (weighted by notes) ----------
  function roll(cells) {
    const n = sum(cells.map((x) => x.exams)), wavg = (f) => sum(cells.map((x) => f(x) * x.exams)) / n;
    return {
      notes: n, onTpl: sum(cells.map((x) => x.onTpl)) / n * 100, req: wavg((x) => x.req), note: wavg((x) => x.note), consult: wavg((x) => x.consult),
      admin: wavg((x) => x.admin), sect: SECTS.map((_, i) => wavg((x) => x.sect[i])), areas: AREAS.map((_, i) => wavg((x) => x.areas[i])),
      tod: [0, 1, 2].map((i) => wavg((x) => x.consult + x.tod[i])),
      using: new Set(cells.filter((x) => x.onTpl / x.exams > 0.5).map((x) => x.c)).size,
    };
  }
  const base = roll(BASE), weeks = WK.map(roll);
  const months = MONTHS.map((_, m) => roll(WK.filter((_, w) => MONTH_OF[w] === m).flat()));
  const last = months[2], period = roll(WK.flat());
  // per clinician: before against November, for spread and bands (anonymous: counts only)
  const perClin = clinicians.map((c) => {
    const nov = roll(WK.filter((_, w) => MONTH_OF[w] === 2).flat().filter((x) => x.c === c)), was = roll(BASE.filter((x) => x.c === c));
    return { c, before: was, now: nov };
  });
  const spread = (k, when) => { const v = perClin.map((x) => x[when][k]); return { iqr: pct(v, 0.75) - pct(v, 0.25), sd: sd(v), lo: pct(v, 0.1), hi: pct(v, 0.9), med: pct(v, 0.5) }; };
  const spreadArea = (i, when) => { const v = perClin.map((x) => x[when].areas[i]); return { iqr: pct(v, 0.75) - pct(v, 0.25) }; };
  const SPREAD = { consultB: spreadArea(4, "before"), consultN: spreadArea(4, "now"), reqB: spread("req", "before"), reqN: spread("req", "now") };
  const BANDS = [["Under 85%", (v) => v < 85], ["85–94%", (v) => v >= 85 && v < 95], ["95% and over", (v) => v >= 95]];
  const bandCount = (when) => BANDS.map(([, f]) => perClin.filter((x) => f(x[when].req)).length);
  const corr = (() => { const a = perClin.map((x) => x.now.areas[4]), b = perClin.map((x) => x.now.req), ma = mean(a), mb = mean(b); return sum(a.map((x, i) => (x - ma) * (b[i] - mb))) / Math.sqrt(sum(a.map((x) => (x - ma) ** 2)) * sum(b.map((x) => (x - mb) ** 2))); })();
  const practices = PRACTICES.map(([p, n]) => {
    const was = roll(BASE.filter((x) => x.c.practice === p)), now = roll(WK.filter((_, w) => MONTH_OF[w] === 2).flat().filter((x) => x.c.practice === p));
    return { p, n, hidden: n < MIN_GROUP, was, now };
  });
  const shown = practices.filter((x) => !x.hidden), gapOf = (k, when) => Math.max(...shown.map((x) => x[when][k])) - Math.min(...shown.map((x) => x[when][k]));
  const GAP = { reqB: gapOf("req", "was"), reqN: gapOf("req", "now"), conB: gapOf("consult", "was"), conN: gapOf("consult", "now") };
  const examsPerWeek = mean(weeks.map((w) => w.notes));
  const hoursSaved = ((base.admin - last.admin) * examsPerWeek) / 60;
  // learning priorities: lowest required sections in November (where it applies), then the most improved
  const reqNow = REQ.map((x) => ({ x, now: last.sect[SECTS.indexOf(x)], was: base.sect[SECTS.indexOf(x)] }));
  const lowest = reqNow.slice().sort((a, b) => a.now - b.now).slice(0, 3);
  const gains = SECTS.map((x, i) => ({ x, gain: last.sect[i] - base.sect[i], now: last.sect[i], was: base.sect[i] })).sort((a, b) => b.gain - a.gain);
  const CPD = {
    "Treatment plan": ["Costed treatment plans: separating NHS and private items and recording the cost of each", "CQC mythbuster 8 expects written plans with individual treatments and costs, NHS and private kept separate."],
    "Hard tissues and caries screening": ["Caries detection and recording the screening method", "CQC lists screening methods for dental decay among the diagnostic aids it expects to see."],
    "Preventive advice": ["Delivering Better Oral Health: tailoring and recording preventive advice", "CQC expects preventive advice in line with Delivering Better Oral Health."],
    "Complaints and pain history": ["Taking and recording a structured pain history", "CQC recommends a documented pain history for any presenting complaint."],
    "Options, risks and benefits": ["Consent: options including no treatment, with risks and benefits", "GDC principle 3 and CQC Regulation 11."],
  };
  const D = { base, weeks, months, last, period, SPREAD, bandCount, corr, practices, GAP, examsPerWeek, hoursSaved, lowest, gains, reqNow };

  // ---------- Formatting ----------
  const f0 = (x) => Math.round(x).toLocaleString("en-GB"), f1 = (x) => x.toFixed(1), sign = (x, d = 1) => (x >= 0 ? "+" : "−") + Math.abs(x).toFixed(d);
  const delta = (d, unit, goodUp, dp = 1) => { const good = goodUp ? d >= 0.5 : d <= -0.5, bad = goodUp ? d <= -0.5 : d >= 0.5; return `<span class="cp-delta ${good ? "up" : bad ? "down" : "flat"}">${d >= 0 ? "▲" : "▼"} ${Math.abs(d).toFixed(dp)}${unit} vs before</span>`; };
  const C_REQ = "#1c5cab", C_NOTE = "#eb6834", C_CON = "#2a9d8f", C_BASE = "#b9b4c8";
  const heat = (v) => (v >= 95 ? ["#1d6b3a", "#e3f3ea"] : v >= 90 ? ["#2f6b3f", "#eef7f0"] : v >= 85 ? ["#7a5a00", "#fff6dc"] : v >= 75 ? ["#8f5300", "#ffefd9"] : ["#a3322f", "#fde8e6"]);

  // ---------- Narrative: what it means for the group ----------
  function findings() {
    const g = gains.filter((x) => x.x.tier === "R").slice(0, 3);
    return [
      `<b>Adopted across the group.</b> ${f0(last.onTpl)}% of examination notes in November used the template, and all ${clinicians.length} dentists were using it by ${WEEKS[Math.max(...clinicians.map((c) => c.adopt)) + 1] || WEEKS[WEEKS.length - 1]}.`,
      `<b>More complete records.</b> Required sections present rose from ${f0(base.req)}% to ${f0(last.req)}%, and the note analysis score from ${f1(base.note)} to ${f1(last.note)}. Biggest gains: ${g.map((x) => `${x.x.h.toLowerCase()} (${f0(x.was)}% → ${f0(x.now)}%)`).join(", ")}.`,
      `<b>Fewer outliers, fairer comparisons.</b> The spread between clinicians' record completeness narrowed from ${f1(SPREAD.reqB.iqr)} to ${f1(SPREAD.reqN.iqr)} points, and the gap between practices from ${f1(GAP.reqB)} to ${f1(GAP.reqN)} points. Everyone is now measured against the same headings, so differences reflect care and communication rather than note layout.`,
      `<b>Consultation ratings more reliable.</b> Rate my consultation rose from ${f1(base.consult)} to ${f1(last.consult)}, led by clinical coverage (${f1(base.areas[4])} → ${f1(last.areas[4])}) because every consultation is scored against the same checklist. Coverage and note completeness now move together (r = ${corr.toFixed(2)}).`,
      `<b>Time back for patients.</b> Admin time per examination note fell from ${f1(base.admin)} to ${f1(last.admin)} minutes: about ${f0(hoursSaved)} clinical hours a week across the group.`,
      `<b>Where to focus next.</b> ${lowest.map((x) => `${x.x.h} (${f0(x.now)}%)`).join(", ")} are the least often complete required sections, and consultation scores still dip by ${f1(last.tod[0] - last.tod[2])} points in late-afternoon sessions.`,
    ];
  }
  function actions() {
    return [
      ...lowest.slice(0, 2).map((x) => { const c = CPD[x.x.h] || [`Recording ${x.x.h.toLowerCase()}`, "Required by the group template."]; return [`Whole-team CPD: ${c[0]}`, `${x.x.h} is complete in ${f0(x.now)}% of notes (from ${f0(x.was)}%). ${c[1]} Target: 95% by February.`]; }),
      ["Protect the end of the clinic day", `Consultations in late-afternoon sessions score ${f1(last.tod[0] - last.tod[2])} points lower than mornings, mostly in listening and questions. Consider keeping new patient examinations out of the last slot, or a short admin buffer before it.`],
      ["Communication skills session", `Questions asked (${f1(last.areas[3])}) and listening (${f1(last.areas[2])}) remain the lowest-scoring areas. A whole-team session on open questions and checking understanding, then re-measure in three months.`],
      ["Roll out the treatment templates", `With examination notes standardised, extend the same approach to crown preparation and the cosmetic consultation, so treatment visits are analysed on the same basis.`],
      ["Review the template quarterly", `Occlusion (${f0(last.sect[SECTS.findIndex((s) => s.h === "Occlusion")])}%) is good practice rather than required; keep it optional, and review headings each quarter with clinicians' feedback so the template stays practical.`],
    ];
  }

  // ---------- Charts (SVG) ----------
  function trendSvg() {
    const W = 660, H = 290, L = 40, R = 150, T = 26, B = 36, n = WEEKS.length;
    const ser = [["Required sections %", C_REQ, weeks.map((w) => w.req), base.req], ["Note analysis", C_NOTE, weeks.map((w) => w.note), base.note], ["Consultation", C_CON, weeks.map((w) => w.consult), base.consult]];
    const lo = 70, hi = 100, X = (i) => L + (i / (n - 1)) * (W - L - R), Y = (v) => T + (1 - (clamp(v, lo, hi) - lo) / (hi - lo)) * (H - T - B);
    const ticks = [70, 75, 80, 85, 90, 95, 100];
    const ends = ser.map(([nm, col, v]) => ({ nm, col, y: Y(v[n - 1]), v: v[n - 1] })).sort((a, b) => a.y - b.y);
    for (let k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 15) ends[k].y = ends[k - 1].y + 15;
    const cols = weeks.map((w, i) => { const cw = (W - L - R) / (n - 1); return `<rect x="${X(i) - cw / 2}" y="${T}" width="${cw}" height="${H - T - B}" fill="transparent" data-tip="<b>Week of ${WEEKS[i]}</b><br><span class='sw' style='background:${C_REQ}'></span>Required sections ${f1(w.req)}%<br><span class='sw' style='background:${C_NOTE}'></span>Note analysis ${f1(w.note)}<br><span class='sw' style='background:${C_CON}'></span>Consultation ${f1(w.consult)}<br>${f0(w.onTpl)}% of exam notes on the template"/>`; }).join("");
    return `<svg viewBox="0 0 ${W} ${H}" class="cp-svg" role="img" aria-label="Weekly required sections, note analysis and consultation scores since the template was introduced">
      ${ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="cp-grid"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end" class="cp-ax">${v}</text>`).join("")}
      ${WEEKS.map((l, i) => (i % 2 === 0 || i === n - 1 ? `<text x="${X(i)}" y="${H - B + 18}" text-anchor="middle" class="cp-ax">${l}</text>` : "")).join("")}
      ${ser.map(([, col, , b]) => `<line x1="${L}" x2="${W - R}" y1="${Y(b)}" y2="${Y(b)}" stroke="${col}" stroke-opacity=".45" stroke-dasharray="4 4"/>`).join("")}
      <text x="${L + 4}" y="${H - B - 6}" class="cp-ax">Dashed: June to August average, before the template</text>
      ${ser.map(([, col, v]) => `<path d="${v.map((y, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(y).toFixed(1)}`).join("")}" fill="none" stroke="${col}" stroke-width="2.2" stroke-linejoin="round"/>${v.map((y, i) => `<circle cx="${X(i)}" cy="${Y(y)}" r="${i === n - 1 ? 4.2 : 2.6}" fill="${col}" stroke="#fff" stroke-width="1.2"/>`).join("")}`).join("")}
      ${ends.map((e) => `<text x="${X(n - 1) + 12}" y="${e.y + 4}" class="cp-lbl" fill="${e.col}">${e.nm.replace(" %", "")} ${f1(e.v)}</text>`).join("")}
      ${cols}</svg>`;
  }
  function adoptSvg() {
    const W = 660, H = 200, L = 40, R = 20, T = 16, B = 34, n = WEEKS.length, bw = (W - L - R) / n;
    const Y = (v) => T + (1 - v / 100) * (H - T - B);
    return `<svg viewBox="0 0 ${W} ${H}" class="cp-svg" role="img" aria-label="Share of examination notes written with the template each week">
      ${[0, 25, 50, 75, 100].map((v) => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="cp-grid"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end" class="cp-ax">${v}%</text>`).join("")}
      ${weeks.map((w, i) => `<rect x="${L + i * bw + 5}" y="${Y(w.onTpl)}" width="${bw - 10}" height="${Y(0) - Y(w.onTpl)}" rx="4" fill="${C_REQ}" opacity="${0.45 + 0.55 * (w.onTpl / 100)}" data-tip="<b>Week of ${WEEKS[i]}</b><br>${f0(w.onTpl)}% of ${f0(w.notes)} exam notes on the template<br>${w.using} of ${clinicians.length} dentists using it"/>
        ${i % 2 === 0 || i === n - 1 ? `<text x="${L + i * bw + bw / 2}" y="${H - B + 18}" text-anchor="middle" class="cp-ax">${WEEKS[i]}</text>` : ""}
        <text x="${L + i * bw + bw / 2}" y="${Y(w.onTpl) - 5}" text-anchor="middle" class="cp-ax">${f0(w.onTpl)}%</text>`).join("")}
    </svg>`;
  }
  function areasSvg() {
    const W = 520, H = 250, L = 130, R = 50, T = 26, B = 30, rows = AREAS.length, lo = 65, hi = 95;
    const X = (v) => L + ((v - lo) / (hi - lo)) * (W - L - R), rh = (H - T - B) / rows;
    return `<svg viewBox="0 0 ${W} ${H}" class="cp-svg" role="img" aria-label="Rate my consultation by area, before the template and in November">
      <circle cx="${L}" cy="12" r="4.5" fill="#fff" stroke="${C_BASE}" stroke-width="2"/><text x="${L + 9}" y="16" class="cp-ax">Jun–Aug</text>
      <circle cx="${L + 80}" cy="12" r="4.5" fill="${C_CON}"/><text x="${L + 89}" y="16" class="cp-ax">November</text>
      ${[65, 70, 75, 80, 85, 90, 95].map((v) => `<line x1="${X(v)}" x2="${X(v)}" y1="${T}" y2="${H - B}" class="cp-grid"/><text x="${X(v)}" y="${H - B + 16}" text-anchor="middle" class="cp-ax">${v}</text>`).join("")}
      ${AREAS.map(([, l], i) => { const y = T + rh * i + rh / 2, a = base.areas[i], b = last.areas[i]; return `<g data-tip="<b>${l}</b><br>Jun–Aug ${f1(a)}<br>November ${f1(b)} (${sign(b - a)})">
        <text x="${L - 10}" y="${y + 4}" text-anchor="end" class="cp-lbl">${l}</text>
        <line x1="${X(a)}" x2="${X(b)}" y1="${y}" y2="${y}" stroke="${C_CON}" stroke-opacity=".35" stroke-width="5" stroke-linecap="round"/>
        <circle cx="${X(a)}" cy="${y}" r="5" fill="#fff" stroke="${C_BASE}" stroke-width="2"/><circle cx="${X(b)}" cy="${y}" r="5.5" fill="${C_CON}"/>
        <text x="${X(b) + 10}" y="${y + 4}" class="cp-ax">${f1(b)}</text></g>`; }).join("")}
    </svg>`;
  }
  function bandsHtml() {
    const was = bandCount("before"), now = bandCount("now"), cols = ["#e9a23b", "#86b6ef", "#1c5cab"];
    const bar = (arr, lbl) => `<div class="rp-bandrow"><span class="rp-bl">${lbl}</span><span class="rp-bar">${arr.map((v, i) => (v ? `<i style="flex:${v};background:${cols[i]}" data-tip="<b>${lbl}</b><br>${BANDS[i][0]} of required sections: ${v} ${v === 1 ? "dentist" : "dentists"}">${v}</i>` : "")).join("")}</span></div>`;
    return `<div class="rp-bands">${bar(was, "Jun–Aug")}${bar(now, "November")}</div>
      <div class="rp-legend">${BANDS.map(([l], i) => `<span><i style="background:${cols[i]}"></i>${l}</span>`).join("")}</div>
      <div class="rp-stats">
        <div><b>${f1(SPREAD.reqB.iqr)} → ${f1(SPREAD.reqN.iqr)}</b><span>points between the middle half of dentists, record completeness</span></div>
        <div><b>${f1(SPREAD.consultB.iqr)} → ${f1(SPREAD.consultN.iqr)}</b><span>points between the middle half of dentists, clinical coverage score</span></div>
        <div><b>${f1(GAP.reqB)} → ${f1(GAP.reqN)}</b><span>points between the highest and lowest practice</span></div>
      </div>`;
  }
  function sectTable() {
    return `<div class="scroll"><table class="ctable rp-table"><thead><tr><th>Section</th><th>Tier</th><th>CQC</th><th class="num">Jun–Aug</th>${MONTHS.map((m) => `<th class="num">${m.slice(0, 3)}</th>`).join("")}<th class="num">Change</th></tr></thead><tbody>
      ${SECTS.map((x, i) => { const v = [base.sect[i], ...months.map((m) => m.sect[i])], d = v[3] - v[0]; return `<tr${lowest.some((l) => l.x === x) ? ' class="rp-focus"' : ""}>
        <td>${escR(x.h)}${lowest.some((l) => l.x === x) ? ' <span class="cp-prio">Focus</span>' : ""}${x.p[0] < 1 ? `<div class="rp-sub">Applies to ${f0(x.p[0] * 100)}% of examinations</div>` : ""}</td>
        <td><span class="tier ${x.tier}">${escR(TIERS[x.tier].label)}</span></td>
        <td>${x.cqc.map((k) => `<span class="src cqc" title="${escR(CQC_STD[k].name)}">${escR(CQC_STD[k].short)}</span>`).join("")}</td>
        ${v.map((y) => { const [ink, bg] = heat(y); return `<td class="num"><span class="rp-cell" style="color:${ink};background:${bg}">${f0(y)}%</span></td>`; }).join("")}
        <td class="num rp-chg ${d >= 0.5 ? "up" : d <= -0.5 ? "down" : ""}">${sign(d, 0)}</td></tr>`; }).join("")}
      </tbody></table></div>`;
  }
  function practiceTable() {
    const row = (x) => x.hidden
      ? `<tr class="rp-hidden"><td>${escR(x.p)}</td><td colspan="5">Hidden: ${x.n} dentists, and figures are only shown when at least ${MIN_GROUP} contribute, so no one can be identified.</td></tr>`
      : `<tr><td>${escR(x.p)}<div class="rp-sub">${x.n} dentists</div></td><td class="num">${f0(x.now.onTpl)}%</td><td class="num">${f0(x.was.req)}% → <b>${f0(x.now.req)}%</b></td><td class="num">${f1(x.now.note)}</td><td class="num">${f1(x.was.consult)} → <b>${f1(x.now.consult)}</b></td><td class="num">${f1(x.now.admin)} min</td></tr>`;
    return `<div class="scroll"><table class="ctable rp-table"><thead><tr><th>Practice</th><th class="num">On template</th><th class="num">Required sections</th><th class="num">Note score</th><th class="num">Consultation</th><th class="num">Admin / note</th></tr></thead><tbody>${practices.map(row).join("")}</tbody></table></div>`;
  }
  function todSvg() {
    const W = 520, H = 210, L = 40, R = 16, T = 18, B = 34, lab = ["Morning", "Midday", "Late afternoon"], lo = 70, hi = 90, bw = (W - L - R) / 3;
    const Y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    return `<svg viewBox="0 0 ${W} ${H}" class="cp-svg" role="img" aria-label="Consultation score by session of the day, before the template and in November">
      ${[70, 75, 80, 85, 90].map((v) => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="cp-grid"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end" class="cp-ax">${v}</text>`).join("")}
      ${lab.map((l, i) => { const a = base.tod[i], b = last.tod[i], x = L + i * bw; return `<g data-tip="<b>${l}</b><br>Jun–Aug ${f1(a)}<br>November ${f1(b)}">
        <rect x="${x + bw * 0.18}" y="${Y(a)}" width="${bw * 0.3}" height="${Y(lo) - Y(a)}" rx="4" fill="${C_BASE}"/>
        <rect x="${x + bw * 0.52}" y="${Y(b)}" width="${bw * 0.3}" height="${Y(lo) - Y(b)}" rx="4" fill="${C_CON}"/>
        <text x="${x + bw * 0.67}" y="${Y(b) - 5}" text-anchor="middle" class="cp-ax">${f1(b)}</text>
        <text x="${x + bw / 2}" y="${H - B + 18}" text-anchor="middle" class="cp-ax">${l}</text></g>`; }).join("")}
    </svg>`;
  }

  // ---------- Page ----------
  const box = document.createElement("div"); box.id = "rpView"; box.className = "rp";
  const tabs = document.createElement("div"); tabs.className = "rp-tabs";
  tabs.innerHTML = `<div class="seg" role="tablist" aria-label="Corporate reports"><button type="button" role="tab" data-rp="audit" aria-selected="true">Clinician audit</button><button type="button" role="tab" data-rp="report" aria-selected="false">Exam template report</button><button type="button" role="tab" data-rp="overview" aria-selected="false">Group learning overview</button></div>`;
  view.prepend(box); view.prepend(tabs);
  function render() {
    const k = (label, v, d, cls) => `<div class="cp-kpi ${cls || ""}"><div class="k">${label}</div><div class="v">${v}</div>${d}</div>`;
    box.innerHTML = `
      <div class="cp-head"><div><h2>Riverside exam template 1: the first three months</h2>
        <div class="hint">${GROUP_NAME} · ${clinicians.length} dentists across ${PRACTICES.length} practices · 1 September to 15 November 2026, against June to August on clinicians' own layouts · ${f0(period.notes)} examination notes, every one analysed and every consultation rated · made-up test data</div></div>
        <div class="cp-filters"><button type="button" class="btn primary" id="rpPdf">Download PDF report</button><span class="status" id="rpStatus" aria-live="polite"></span></div></div>
      <div class="cp-privacy rp-priv"><b>Anonymous and combined.</b> Only group totals reach this page: no clinician names, no patient details, no access to clinicians' notes. A breakdown is hidden whenever fewer than ${MIN_GROUP} clinicians contribute to it.</div>
      <div class="cp-kpis">
        ${k("Exam notes on the template", `${f0(last.onTpl)}<small>%</small>`, `<span class="cp-delta flat">November · all ${clinicians.length} dentists</span>`)}
        ${k("Required sections present", `${f0(last.req)}<small>%</small>`, delta(last.req - base.req, " pts", true, 0))}
        ${k("Note analysis score", f1(last.note), delta(last.note - base.note, "", true))}
        ${k("Rate my consultation", f1(last.consult), delta(last.consult - base.consult, "", true))}
        ${k("Spread between dentists", `${f1(SPREAD.reqN.iqr)}<small> pts</small>`, `<span class="cp-delta up">▼ from ${f1(SPREAD.reqB.iqr)}: more consistent</span>`)}
        ${k("Admin time per exam note", `${f1(last.admin)}<small> min</small>`, `<span class="cp-delta up">▼ from ${f1(base.admin)} · ~${f0(hoursSaved)} h/week saved</span>`, "accent")}
      </div>
      <div class="cp-card rp-findings"><h3>Key findings</h3><ul>${findings().map((x) => `<li>${x}</li>`).join("")}</ul></div>
      <div class="cp-row two">
        <div class="cp-card"><h3>Weekly scores since the template</h3><div class="hint">Required sections present, note analysis and Rate my consultation, each week across the group.</div>${trendSvg()}</div>
        <div class="cp-card"><h3>Adoption</h3><div class="hint">Share of examination notes written with the template each week.</div>${adoptSvg()}
          <div class="hint">All dentists were using it within six weeks. Notes outside the template were mostly from clinicians' first week.</div></div>
      </div>
      <div class="cp-card"><h3>Section by section</h3><div class="hint">Share of examination notes recording each section where it applies, before the template and in each month since. "Focus" marks the three required sections least often complete in November.</div>${sectTable()}</div>
      <div class="cp-row two">
        <div class="cp-card"><h3>Rate my consultation, by area</h3><div class="hint">Clinical coverage rose most: every consultation is now scored against the same examination checklist, so the score reflects what was covered, not how the note was laid out.</div>${areasSvg()}</div>
        <div class="cp-card"><h3>Consistency across the team</h3><div class="hint">Dentists by share of required sections present (counts only). A narrower spread makes the group figures, and comparisons between practices, more reliable.</div>${bandsHtml()}</div>
      </div>
      <div class="cp-row two">
        <div class="cp-card"><h3>By practice</h3><div class="hint">November, against June to August. Practices are compared as teams; no individual is shown.</div>${practiceTable()}</div>
        <div class="cp-card"><h3>Consultation score by session</h3><div class="hint">The late-afternoon dip is in listening and questions; clinical coverage now holds up through the day.</div>${todSvg()}</div>
      </div>
      <div class="cp-card cp-plancard"><h3>Recommended actions for the group</h3><div class="hint">Whole-team actions from the figures above. Nobody is singled out.</div>
        <div class="rp-actions">${actions().map(([h, p], i) => `<div class="cp-plan"><div class="cp-pn">${i + 1}</div><div><h4>${escR(h)}</h4><p>${escR(p)}</p></div></div>`).join("")}</div></div>
      <div class="hint rp-method">How these figures are made: every examination note is analysed against the template's headings, and every recorded consultation is rated (tone, rapport, listening, questions asked, clinical coverage). Results are combined across clinicians before they reach this page. Section figures count only notes where the section applies (for example, radiographs only when radiographs were taken). Sources for the standards: GDC Standards for the Dental Team (4.1, principle 3), CQC dental mythbuster 8, NICE CG19, CQC fundamental standards and IR(ME)R 2017.</div>`;
    $r("rpPdf").addEventListener("click", downloadPdf);
    if (typeof downloads === "undefined" || !downloads) { $r("rpPdf").title = "Downloads aren't available in this view"; }
    bindTips(box);
  }
  // tooltips, as on the overview
  const tip = document.createElement("div"); tip.className = "cp-tip"; tip.hidden = true; document.body.appendChild(tip);
  function bindTips(root) {
    root.querySelectorAll("[data-tip]").forEach((el) => {
      el.addEventListener("pointermove", (e) => { tip.innerHTML = el.dataset.tip; tip.hidden = false; const r = tip.getBoundingClientRect(); tip.style.left = Math.min(e.clientX + 14, innerWidth - r.width - 8) + "px"; tip.style.top = Math.min(e.clientY + 14, innerHeight - r.height - 8) + "px"; });
      el.addEventListener("pointerleave", () => { tip.hidden = true; });
    });
  }
  // Corporate pages: the named clinician audit (first, js/corp-audit.js), this report, and the anonymous overview.
  function setMode(m) {
    if (!["audit", "report", "overview"].includes(m)) m = "audit";
    view.classList.toggle("rp-mode", m === "report"); view.classList.toggle("au-mode", m === "audit");
    tabs.querySelectorAll("[data-rp]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.rp === m)));
    tip.hidden = true;
    try { sessionStorage.setItem("dn_corp_tab", m); } catch (e) {}
  }
  tabs.addEventListener("click", (e) => { const b = e.target.closest("[data-rp]"); if (b) setMode(b.dataset.rp); });
  render();
  setMode("audit"); // the clinician audit is always the first page on entering corporate management
  window.corpTab = setMode;

  // ---------- PDF report ----------
  async function downloadPdf() {
    const st = (msg, err) => setStatus("rpStatus", msg, err);
    if (typeof downloads === "undefined" || !downloads) { st("Downloads aren't available in this view.", true); return; }
    st(spin("Making the report…"), false);
    try {
      const JsPDF = await loadJsPdf();
      const doc = new JsPDF({ unit: "mm", format: "a4" }), PW = 210, PH = 297, M = 16, W = PW - 2 * M;
      const INK = [43, 42, 63], MUTED = [110, 107, 132], LINE = [222, 219, 232], BLUE = [28, 92, 171], ORANGE = [235, 104, 52], TEAL = [42, 157, 143];
      const S = (s) => pdfSafe(String(s).replace(/→/g, "->").replace(/−/g, "-").replace(/▲/g, "+").replace(/▼/g, "-"));
      const strip = (h) => S(h.replace(/<[^>]+>/g, ""));
      let y = M, page = 1;
      const font = (size, style, col) => { doc.setFont("helvetica", style || "normal"); doc.setFontSize(size); doc.setTextColor(...(col || INK)); };
      const footer = () => { font(8, "normal", MUTED); doc.text(S(`${GROUP_NAME} · Riverside exam template 1 report · anonymous, made-up test data`), M, PH - 9); doc.text(`Page ${page}`, PW - M, PH - 9, { align: "right" }); };
      const ensure = (h) => { if (y + h > PH - 18) { footer(); doc.addPage(); page++; y = M; } };
      const para = (text, size = 9.5, style, col, gap = 1.6, indent = 0) => { font(size, style, col); const ls = doc.splitTextToSize(S(text), W - indent); ensure(ls.length * size * 0.42 + gap); ls.forEach((l) => { doc.text(l, M + indent, y); y += size * 0.42; }); y += gap; };
      const h2 = (t, keep = 30) => { ensure(keep); y += 3; font(12.5, "bold", INK); doc.text(S(t), M, y); y += 2.2; doc.setDrawColor(...LINE); doc.setLineWidth(0.3); doc.line(M, y, M + W, y); y += 5; };

      // header
      doc.setFillColor(239, 238, 251); doc.rect(0, 0, PW, 38, "F");
      font(9, "bold", BLUE); doc.text("dentomic · corporate report", M, 12);
      font(17, "bold", INK); doc.text("Riverside exam template 1: the first three months", M, 21);
      font(9, "normal", MUTED);
      doc.splitTextToSize(S(`${GROUP_NAME} · ${clinicians.length} dentists, ${PRACTICES.length} practices · 1 September to 15 November 2026 against June to August · ${f0(period.notes)} examination notes, all analysed, every consultation rated · prepared ${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}`), W).forEach((l, i) => doc.text(l, M, 28 + i * 4));
      y = 46;

      // KPI tiles
      const kp = [["Exam notes on the template", `${f0(last.onTpl)}%`, "November"], ["Required sections present", `${f0(last.req)}%`, `from ${f0(base.req)}%`], ["Note analysis score", f1(last.note), `from ${f1(base.note)}`],
        ["Rate my consultation", f1(last.consult), `from ${f1(base.consult)}`], ["Spread between dentists", `${f1(SPREAD.reqN.iqr)} pts`, `from ${f1(SPREAD.reqB.iqr)}`], ["Admin time per exam note", `${f1(last.admin)} min`, `from ${f1(base.admin)}; ~${f0(hoursSaved)} h/week saved`]];
      const tw = (W - 2 * 4) / 3, th = 21;
      kp.forEach(([l, v, d], i) => { const x = M + (i % 3) * (tw + 4), yy = y + Math.floor(i / 3) * (th + 4);
        doc.setDrawColor(...LINE); doc.setFillColor(255, 255, 255); doc.roundedRect(x, yy, tw, th, 2.5, 2.5, "FD");
        font(8, "normal", MUTED); doc.text(S(l), x + 4, yy + 6); font(15, "bold", INK); doc.text(S(v), x + 4, yy + 13.5); font(7.5, "normal", [29, 107, 58]); doc.text(S(d), x + 4, yy + 18); });
      y += 2 * (th + 4) + 2;

      h2("Key findings");
      findings().forEach((f) => { const t = strip(f); font(9.5); const ls = doc.splitTextToSize(t, W - 5); ensure(ls.length * 4.1 + 1.5); doc.text("•", M + 1, y); ls.forEach((l) => { doc.text(l, M + 5, y); y += 4.1; }); y += 1.5; });

      // weekly trend chart
      h2("Weekly scores since the template");
      ensure(70);
      { const cx = M + 10, cw = W - 52, ch = 52, top = y + 2, lo = 70, hi = 100, n = WEEKS.length;
        const X = (i) => cx + (i / (n - 1)) * cw, Y = (v) => top + (1 - (clamp(v, lo, hi) - lo) / (hi - lo)) * ch;
        doc.setLineWidth(0.2); font(7, "normal", MUTED);
        [70, 80, 90, 100].forEach((v) => { doc.setDrawColor(...LINE); doc.line(cx, Y(v), cx + cw, Y(v)); doc.text(String(v), cx - 2, Y(v) + 1, { align: "right" }); });
        WEEKS.forEach((l, i) => { if (i % 2 === 0 || i === n - 1) doc.text(l, X(i), top + ch + 5, { align: "center" }); });
        const ser = [["Required sections %", BLUE, weeks.map((w) => w.req), base.req], ["Note analysis", ORANGE, weeks.map((w) => w.note), base.note], ["Consultation", TEAL, weeks.map((w) => w.consult), base.consult]];
        const ends = [];
        ser.forEach(([nm, col, v, b]) => {
          doc.setDrawColor(...col); doc.setLineDashPattern([1, 1], 0); doc.setLineWidth(0.3); doc.line(cx, Y(b), cx + cw, Y(b)); doc.setLineDashPattern([], 0);
          doc.setLineWidth(0.7); for (let i = 1; i < n; i++) doc.line(X(i - 1), Y(v[i - 1]), X(i), Y(v[i]));
          doc.setFillColor(...col); v.forEach((yv, i) => doc.circle(X(i), Y(yv), i === n - 1 ? 0.9 : 0.55, "F"));
          ends.push({ nm, col, y: Y(v[n - 1]), v: v[n - 1] });
        });
        ends.sort((a, b) => a.y - b.y); for (let k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 4) ends[k].y = ends[k - 1].y + 4;
        ends.forEach((e) => { font(7.5, "bold", e.col); doc.text(S(`${e.nm.replace(" %", "")} ${f1(e.v)}`), cx + cw + 3, e.y + 1); });
        y = top + ch + 9; para("Dotted lines: June to August average, before the template.", 8, "italic", MUTED, 2);
      }

      // section table
      h2("Section by section", 60);
      para("Share of examination notes recording each section where it applies. Required sections are marked R; the three least often complete in November are marked Focus.", 8.5, "normal", MUTED, 2);
      const colX = [M, M + 82, M + 100, M + 117, M + 134, M + 151, M + W], cw2 = 15;
      const headRow = () => { font(8, "bold", MUTED); ["Section", "Tier", "Jun–Aug", "Sep", "Oct", "Nov", "Change"].forEach((h, i) => doc.text(S(h), i === 0 ? colX[0] : i === 6 ? colX[6] : colX[i] + cw2 / 2, y, { align: i === 0 ? "left" : i === 6 ? "right" : "center" })); y += 2; doc.setDrawColor(...LINE); doc.line(M, y, M + W, y); y += 4; };
      ensure(14); headRow();
      SECTS.forEach((x, i) => {
        if (y + 6 > PH - 18) { footer(); doc.addPage(); page++; y = M; headRow(); }
        const v = [base.sect[i], ...months.map((m) => m.sect[i])], d = v[3] - v[0], focus = lowest.some((l) => l.x === x);
        font(8.5, focus ? "bold" : "normal", INK); doc.text(S(x.h + (focus ? "  (Focus)" : "")), M, y);
        font(8, "normal", MUTED); doc.text(x.tier === "R" ? "R" : x.tier === "C" ? "If done" : "Good", colX[1] + cw2 / 2, y, { align: "center" });
        v.forEach((val, k) => { const [ink, bg] = heat(val).map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
          doc.setFillColor(...bg); doc.roundedRect(colX[k + 2] + 1, y - 3.4, cw2 - 2, 4.6, 1, 1, "F"); font(8, "bold", ink); doc.text(`${Math.round(val)}%`, colX[k + 2] + cw2 / 2, y, { align: "center" }); });
        font(8, "bold", d >= 0.5 ? [29, 107, 58] : d <= -0.5 ? [163, 50, 47] : MUTED); doc.text(S(sign(d, 0)), colX[6], y, { align: "right" });
        y += 5.6;
      });

      h2("Rate my consultation, by area");
      ensure(8 + AREAS.length * 5.5);
      font(8, "bold", MUTED); doc.text("Area", M, y); doc.text("Jun–Aug", M + 90, y, { align: "right" }); doc.text("November", M + 120, y, { align: "right" }); doc.text("Change", M + 145, y, { align: "right" }); y += 5;
      AREAS.forEach(([, l], i) => { font(9, "normal", INK); doc.text(l, M, y); doc.text(f1(base.areas[i]), M + 90, y, { align: "right" }); font(9, "bold", INK); doc.text(f1(last.areas[i]), M + 120, y, { align: "right" }); font(9, "bold", [29, 107, 58]); doc.text(S(sign(last.areas[i] - base.areas[i])), M + 145, y, { align: "right" }); y += 5.2; });
      y += 1; para(`Clinical coverage rose most because every consultation is scored against the same examination checklist. Coverage and note completeness now move together (r = ${corr.toFixed(2)}).`, 8.5, "normal", MUTED, 2);

      h2("Consistency across the team");
      const was = bandCount("before"), now = bandCount("now");
      para(`Dentists by share of required sections present (counts only): Jun–Aug ${BANDS.map(([l], i) => `${l} ${was[i]}`).join(", ")}; November ${BANDS.map(([l], i) => `${l} ${now[i]}`).join(", ")}.`, 9.5);
      para(`Spread between the middle half of dentists: record completeness ${f1(SPREAD.reqB.iqr)} -> ${f1(SPREAD.reqN.iqr)} points; clinical coverage score ${f1(SPREAD.consultB.iqr)} -> ${f1(SPREAD.consultN.iqr)} points. Gap between highest and lowest practice: ${f1(GAP.reqB)} -> ${f1(GAP.reqN)} points.`, 9.5);

      h2("By practice (November)");
      ensure(8 + practices.length * 5.5);
      const pc = [M, M + 62, M + 92, M + 122, M + 148, M + W];
      font(8, "bold", MUTED); ["Practice", "On template", "Required", "Note score", "Consultation", "Admin/note"].forEach((h, i) => doc.text(h, i === 0 ? pc[0] : pc[i], y, { align: i === 0 ? "left" : "right" })); y += 5;
      practices.forEach((x) => { font(9, "normal", INK);
        if (x.hidden) { doc.text(x.p, M, y); font(8.5, "italic", MUTED); doc.text(S(`Hidden: ${x.n} dentists (figures shown only when at least ${MIN_GROUP} contribute)`), pc[1] - 26, y); }
        else { doc.text(`${x.p} (${x.n})`, M, y); [`${f0(x.now.onTpl)}%`, `${f0(x.was.req)}% -> ${f0(x.now.req)}%`, f1(x.now.note), `${f1(x.was.consult)} -> ${f1(x.now.consult)}`, `${f1(x.now.admin)} min`].forEach((t, i) => doc.text(S(t), pc[i + 1], y, { align: "right" })); }
        y += 5.4; });
      y += 1; para(`Consultation score by session in November: morning ${f1(last.tod[0])}, midday ${f1(last.tod[1])}, late afternoon ${f1(last.tod[2])}.`, 9.5);

      h2("Recommended actions for the group");
      actions().forEach(([h, p], i) => { font(10, "bold", INK); const hl = doc.splitTextToSize(S(`${i + 1}. ${h}`), W); ensure(hl.length * 4.6 + 10); hl.forEach((l) => { doc.text(l, M, y); y += 4.6; }); para(p, 9.2, "normal", INK, 2.4, 4.5); });

      h2("Method and privacy");
      para("Every examination note is analysed against the template's headings and every recorded consultation is rated. Results are combined across clinicians before they reach the group: no clinician names, no patient details and no access to clinicians' notes. Any breakdown with fewer than 5 clinicians is hidden. Section figures count only notes where the section applies. Standards: GDC Standards for the Dental Team (4.1; principle 3), CQC dental mythbuster 8, NICE CG19, CQC fundamental standards (Regulations 9, 11, 12, 17) and IR(ME)R 2017. All figures in this report are made-up test data.", 8.5, "normal", MUTED);
      footer();
      await downloads.save({ filename: "riverside-exam-template-report.pdf", data: doc.output("blob") });
      st("Report downloaded.");
    } catch (e) {
      const code = e && e.code;
      console.error("report pdf", e && (e.stack || e));
      st(code === "declined" ? "Download cancelled." : code === "rate_limited" ? "A download is already waiting for your answer." : "Couldn't make the report. Try again.", code !== "declined");
    }
  }
  window.corpReportData = () => D; // for checking the figures
})();
