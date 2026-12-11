// ================= 6-point pocket chart =================
// Optional chart for examinations, periodontal and hygiene visits. Depths can be typed in charting order or
// filled from the dictated transcript, then exported as a PNG to attach to the patient's file.
// Teeth are stored by FDI number; each surface holds three sites in anatomical order [distal, middle, mesial].
(function () {
  const UPPER = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
  const LOWER = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];
  const PERIO_TEMPLATES = ["exam_new", "exam_recall", "perio", "hygiene"];
  const blankTooth = () => ({ pdB: [null, null, null], pdL: [null, null, null], recB: [null, null, null], recL: [null, null, null], bopB: [0, 0, 0], bopL: [0, 0, 0], mob: "", furc: "", missing: false });
  let chart = {};
  let bleedMode = false;
  let cur = null; // the highlighted next site for voice charting

  const T = (n) => (chart[n] = chart[n] || blankTooth());
  const quad = (n) => Math.floor(n / 10);
  const isRightSide = (n) => quad(n) === 1 || quad(n) === 4; // shown on the left of the chart
  const displayIdx = (n) => (isRightSide(n) ? [0, 1, 2] : [2, 1, 0]); // left-to-right on screen → anatomical index
  const isUpper = (n) => quad(n) <= 2;
  const isMolar = (n) => n % 10 >= 6 || [14, 24].includes(n);
  const toothLabel = (n) => (profile.notation === "fdi" ? String(n) : ["", "UR", "UL", "LL", "LR"][quad(n)] + (n % 10));
  const siteName = (n, surf, i) => {
    const inner = isUpper(n) ? "P" : "L";
    return surf === "B" ? ["DB", "B", "MB"][i] : ["D" + inner, inner, "M" + inner][i];
  };
  const num = (v) => (v === null || v === undefined || v === "" || isNaN(+v) ? null : Math.max(0, Math.min(20, Math.round(+v))));
  function hasData() { return Object.values(chart).some((t) => t.missing || t.mob || t.furc || ["pdB", "pdL", "recB", "recL"].some((k) => t[k].some((v) => v !== null)) || t.bopB.some(Boolean) || t.bopL.some(Boolean)); }

  // ---------- charting order: upper buccal UR8→UL8, upper palatal UL8→UR8, lower lingual LR8→LL8, lower buccal LL8→LR8
  function sequence() {
    const seq = [];
    const pass = (teeth, surf, ltr) => {
      const list = ltr ? teeth : teeth.slice().reverse();
      list.forEach((n) => { if (T(n).missing) return; const order = displayIdx(n); (ltr ? order : order.slice().reverse()).forEach((i) => seq.push(`${n}|pd${surf}|${i}`)); });
    };
    pass(UPPER, "B", true); pass(UPPER, "L", false); pass(LOWER, "L", true); pass(LOWER, "B", false);
    return seq;
  }

  // ---------- entry tables
  function cellInput(n, f, i, cls) {
    const t = T(n), v = t[f][i], bop = f.startsWith("pd") && t["bop" + f.slice(2)][i];
    const deep = f.startsWith("pd") && v !== null ? (v >= 6 ? " d6" : v >= 4 ? " d4" : "") : "";
    return `<td class="${cls || ""}"><input class="pcs${deep}${bop ? " bop" : ""}" data-k="${n}|${f}|${i}" value="${v === null ? "" : v}" inputmode="numeric" maxlength="2" aria-label="${toothLabel(n)} ${siteName(n, f.slice(-1), i)} ${f.startsWith("pd") ? "pocket depth" : "recession"}"${t.missing ? " disabled" : ""}></td>`;
  }
  function siteRow(teeth, f, label) {
    return `<tr class="r-${f}"><th scope="row">${label}</th>${teeth.map((n, k) => {
      const mid = k === 8 ? " mid" : "";
      // a missing tooth is blanked out of the chart (a line across its boxes), and charting skips it
      if (T(n).missing) return `<td colspan="3" class="tl pcblank ln${mid}"${f.startsWith("pd") ? ` aria-label="${toothLabel(n)} missing"` : ""}></td>`;
      return displayIdx(n).map((i, j) => cellInput(n, f, i, (j === 0 ? "tl" : "") + (k === 8 && j === 0 ? " mid" : ""))).join("");
    }).join("")}</tr>`;
  }
  function toothRow(teeth, kind, label) {
    return `<tr class="r-${kind}"><th scope="row">${label}</th>${teeth.map((n, k) => {
      const t = T(n), mid = k === 8 ? " mid" : "";
      if (kind === "label") return `<td colspan="3" class="tl${mid}"><button type="button" class="pctooth${t.missing ? " missing" : ""}" data-miss="${n}" title="Mark ${toothLabel(n)} ${t.missing ? "present" : "missing"}">${toothLabel(n)}</button></td>`;
      const f = kind === "mob" ? "mob" : "furc";
      if ((f === "furc" && !isMolar(n)) || t.missing) return `<td colspan="3" class="tl${mid}"></td>`;
      return `<td colspan="3" class="tl${mid}"><input class="pct" data-tk="${n}|${f}" value="${esc(t[f] || "")}" maxlength="3" aria-label="${toothLabel(n)} ${f === "mob" ? "mobility" : "furcation"}"${t.missing ? " disabled" : ""}></td>`;
    }).join("")}</tr>`;
  }
  function render() {
    const up = `<table class="pc" aria-label="Upper arch"><tbody>
      ${toothRow(UPPER, "mob", "Mobility")}${toothRow(UPPER, "furc", "Furcation")}
      ${siteRow(UPPER, "recB", "Recession")}${siteRow(UPPER, "pdB", "Buccal")}
      ${toothRow(UPPER, "label", "Upper")}
      ${siteRow(UPPER, "pdL", "Palatal")}${siteRow(UPPER, "recL", "Recession")}
    </tbody></table>`;
    const lo = `<table class="pc" aria-label="Lower arch"><tbody>
      ${siteRow(LOWER, "recL", "Recession")}${siteRow(LOWER, "pdL", "Lingual")}
      ${toothRow(LOWER, "label", "Lower")}
      ${siteRow(LOWER, "pdB", "Buccal")}${siteRow(LOWER, "recB", "Recession")}
      ${toothRow(LOWER, "furc", "Furcation")}${toothRow(LOWER, "mob", "Mobility")}
    </tbody></table>`;
    $("pcGrid").innerHTML = up + lo;
    refreshOutputs();
    markCursor();
  }
  function refreshOutputs() {
    const st = stats();
    $("pcStats").innerHTML = st.sites ? `<span><b>${st.sites}</b> sites charted</span><span>BOP <b>${st.bopPct}%</b></span><span>PD ≥4 mm <b>${st.d4}</b></span><span>PD ≥6 mm <b>${st.d6}</b></span>${st.max ? `<span>Deepest <b>${st.max} mm</b></span>` : ""}` : `<span>No depths yet.</span>`;
    ["pcAddNote", "pcDownload", "pcCopy"].forEach((id) => { $(id).disabled = !hasData(); });
    if (window.bspRefresh) bspRefresh();
    $("pcPreview").innerHTML = hasData() ? chartSVG() : `<div class="empty">The chart image appears here as you fill it in.</div>`;
  }

  // ---------- stats and the note summary
  function stats() {
    let sites = 0, bleed = 0, d4 = 0, d6 = 0, max = 0; const deep = [];
    [...UPPER, ...LOWER].forEach((n) => {
      const t = T(n); if (t.missing) return;
      ["B", "L"].forEach((s) => t["pd" + s].forEach((v, i) => {
        if (v === null) return; sites++; if (t["bop" + s][i]) bleed++;
        if (v >= 4) { d4++; deep.push({ n, s, i, v }); } if (v >= 6) d6++; if (v > max) max = v;
      }));
    });
    deep.sort((a, b) => b.v - a.v);
    return { sites, bopPct: sites ? Math.round((bleed / sites) * 100) : 0, d4, d6, max, deep };
  }
  function summaryLine() {
    const st = stats(), missing = [...UPPER, ...LOWER].filter((n) => T(n).missing).map(toothLabel);
    const parts = [`6PPC: ${st.sites} sites charted, BOP ${st.bopPct}%`, `PD ≥4 mm at ${st.d4} ${st.d4 === 1 ? "site" : "sites"}${st.d6 ? ` (≥6 mm at ${st.d6})` : ""}`];
    if (st.deep.length) parts.push(`Deepest: ${st.deep.slice(0, 10).map((d) => `${toothLabel(d.n)} ${siteName(d.n, d.s, d.i)} ${d.v}`).join(", ")}${st.deep.length > 10 ? " and others" : ""}`);
    const mob = [...UPPER, ...LOWER].filter((n) => !T(n).missing && T(n).mob && T(n).mob !== "0").map((n) => `${toothLabel(n)} ${T(n).mob}`);
    if (mob.length) parts.push(`Mobility: ${mob.join(", ")}`);
    const fur = [...UPPER, ...LOWER].filter((n) => !T(n).missing && T(n).furc && T(n).furc !== "0").map((n) => `${toothLabel(n)} ${T(n).furc}`);
    if (fur.length) parts.push(`Furcation: ${fur.join(", ")}`);
    if (missing.length) parts.push(`Missing: ${missing.join(", ")}`);
    return parts.join(". ") + ".";
  }
  // Put the summary on the BPE line of the note (replacing an earlier one), creating the line if needed.
  function addToNote() {
    if (!note) { setStatus("pcStatus", "Draft the clinical note first, then add the chart summary to it.", true); return; }
    const line = summaryLine();
    const apply = (text) => {
    const lines = text ? text.split("\n") : [];
    const headIdx = (l) => NOTE_HEADS.findIndex(([, lbl]) => new RegExp(`^\\s*${escRe(lbl)}\\s*:`, "i").test(l));
    const bpe = NOTE_HEADS.findIndex(([k]) => k === "BPE");
    const at = lines.findIndex((l) => headIdx(l) === bpe);
    if (at >= 0) {
      const base = lines[at].replace(/\s*6PPC:.*$/, "").replace(/\s+$/, "");
      lines[at] = /:\s*$/.test(base) ? `${base} ${line}` : `${base}${/[.;!?]$/.test(base) ? "" : "."} ${line}`;
    } else {
      let pos = lines.findIndex((l) => headIdx(l) > bpe);
      if (pos < 0) { while (lines.length && !lines[lines.length - 1].trim()) lines.pop(); if (lines.length) lines.push(""); lines.push(`BPE: ${line}`); }
      else lines.splice(pos, 0, `BPE: ${line}`, "");
    }
    return lines.join("\n");
    };
    if (window.toolEdit) toolEdit(apply); else note.text = apply(noteBody());
    renderNote(); scheduleSave();
    setStatus("pcStatus", "Summary added to the note, on the BPE line.");
  }

  // ---------- the chart image (SVG, exported as PNG)
  function chartSVG() {
    const W = 1240, H = 860, X0 = 120, COL = 68, GAP = 10, SW = COL / 3, K = 7.5;
    const xOf = (k) => X0 + k * COL + (k >= 8 ? GAP : 0);
    const col = (v) => (v >= 6 ? "#dc2626" : v >= 4 ? "#d97706" : "#3b82f6");
    const out = [];
    const txt = (x, y, s, o = {}) => out.push(`<text x="${x}" y="${y}" font-size="${o.size || 13}" font-weight="${o.w || 400}" fill="${o.fill || "#13233b"}" text-anchor="${o.a || "middle"}" font-family="Helvetica, Arial, sans-serif">${esc(String(s))}</text>`);
    out.push(`<rect width="${W}" height="${H}" fill="#ffffff"/>`);
    txt(30, 42, "6-point pocket chart", { size: 24, w: 700, a: "start", fill: "#0c2a57" });
    txt(W - 30, 34, [($("aPractice") && $("aPractice").value.trim()) || "", fmtDate($("aDate").value)].filter(Boolean).join("  ·  "), { size: 13, a: "end", fill: "#52637b" });
    txt(W - 30, 52, profile.notation === "fdi" ? "FDI notation" : "Palmer notation", { size: 12, a: "end", fill: "#7a8aa0" });
    const arch = (teeth, top, upper) => {
      // rows, from the top of the block: mobility, recession, PD numbers, bars, labels, bars, PD numbers, recession, (furcation in the middle rows)
      const R = upper
        ? { mob: top, recA: top + 22, pdA: top + 44, baseA: top + 150, lab: top + 168, baseB: top + 182, pdB: top + 292, recB: top + 314, furc: top + 336, A: "pdB", B: "pdL", rA: "recB", rB: "recL" }
        : { furc: top, recA: top + 22, pdA: top + 44, baseA: top + 150, lab: top + 168, baseB: top + 182, pdB: top + 292, recB: top + 314, mob: top + 336, A: "pdL", B: "pdB", rA: "recL", rB: "recB" };
      out.push(`<rect x="${X0 - 6}" y="${R.baseA - 96}" width="${xOf(15) + COL - X0 + 12}" height="${R.baseB + 96 - (R.baseA - 96)}" rx="10" fill="#f7f9fc"/>`);
      [2, 4, 6, 8, 10].forEach((mm) => {
        out.push(`<line x1="${X0}" x2="${xOf(15) + COL}" y1="${R.baseA - mm * K}" y2="${R.baseA - mm * K}" stroke="${mm === 4 ? "#f3c98b" : mm === 6 ? "#f5b5b0" : "#e3e9f1"}" stroke-width="1" ${mm === 4 || mm === 6 ? "" : 'stroke-dasharray="3 4"'}/>`);
        out.push(`<line x1="${X0}" x2="${xOf(15) + COL}" y1="${R.baseB + mm * K}" y2="${R.baseB + mm * K}" stroke="${mm === 4 ? "#f3c98b" : mm === 6 ? "#f5b5b0" : "#e3e9f1"}" stroke-width="1" ${mm === 4 || mm === 6 ? "" : 'stroke-dasharray="3 4"'}/>`);
      });
      txt(X0 - 14, R.baseA - 6 * K + 4, "6", { size: 10, a: "end", fill: "#dc2626" }); txt(X0 - 14, R.baseA - 4 * K + 4, "4", { size: 10, a: "end", fill: "#d97706" });
      txt(X0 - 14, R.baseB + 6 * K + 4, "6", { size: 10, a: "end", fill: "#dc2626" }); txt(X0 - 14, R.baseB + 4 * K + 4, "4", { size: 10, a: "end", fill: "#d97706" });
      const rowLab = (y, s) => txt(20, y, s, { size: 11.5, a: "start", fill: "#52637b", w: 600 });
      rowLab(R.mob, "Mobility"); rowLab(R.furc, "Furcation"); rowLab(R.recA, "Recession"); rowLab(R.pdA, upper ? "Buccal PD" : "Lingual PD");
      rowLab(R.pdB, upper ? "Palatal PD" : "Buccal PD"); rowLab(R.recB, "Recession"); rowLab(R.lab, upper ? "UPPER" : "LOWER");
      teeth.forEach((n, k) => {
        const t = T(n), x = xOf(k), cx = x + COL / 2;
        if (t.missing) { // blanked out: a space where the tooth would be, with a line across its depth and recession rows
          txt(cx, R.lab + 4, toothLabel(n), { size: 14, w: 700, fill: "#c3cdda" });
          [R.recA, R.pdA, R.pdB, R.recB].forEach((y) => out.push(`<line x1="${x + 6}" x2="${x + COL - 6}" y1="${y - 4}" y2="${y - 4}" stroke="#8ea0b8" stroke-width="2" stroke-linecap="round"/>`));
          return;
        }
        txt(cx, R.lab + 4, toothLabel(n), { size: 14, w: 700, fill: "#0c2a57" });
        if (t.mob && t.mob !== "0") txt(cx, R.mob, t.mob, { size: 13, w: 700, fill: "#7c3aed" });
        if (t.furc && t.furc !== "0" && isMolar(n)) txt(cx, R.furc, t.furc, { size: 13, w: 700, fill: "#0f766e" });
        const surf = (f, rf, base, dir, pdY, recY) => {
          displayIdx(n).forEach((i, j) => {
            const sx = x + j * SW + SW / 2, v = t[f][i], r = t[rf][i], bop = t["bop" + f.slice(2)][i];
            if (r !== null) txt(sx, recY, r, { size: 12, fill: "#7a8aa0" });
            if (v === null) return;
            const h = Math.max(2, v * K);
            out.push(`<rect x="${sx - SW / 2 + 4}" y="${dir < 0 ? base - h : base}" width="${SW - 8}" height="${h}" rx="3" fill="${col(v)}" opacity="${v >= 4 ? 0.95 : 0.55}"/>`);
            txt(sx, pdY, v, { size: 14, w: v >= 4 ? 700 : 500, fill: v >= 4 ? col(v) : "#13233b" });
            if (bop) out.push(`<circle cx="${sx}" cy="${pdY + (f === R.A ? -14 : 9)}" r="3.6" fill="#dc2626"/>`);
          });
        };
        surf(R.A, R.rA, R.baseA, -1, R.pdA, R.recA);
        surf(R.B, R.rB, R.baseB, 1, R.pdB, R.recB);
        if (k < 15) out.push(`<line x1="${x + COL}" x2="${x + COL}" y1="${R.baseA - 90}" y2="${R.baseB + 90}" stroke="#e3e9f1"/>`);
      });
      out.push(`<line x1="${xOf(8) - GAP / 2}" x2="${xOf(8) - GAP / 2}" y1="${R.recA - 16}" y2="${R.recB + 8}" stroke="#9fb3cc" stroke-width="1.5" stroke-dasharray="5 4"/>`);
    };
    arch(UPPER, 92, true);
    arch(LOWER, 468, false);
    const st = stats();
    txt(30, 830, `Sites charted ${st.sites}   ·   BOP ${st.bopPct}%   ·   PD ≥4 mm ${st.d4}   ·   PD ≥6 mm ${st.d6}${st.max ? `   ·   Deepest ${st.max} mm` : ""}`, { size: 14, w: 600, a: "start", fill: "#0c2a57" });
    const lx = W - 470;
    out.push(`<rect x="${lx}" y="${818}" width="12" height="12" rx="2" fill="#3b82f6" opacity=".55"/>`); txt(lx + 18, 829, "1–3 mm", { size: 12, a: "start", fill: "#52637b" });
    out.push(`<rect x="${lx + 80}" y="${818}" width="12" height="12" rx="2" fill="#d97706"/>`); txt(lx + 98, 829, "4–5 mm", { size: 12, a: "start", fill: "#52637b" });
    out.push(`<rect x="${lx + 160}" y="${818}" width="12" height="12" rx="2" fill="#dc2626"/>`); txt(lx + 178, 829, "6 mm+", { size: 12, a: "start", fill: "#52637b" });
    out.push(`<circle cx="${lx + 246}" cy="${824}" r="4" fill="#dc2626"/>`); txt(lx + 256, 829, "Bleeding on probing", { size: 12, a: "start", fill: "#52637b" });
    txt(W - 30, 850, "Prepared with dentomic", { size: 10, a: "end", fill: "#9aa8ba" });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Six-point pocket chart">${out.join("")}</svg>`;
  }
  async function pngBlob() {
    const svg = chartSVG();
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg); });
    const c = document.createElement("canvas"); c.width = 2480; c.height = 1720;
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((res) => c.toBlob(res, "image/png"));
  }

  // ---------- typing in the grid
  let pending = null; // a typed "1" waits briefly in case it's 10 to 15
  function focusKey(key) { const el = $("pcGrid").querySelector(`input[data-k="${key}"]`); if (el) { el.focus(); el.select(); } }
  function nextKey(key, back) {
    const seq = sequence(), i = seq.indexOf(key);
    if (i < 0) return null;
    return seq[back ? i - 1 : i + 1] || null;
  }
  function setVal(key, v) {
    const [n, f, i] = key.split("|"); T(+n)[f][+i] = num(v);
    const el = $("pcGrid").querySelector(`input[data-k="${key}"]`);
    if (el) { const val = T(+n)[f][+i]; el.value = val === null ? "" : val; el.classList.toggle("d4", f.startsWith("pd") && val !== null && val >= 4 && val < 6); el.classList.toggle("d6", f.startsWith("pd") && val !== null && val >= 6); }
    changed();
  }
  function toggleBop(key) {
    const [n, f, i] = key.split("|"); if (!f.startsWith("pd")) return;
    const arr = T(+n)["bop" + f.slice(2)]; arr[+i] = arr[+i] ? 0 : 1;
    const el = $("pcGrid").querySelector(`input[data-k="${key}"]`); if (el) el.classList.toggle("bop", !!arr[+i]);
    changed();
  }
  let saveT = null, previewT=null;
  function changed() { clearTimeout(previewT);previewT=setTimeout(refreshOutputs,180);clearTimeout(saveT);const owner=note;saveT=setTimeout(()=>{if(note===owner&&note&&!note.isExample&&!workspaceDeleting)scheduleSave();},400); }
  function commitPending(advance) {
    if (!pending) return; const p = pending; pending = null; clearTimeout(p.timer);
    if (advance && p.key.includes("|pd")) { const nk = nextKey(p.key); if (nk) focusKey(nk); }
  }
  $("pcGrid").addEventListener("keydown", (e) => {
    const el = e.target; if (!el.classList || !el.classList.contains("pcs")) return;
    const key = el.dataset.k, isPd = key.includes("|pd");
    if (/^[0-9]$/.test(e.key)) {
      e.preventDefault();
      if (pending && pending.key === key && pending.d === "1" && +e.key <= 5) { setVal(key, 10 + +e.key); pending && clearTimeout(pending.timer); pending = null; const nk = isPd ? nextKey(key) : null; if (nk) focusKey(nk); return; }
      commitPending(false);
      setVal(key, e.key);
      if (e.key === "1") { pending = { key, d: "1", timer: setTimeout(() => commitPending(true), 650) }; return; }
      if (isPd) { const nk = nextKey(key); if (nk) focusKey(nk); }
      else { const ins = [...$("pcGrid").querySelectorAll(`tr.${el.closest("tr").className} input.pcs:not(:disabled)`)], j = ins.indexOf(el); if (ins[j + 1]) { ins[j + 1].focus(); ins[j + 1].select(); } }
      return;
    }
    if (e.key === "b" || e.key === "B" || e.key === ".") { e.preventDefault(); toggleBop(key); return; }
    if (e.key === "Backspace" || e.key === "Delete") {
      e.preventDefault(); commitPending(false);
      if (el.value === "" && e.key === "Backspace" && isPd) { const pk = nextKey(key, true); if (pk) { focusKey(pk); setVal(pk, null); } }
      else setVal(key, null);
      return;
    }
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); commitPending(false); const nk = isPd ? nextKey(key, e.shiftKey) : null; if (nk) focusKey(nk); return; }
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault(); const ins = [...el.closest("tr").querySelectorAll("input.pcs:not(:disabled)")], j = ins.indexOf(el), t = ins[j + (e.key === "ArrowRight" ? 1 : -1)]; if (t) { t.focus(); t.select(); }
      return;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) e.preventDefault(); // nothing else belongs in a site
  });
  $("pcGrid").addEventListener("mousedown", (e) => {
    const el = e.target; if (!bleedMode || !el.classList || !el.classList.contains("pcs") || !el.dataset.k.includes("|pd")) return;
    e.preventDefault(); toggleBop(el.dataset.k);
  });
  $("pcGrid").addEventListener("focusin", (e) => { if (e.target.classList && e.target.classList.contains("pcs")) e.target.select(); });
  $("pcGrid").addEventListener("input", (e) => {
    const el = e.target;
    if (el.classList.contains("pct")) { const [n, f] = el.dataset.tk.split("|"); T(+n)[f] = el.value.trim().toUpperCase().slice(0, 3); changed(); }
    else if (el.classList.contains("pcs")) setVal(el.dataset.k, el.value.replace(/\D/g, "")); // pasted or dictated by the keyboard
  });
  $("pcGrid").addEventListener("click", (e) => {
    const b = e.target.closest("[data-miss]"); if (!b) return;
    const t = T(+b.dataset.miss); t.missing = !t.missing; render(); changed();
  });
  $("pcBleed").addEventListener("click", () => {
    bleedMode = !bleedMode; $("pcBleed").setAttribute("aria-pressed", String(bleedMode));
    $("pcBleed").textContent = bleedMode ? "Marking bleeding: click sites (on)" : "Mark bleeding by clicking";
    $("pcGrid").classList.toggle("bleedmode", bleedMode);
  });
  let clearArmed = null;
  $("pcClear").addEventListener("click", () => {
    const b = $("pcClear");
    if (!clearArmed) { b.textContent = "Press again to clear"; clearArmed = setTimeout(() => { clearArmed = null; b.textContent = "Clear chart"; }, 4000); return; }
    clearTimeout(clearArmed); clearArmed = null; b.textContent = "Clear chart";
    clearTimeout(saveT);clearTimeout(previewT);if(pending)clearTimeout(pending.timer);pending=null;liveOn=false;correctionKey=null;correctionPending=false;namedPending=null;$("pcHeard").textContent="…";$("pcLast").textContent="Nothing yet";precisionMessage("Only final live speech enters the chart.");chart = {}; cur = null; history = []; ctxTooth = null; pendingFlag = null; render(); changed(); setStatus("pcStatus", "Chart cleared.");
  });
  $("pcAddNote").addEventListener("click", addToNote);
  $("pcDownload").addEventListener("click", async () => {
    if (!downloads) { setStatus("pcStatus", "Downloads aren't available in this view. Use Copy image instead.", true); return; }
    try { setStatus("pcStatus", spin("Making the image…"), false, true); await downloads.save({ filename: `pocket-chart-${$("aDate").value || "today"}.png`, data: await pngBlob() }); setStatus("pcStatus", "Image saved. Add it to the patient's file in your practice software."); }
    catch (e) { setStatus("pcStatus", e && e.code === "declined" ? "Download cancelled." : "Couldn't make the image. Try again.", !(e && e.code === "declined")); }
  });
  $("pcCopy").addEventListener("click", async () => {
    try {
      if (!window.ClipboardItem || !navigator.clipboard || !navigator.clipboard.write) throw new Error("no clipboard");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": pngBlob() })]);
      setStatus("pcStatus", "Image copied. Paste it straight into the patient's file.");
    } catch (e) { setStatus("pcStatus", "This browser blocked copying images here. Use Download image instead.", true); }
  });

  // ---------- fill from the dictated transcript
  function buildPrompt(transcript) {
    return `From this dental appointment transcript, extract a six-point periodontal pocket chart exactly as the clinician dictated it.
- Use FDI tooth numbers as keys ("18" to "48"). Convert Palmer notation (UR6 = 16, UL6 = 26, LL6 = 36, LR6 = 46) and spoken names (upper right first molar = 16).
- Each tooth has three buccal sites and three palatal or lingual sites. Return each surface as [distal, middle, mesial].
- Three unnamed numbers for one tooth surface are in the order they were probed. Charting starts at UR8 distobuccal, and the usual sequence is upper buccal from UR8 to UL8, upper palatal from UL8 back to UR8, lower lingual from LR8 to LL8, and lower buccal from LL8 back to LR8. Work out which number is distal and which is mesial from the direction of travel. If the direction isn't clear, assume distal, middle, mesial and add a flag.
- When the clinician says a tooth is missing (for example "UR7 missing"), mark it missing, give it no depths, and give the numbers that follow to the next present tooth in the sequence, starting at its first site in the direction of travel (after "UR7 missing" on the upper buccal pass, the next three numbers are UR6 distal, middle, mesial). Skip missing teeth on every later pass too.
- "pdB"/"pdL": probing depths in mm (buccal, palatal or lingual). "recB"/"recL": recession in mm. "bopB"/"bopL": true where bleeding on probing was called at that site. "mobility": grade as said (for example "1"). "furcation": grade as said (for example "II"). "missing": true only if the clinician said the tooth is missing or extracted.
- Use null for anything not dictated. Never guess or fill gaps. Leave out teeth that weren't mentioned.
- If no pocket depths were dictated, return {"teeth": {}, "flags": []}.

Transcript:
"""
${transcript}
"""

Return only JSON: {"teeth": {"16": {"pdB": [number|null, number|null, number|null], "pdL": [..3], "recB": [..3], "recL": [..3], "bopB": [boolean, boolean, boolean], "bopL": [..3], "mobility": string|null, "furcation": string|null, "missing": boolean|null}}, "flags": [string]}`;
  }
  function merge(teeth) {
    let count = 0;
    Object.entries(teeth || {}).forEach(([k, v]) => {
      const n = +k; if (!UPPER.includes(n) && !LOWER.includes(n) || !v || typeof v !== "object") return;
      const t = T(n);
      ["pdB", "pdL", "recB", "recL"].forEach((f) => { if (Array.isArray(v[f])) v[f].slice(0, 3).forEach((x, i) => { const y = num(x); if (y !== null) { t[f][i] = y; count++; } }); });
      ["bopB", "bopL"].forEach((f) => { if (Array.isArray(v[f])) v[f].slice(0, 3).forEach((x, i) => { if (x === true) t[f][i] = 1; }); });
      if (v.mobility !== null && v.mobility !== undefined && String(v.mobility).trim()) t.mob = String(v.mobility).trim().slice(0, 3);
      if (v.furcation !== null && v.furcation !== undefined && String(v.furcation).trim()) t.furc = String(v.furcation).trim().toUpperCase().slice(0, 3);
      if (v.missing === true) t.missing = true;
    });
    return count;
  }
  let fillAbort = null;
  async function fillFromTranscript(auto) {
    const raw = $("transcript").value.trim();
    if (!raw) { if (!auto) setStatus("pcStatus", "There's no transcript yet. Record the appointment or paste it first.", true); return; }
    if (!sample) { if (!auto) setStatus("pcStatus", "AI filling isn't available in this view. Type the depths instead.", true); return; }
    fillAbort = new AbortController(); $("pcFill").disabled = true;
    setStatus("pcStatus", spin("Reading the depths from the transcript…"), false, true);
    try {
      const out = await askJSON(buildPrompt(redact(raw).text), (typeof useModel === "function" ? useModel("perio", { signal: fillAbort.signal }) : { signal: fillAbort.signal, modelTier: "default", effort: "low" }));
      const got = merge(out && out.teeth);
      render(); changed();
      const flags = (Array.isArray(out && out.flags) ? out.flags : []).filter((x) => typeof x === "string").slice(0, 4);
      setStatus("pcStatus", got ? `Filled ${got} values from the transcript. Check them against your charting before exporting.${flags.length ? " " + flags.join(" ") : ""}` : "No pocket depths were found in the transcript.");
      if (got && auto) $("tab-perio").classList.add("hasnew");
    } catch (e) { setStatus("pcStatus", aiErrorMessage(e, fillAbort.signal)[0], true); }
    finally { $("pcFill").disabled = false; fillAbort = null; }
  }
  $("pcFill").addEventListener("click", () => fillFromTranscript(false));

  // ---------- live voice charting
  // While voice charting is on, each finished phrase from the appointment recording is read here, in the browser,
  // with no AI call: numbers fill the highlighted site and the highlight moves on in charting order, and tooth names,
  // surfaces and a few short commands move it or mark bleeding, missing teeth, mobility, furcation and recession.
  // The words also stay in the appointment transcript as usual.
  let liveOn = false, ctxTooth = null, history = [], pendingFlag = null;
  let precisionHold=false, correctionKey=null, correctionPending=false, namedPending=null;
  function precisionMessage(text,hold=false){precisionHold=hold;$("pcPrecisionStatus").textContent=text;$("pcPrecisionStatus").dataset.paused=String(hold);$("pcRepeat").hidden=!hold;}
  $("pcRepeat").onclick=()=>{namedPending=null;correctionKey=null;correctionPending=false;precisionMessage("Ready. Repeat the measurements from the highlighted site.");}; // pendingFlag: a tooth awaiting a furcation or mobility grade
  const W2N = { zero: 0, nil: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
  const BETWEEN_NUM = { to: 2, too: 2, for: 4, fore: 4, ate: 8, won: 1 }; // homophones, only between two numbers
  const QUAD = { ur: 1, ul: 2, ll: 3, lr: 4 };
  const SURF = { buccal: "B", buckle: "B", buccally: "B", labial: "B", facial: "B", palatal: "L", palatial: "L", palatally: "L", lingual: "L", lingually: "L" };
  const NOT_DEPTH_AFTER = new Set(["year", "years", "month", "months", "week", "weeks", "day", "days", "hour", "hours", "minute", "minutes", "times", "am", "pm", "percent", "pounds", "oclock"]);
  const ROMAN = { i: "I", ii: "II", iii: "III", "1": "I", "2": "II", "3": "III", one: "I", two: "II", three: "III", "0": "0", zero: "0" };
  const FILLER_VALUE = new Set(["grade", "class", "degree", "of", "is", "a", "at", "about", "type", "mm", "millimetre", "millimetres", "millimeter", "millimeters", "on", "in", "it", "its", "has", "the", "that", "this", "there"]);
  // "that 9", "the 9": the number points at a site already charted, so it must never be entered as a new depth.
  const DEICTIC = new Set(["that", "this", "the", "there", "those", "them"]);
  // Words that belong in charting. A phrase with NOISE_LIMIT or more words outside this vocabulary is treated as
  // conversation and nothing in it is charted.
  const CHART_WORDS = new Set(["upper", "lower", "right", "left", "tooth", "teeth", "central", "lateral", "canine", "cuspid", "wisdom", "incisor", "first", "second", "third", "molar", "molars", "premolar", "premolars", "bicuspid", "bicuspids", "mesial", "mesially", "distal", "distally", "mid", "middle", "centre", "center", "bleeding", "bleed", "bleeds", "bop", "blood", "probing", "missing", "extracted", "absent", "mobility", "mobile", "furcation", "recession", "grade", "class", "degree", "skip", "next", "site", "sites", "point", "points", "undo", "correction", "scratch", "oops", "go", "back", "chart", "charting", "complete", "completed", "done", "finished", "over", "all", "everywhere", "no", "not", "and", "both", "ppc", "pt", "bpe", "basic", "periodontal", "examination", "exam", "score", "scores", "was", "star", "asterisk", "to", "too", "for", "fore", "ate", "won", "st", "nd", "rd"]);
  const NOISE_LIMIT = 3;

  function tokenize(text) {
    const raw = String(text || "").toLowerCase().replace(/['’]/g, "").replace(/([a-z])(\d)/g, "$1 $2").replace(/(\d)([a-z])/g, "$1 $2").split(/[^a-z0-9]+/).filter(Boolean);
    const out = [];
    for (let i = 0; i < raw.length; i++) { // 1st, 2nd, 3rd → words, so "first molar" isn't read as tooth 1
      const w = raw[i], nx = raw[i + 1];
      if (/^[123]$/.test(w) && ((w === "1" && nx === "st") || (w === "2" && nx === "nd") || (w === "3" && nx === "rd"))) { out.push(["", "first", "second", "third"][+w]); i++; continue; }
      out.push(w);
    }
    for (let i = 0; i < out.length - 1; i++) if ((out[i] === "u" || out[i] === "l") && (out[i + 1] === "r" || out[i + 1] === "l")) out.splice(i, 2, out[i] + out[i + 1]);
    // after a quadrant, "UR634" means tooth 6 then depths 3 and 4
    for (let i = 0; i < out.length; i++) {
      const isQuad = QUAD[out[i]] || ((out[i] === "right" || out[i] === "left") && (out[i - 1] === "upper" || out[i - 1] === "lower"));
      if (isQuad && /^\d{2,}$/.test(out[i + 1] || "")) out.splice(i + 1, 1, out[i + 1][0], out[i + 1].slice(1));
    }
    return out;
  }
  const digits = (w) => /^\d+$/.test(w);
  const isNumWord = (w) => w !== undefined && (digits(w) || Object.hasOwn(W2N,w));
  // In active precision charting, a numeric-only utterance is a depth sequence. Speechmatics
  // frequently spells a spoken four as "for" or "fore", including at final-phrase boundaries.
  // Do not apply this substitution to consultation prose or ambiguous mixed commands.
  const isFourHomophone = w => w === "for" || w === "fore";
  const isPotentialNumWord = w => isNumWord(w) || isFourHomophone(w);
  function precisionTokens(text) {
    const tk = tokenize(text);
    if (tk.length && tk.every(isPotentialNumWord)) return tk.map(w => isFourHomophone(w) ? "four" : w);
    return tk;
  }
  // A spoken number becomes one or more depths. "534" is three sites; 10 to 12 stay as one value.
  function depthsOf(w) {
    if (W2N[w] !== undefined) return [W2N[w]];
    if (!digits(w) || w.length > 6) return null;
    if (w.length === 1 || (w.length === 2 && +w >= 10 && +w <= 12)) return [+w];
    return w.split("").map(Number);
  }
  const keyParts = (k) => { const [n, f, i] = k.split("|"); return { n: +n, s: f.slice(2), i: +i }; };
  const surfName = (n, s) => (s === "B" ? "buccal" : isUpper(n) ? "palatal" : "lingual");
  const keysFor = (n, s) => sequence().filter((k) => k.startsWith(`${n}|pd${s}|`));
  function firstEmpty() { const seq = sequence(); return seq.find((k) => { const p = keyParts(k); return T(p.n)["pd" + p.s][p.i] === null; }) || seq[0] || null; }
  function validCur() { if (cur && !sequence().includes(cur)) cur = null; return cur; }
  function moveTo(n, s) {
    if (T(n).missing) T(n).missing = false; // charting it, so it's present
    if (!s) { const c = validCur(); s = c && isUpper(keyParts(c).n) === isUpper(n) ? keyParts(c).s : (isUpper(n) ? "B" : "L"); }
    const k = keysFor(n, s)[0]; if (k) cur = k;
    ctxTooth = n;
  }
  function afterTooth(n, s) { // the first site after this tooth's surface in charting order
    const seq = sequence(); let last = -1;
    seq.forEach((k, j) => { if (k.startsWith(`${n}|pd${s}|`)) last = j; });
    return last >= 0 ? seq[last + 1] || null : null;
  }

  // Reads one finished phrase and applies it to the chart. Returns a short description of what changed.
  function applySpeech(text, strict=false) {
    const tk = strict ? precisionTokens(text) : tokenize(text), log = [], flash = [];
    // A correction must not erase an unrelated reading before the replacement target is known.
    // A complete named surface is an atomic replacement, in the existing charting order.
    if (strict) {
      let i=0; const correctionWords=new Set(["correction","correct","redo","repeat","replace"]);
      const correcting=correctionWords.has(tk[0]); if(correcting)i++;
      if(correcting){
        namedPending=null;correctionPending=true;correctionKey=[...history].reverse().find(h=>h.key)?.key||null;
        if(i===tk.length){precisionMessage(correctionKey?"Correction ready. Say a tooth and three readings, or one replacement for the last site.":"Say the tooth, surface and three replacement readings.");return;}
      }
      let q=QUAD[tk[i]], n=null;
      if(q){i++;} else if((tk[i]==="upper"||tk[i]==="lower")&&/^(right|left)$/.test(tk[i+1]||"")){q=tk[i]==="upper"?(tk[i+1]==="right"?1:2):(tk[i+1]==="right"?4:3);i+=2;}
      if(q){const w=tk[i++],t=digits(w)?Number(w):W2N[w]??BETWEEN_NUM[w];if(t>=1&&t<=8)n=q*10+t;}
      else if(tk[i]==="tooth"&&/^[1-4][1-8]$/.test(tk[i+1]||"")){n=+tk[i+1];i+=2;}
      let surface=SURF[tk[i]];if(surface)i++;
      const rest=tk.slice(i).map(w=>isFourHomophone(w)?"four":w);
      let vals=rest.length&&rest.every(isNumWord)?rest.flatMap(w=>depthsOf(w)||[NaN]):[];
      // Recognition may split a tooth name and its readings across several final messages.
      if(!n && namedPending && !correcting && rest.length && rest.every(isNumWord)){
        n=namedPending.n;surface=surface||namedPending.surface;vals=[...namedPending.vals,...vals];
      }else if(!n && namedPending && !correcting && surface && !rest.length){
        namedPending.surface=surface;precisionMessage("Now say three replacement depths.");return;
      }else if(n){namedPending=null;}
      if(n && rest.every(isNumWord)){
        if(vals.length>3 || vals.some(v=>!Number.isInteger(v)||v<0||v>20)){namedPending=null;precisionMessage("Say the named tooth and exactly three separate depths (or three digits). Nothing changed.",true);return;}
        if(T(n).missing){precisionMessage("This tooth is marked missing. Confirm it is present manually before replacing depths.",true);return;}
        const oldCur=validCur(), current=oldCur?keyParts(oldCur):null;
        const filled=["B","L"].filter(f=>T(n)["pd"+f].some(v=>v!==null));
        if(!surface){
          if(filled.length===1&&(correctionPending||!current||isUpper(current.n)!==isUpper(n)||current.s===filled[0]))surface=filled[0];
          else if(filled.length===2||filled.length===1){namedPending=null;precisionMessage("Specify buccal or palatal/lingual for this tooth, then three depths. Nothing changed.",true);return;}
          else if(current&&isUpper(current.n)===isUpper(n))surface=current.s;
          else {namedPending=null;precisionMessage("Say the tooth, surface and three depths.",true);return;}
        }
        if(vals.length<3){namedPending={n,surface,vals};correctionPending=false;correctionKey=null;precisionMessage(`${toothLabel(n)} ${surfName(n,surface)}: ${vals.length}/3 depths heard. Say the remaining depths.`);return;}
        const ks=keysFor(n,surface);if(ks.length!==3)return;
        const replacing=ks.some(k=>{const p=keyParts(k);return T(n)["pd"+surface][p.i]!==null;});
        ks.forEach((k,j)=>{const p=keyParts(k);history.push({key:k,prev:T(n)["pd"+surface][p.i]});T(n)["pd"+surface][p.i]=vals[j];});
        if(history.length>200)history.splice(0,history.length-200);
        // Correcting an older surface should not move the ongoing charting cursor.
        cur=replacing&&(!current||current.n!==n||current.s!==surface)?oldCur:afterTooth(n,surface);ctxTooth=n;pendingFlag=null;correctionKey=null;correctionPending=false;namedPending=null;
        precisionMessage("Readings updated. Check the highlighted next site.");render();changed();markCursor(true);
        $("pcLast").textContent=`${toothLabel(n)} ${surfName(n,surface)} ${replacing?"corrected":"entered"}: ${vals.join(" ")}`;return;
      }
      if(correctionPending && rest.length && rest.every(isNumWord)){
        if(!correctionKey){precisionMessage("Name the tooth, surface and three depths. No prior voice reading to replace.",true);return;}
        const v=rest.flatMap(w=>depthsOf(w)||[NaN]);
        if(v.length!==1||!Number.isInteger(v[0])||v[0]<0||v[0]>20){precisionMessage("Say one replacement depth, or name the tooth and three depths.",true);return;}
        const k=correctionKey,p=keyParts(k);history.push({key:k,prev:T(p.n)["pd"+p.s][p.i]});T(p.n)["pd"+p.s][p.i]=v[0];correctionKey=null;correctionPending=false;
        precisionMessage("Last reading corrected. Check the next site.");render();changed();markCursor(true);$("pcLast").textContent=`${toothLabel(p.n)} ${siteName(p.n,p.s,p.i)} corrected: ${v[0]}`;return;
      }
      if(correcting||correctionPending||namedPending){precisionMessage("Say the tooth, surface and three replacement readings. Nothing changed.",true);return;}
    }
    const pureDepth=tk.length>0&&tk.every(w=>isNumWord(w));
    if(strict&&!pureDepth&&tk.some(isFourHomophone)){precisionMessage("Possible four mixed with a command or conversation. Nothing entered; repeat the measurements separately.",true);return;}
    if(strict&&pureDepth&&tk.some(w=>digits(w)&&w.length===2&&+w>12)){precisionMessage("Ambiguous number sequence. Check the highlighted site and repeat separate depths.",true);return;}
    const beforeMissing = strict ? Object.values(chart).filter(t=>t.missing).length : null;
    let group = null, lastRef = -99, acted = false, depthSince = false, blocked = false; // depthSince: depths given since the last tooth name. blocked: a command in this phrase couldn't be placed, so later numbers are not charted
    const pushGroup = () => { if (group) log.push(`${group.label}: ${group.vals.join(" ")}`); group = null; };
    const say = (s) => { pushGroup(); log.push(s); };
    const refTooth = (i) => (i - lastRef <= 4 ? ctxTooth : null);
    // A tooth flagged for a grade keeps that claim until the grade arrives or another tooth is named.
    const flagTarget = (kind) => (pendingFlag && pendingFlag.kind === kind ? pendingFlag.n : null);
    const lastKey = () => { for (let h = history.length - 1; h >= 0; h--) if (history[h].key) return history[h].key; return null; };
    // "that 9" → the most recent site charted with that value, so a flag lands there instead of charting a new 9.
    const refByValue = (v) => { for (let h = history.length - 1; h >= 0; h--) { const k = history[h].key; if (!k) continue; const p = keyParts(k); if (T(p.n)["pd" + p.s][p.i] === v) return k; } return null; };
    const readRef = (i) => { // "on that 9", "the 9" → { key, next } or null
      let j = i, seen = false;
      while (j < tk.length && (DEICTIC.has(tk[j]) || FILLER_VALUE.has(tk[j]))) { if (DEICTIC.has(tk[j])) seen = true; j++; }
      if (!seen || !isNumWord(tk[j])) return null;
      const key = refByValue(digits(tk[j]) ? +tk[j] : W2N[tk[j]]);
      return key ? { key, next: j + 1 } : null;
    };
    const targetTooth = (i) => refTooth(i) || (lastKey() ? keyParts(lastKey()).n : null) || (validCur() ? keyParts(cur).n : null);
    const readTooth = (i) => { // a tooth name starting at token i → [fdi, tokens used] or null
      const w = tk[i];
      let q = QUAD[w], used = 1;
      if (!q && (w === "upper" || w === "lower") && (tk[i + 1] === "right" || tk[i + 1] === "left")) { q = w === "upper" ? (tk[i + 1] === "right" ? 1 : 2) : (tk[i + 1] === "right" ? 4 : 3); used = 2; }
      if (q) {
        const a = tk[i + used], b = tk[i + used + 1];
        let t = null, more = 1;
        if (a !== undefined && digits(a) && a.length === 1) t = +a;
        else if (W2N[a] !== undefined) t = W2N[a];
        else if (BETWEEN_NUM[a] !== undefined) t = BETWEEN_NUM[a]; // "upper right ate" → UR8, "upper left won" → UL1
        else if (a === "central") { t = 1; if (b === "incisor") more = 2; }
        else if (a === "lateral") { t = 2; if (b === "incisor") more = 2; }
        else if (a === "canine" || a === "cuspid") t = 3;
        else if (a === "wisdom") { t = 8; if (b === "tooth") more = 2; }
        else if ((a === "first" || a === "second" || a === "third") && /^(premolar|bicuspid|molar)s?$/.test(b || "")) { t = /molar/.test(b) && !/pre/.test(b) ? { first: 6, second: 7, third: 8 }[a] : { first: 4, second: 5 }[a] || null; more = 2; }
        if (t >= 1 && t <= 8) return [q * 10 + t, used + more];
        return null;
      }
      if (w === "tooth") { // FDI: "tooth 36" or "tooth 3 6"
        const a = tk[i + 1], b = tk[i + 2];
        if (a && /^[1-4][1-8]$/.test(a)) return [+a, 2];
        if (a && b && /^[1-4]$/.test(a) && /^[1-8]$/.test(b)) return [+(a + b), 3];
      }
      return null;
    };
    const readValue = (i, map) => { // skip "grade", "class"… then read one value
      let j = i; while (j < tk.length && FILLER_VALUE.has(tk[j])) j++;
      const v = tk[j]; if (v === undefined) return null;
      const out = map ? map[v] : (digits(v) && v.length === 1 ? v : W2N[v] !== undefined && W2N[v] <= 4 ? String(W2N[v]) : undefined);
      return out === undefined ? null : [out, j - i + 1];
    };
    const setMob = (n, v) => { T(n).mob = v; say(`${toothLabel(n)} mobility ${v}`); };
    const setFurc = (n, v) => { if (!isMolar(n)) { say(`Furcation not charted on ${toothLabel(n)}`); return; } T(n).furc = v; say(`${toothLabel(n)} furcation ${v}`); };

    // The microphone hears the whole appointment, not only the charting. A phrase carrying several ordinary words is
    // conversation, so nothing in it is charted: otherwise "she's 54" arrives in the chart as a 5 and a 4.
    const noise = tk.filter((x) => !isNumWord(x) && !CHART_WORDS.has(x) && !SURF[x] && !QUAD[x] && ROMAN[x] === undefined).length;
    if (noise >= (strict?1:NOISE_LIMIT)) { if(strict&&tk.some(isPotentialNumWord))precisionMessage("Speech mixed with conversation. Nothing entered; check the next site and repeat.",true); return; }
    if(strict&&tk.some(w=>NOT_DEPTH_AFTER.has(w))){precisionMessage("Possible non-charting number. Nothing entered; repeat if needed.",true);return;}
    // A tooth state dictated with numbers but no tooth this parser recognises is never applied anywhere. Blanking the
    // wrong tooth loses charting, so the phrase is dropped whole and the clinician is asked to repeat it.
    if (tk.some((x) => /^(missing|extracted|absent)$/.test(x)) && tk.some((x) => depthsOf(x))) {
      let named = false; for (let j = 0; j < tk.length; j++) if (readTooth(j)) { named = true; break; }
      if (!named) { $("pcLast").textContent = "Didn’t catch the tooth — say it again, for example “UR8 missing”."; return; }
    }

    for (let i = 0; i < tk.length; i++) {
      const w = tk[i], prev = tk[i - 1], next = tk[i + 1];
      // tooth names
      const tooth = readTooth(i);
      if (tooth) { moveTo(tooth[0]); acted = true; depthSince = false; blocked = false; pendingFlag = null; lastRef = i + tooth[1] - 1; i += tooth[1] - 1; pushGroup(); continue; }
      // surfaces
      if (SURF[w]) {
        const s = SURF[w], c = validCur();
        if (!c || keyParts(c).s !== s) { const n = refTooth(i) || ctxTooth || (c ? keyParts(c).n : null); if (n) moveTo(n, s); }
        acted = true; pushGroup(); continue;
      }
      // "grade 2 mobility", "class II furcation"
      if ((w === "grade" || w === "class" || w === "degree") && next !== undefined) {
        const kind = tk[i + 2];
        if (/^mobil/.test(kind || "")) { const v = readValue(i + 1); const n = targetTooth(i); if (v && n) setMob(n, v[0]); i += 2; continue; }
        if (/^furcat/.test(kind || "")) { const v = ROMAN[next]; const n = targetTooth(i); if (v && n) setFurc(n, v); i += 2; continue; }
        if (isNumWord(next) || ROMAN[next]) { i += 1; continue; } // a grade on its own isn't a depth
        continue;
      }
      if (/^mobil/.test(w)) {
        const ref = readRef(i + 1), at = ref ? ref.next : i + 1;
        const n = ref ? keyParts(ref.key).n : (refTooth(i) || flagTarget("mob") || targetTooth(i)), v = readValue(at);
        if (v && n) { pendingFlag = null; setMob(n, v[0]); i = at + v[1] - 1; continue; }
        if (n) pendingFlag = { n, kind: "mob" };
        say(n ? `${toothLabel(n)} mobility — say the grade` : "Say the tooth, then mobility and the grade.");
        blocked = true; i = at - 1; continue;
      }
      if (/^furcat/.test(w)) {
        // "furcation on that 9": the 9 names a site already charted, so it points at a tooth and is not a depth.
        const ref = readRef(i + 1), at = ref ? ref.next : i + 1;
        const n = ref ? keyParts(ref.key).n : (refTooth(i) || flagTarget("furc") || targetTooth(i)), v = readValue(at, ROMAN);
        if (v && n) { pendingFlag = null; setFurc(n, v[0]); i = at + v[1] - 1; continue; }
        if (n && !isMolar(n)) say(`Furcation not charted on ${toothLabel(n)}`);
        else if (n) { pendingFlag = { n, kind: "furc" }; T(n).furc = T(n).furc || "?"; say(`${toothLabel(n)} furcation — say the grade`); }
        else say("Say the tooth, then furcation and the grade.");
        blocked = true; i = at - 1; continue;
      }
      // recession: up to three values for the surface just charted
      if (/^recess/.test(w)) {
        if (prev === "no") continue;
        let j = i + 1; while (j < tk.length && FILLER_VALUE.has(tk[j])) j++;
        const vals = [];
        while (j < tk.length && vals.length < 3 && depthsOf(tk[j])) { vals.push(...depthsOf(tk[j])); j++; }
        const lk = lastKey(), base = refTooth(i) ? { n: ctxTooth, s: validCur() ? keyParts(cur).s : "B" } : lk ? keyParts(lk) : validCur() ? keyParts(cur) : null;
        if (vals.length && base) {
          const ks = keysFor(base.n, base.s).map((k) => keyParts(k).i);
          const idx = vals.length === 1 ? [1] : ks.slice(0, vals.length);
          idx.forEach((ix, m) => { T(base.n)["rec" + base.s][ix] = num(vals[m]); });
          say(`${toothLabel(base.n)} ${surfName(base.n, base.s)} recession ${vals.slice(0, 3).join(" ")}`);
        }
        i = j - 1; continue;
      }
      // bleeding on the site just charted, or on named sites of that surface
      if (/^(bleed|bleeding|bleeds|bop|blood)$/.test(w)) {
        if (prev === "no" || prev === "not") continue;
        const lk = lastKey(); let j = i + 1; const sites = new Set();
        while (j < tk.length) {
          const x = tk[j];
          if (/^mesi/.test(x)) sites.add(2); else if (/^dist/.test(x)) sites.add(0); else if (/^(mid|middle|centre|center|central)$/.test(x)) sites.add(1);
          else if (x === "all" || x === "everywhere") [0, 1, 2].forEach((s) => sites.add(s));
          else if (!/^(on|probing|at|and|the|both|site|sites|point|points|of)$/.test(x)) break;
          j++;
        }
        const base = lk ? keyParts(lk) : null;
        if (base) {
          const list = sites.size ? [...sites] : [base.i];
          list.forEach((ix) => { T(base.n)["bop" + base.s][ix] = 1; flash.push(`${base.n}|pd${base.s}|${ix}`); });
          say(`bleeding ${list.map((ix) => siteName(base.n, base.s, ix)).join(", ")} ${toothLabel(base.n)}`);
        }
        i = j - 1; continue;
      }
      // missing tooth
      if (/^(missing|extracted|absent)$/.test(w)) {
        // "UR7 missing" (tooth just said), "missing UR7" (tooth said next), or "missing" for the highlighted tooth
        let n = depthSince ? null : refTooth(i); // "UR8 3 2 3 missing" means the next tooth, not UR8
        if (!n) { const after = readTooth(i + 1); if (after) { n = after[0]; ctxTooth = n; lastRef = i + after[1]; i += after[1]; } }
        // The cursor is trusted as the target only when no depths were dictated in this phrase. Once numbers have been
        // charted the cursor has moved on, and using it blanks a tooth the clinician never named.
        if (!n && !depthSince && validCur()) n = keyParts(cur).n;
        if (!n) { say("Say which tooth is missing, for example “UR8 missing”."); blocked = true; continue; }
        if (!validCur() || keyParts(cur).n !== n) moveTo(n); // put the highlight on it, so charting carries on from the next tooth
        acted = true;
        if (validCur() && keyParts(cur).n === n) cur = afterTooth(n, keyParts(cur).s);
        history.push({ key: null, miss: n, prev: T(n).missing }); if (history.length > 200) history.shift();
        T(n).missing = true; say(`${toothLabel(n)} missing`);
        continue;
      }
      // moving on without a value
      if (w === "skip" || (w === "next" && next === "tooth")) {
        const c = validCur();
        if (c) { const p = keyParts(c); if (next === "tooth" || next === "teeth") { cur = afterTooth(p.n, p.s); i++; } else { cur = nextKey(c); if (next === "site") i++; } }
        acted = true; pushGroup(); continue;
      }
      // take back the last number
      if (/^(undo|correction|scratch|oops)$/.test(w) || (w === "go" && next === "back")) {
        const h = history.pop();
        if (h && h.miss) { T(h.miss).missing = h.prev; moveTo(h.miss); say(`${toothLabel(h.miss)} back in the chart`); }
        else if (h) { const p = keyParts(h.key); T(p.n)["pd" + p.s][p.i] = h.prev; cur = h.key; flash.push(h.key); say(`removed ${toothLabel(p.n)} ${siteName(p.n, p.s, p.i)}`); }
        if (w === "go") i++;
        if (w === "scratch" && next === "that") i++;
        continue;
      }
      // not depths: "six-point chart", "6PPC", and BPE scores
      if (isNumWord(w) && /^(point|points|ppc|pt)$/.test(next || "")) { i++; continue; }
      if (w === "bpe" || (w === "basic" && next === "periodontal")) { let j = i + 1; while (j < tk.length && (isNumWord(tk[j]) || /^(star|asterisk|periodontal|examination|exam|score|scores|is|of|was)$/.test(tk[j]))) j++; i = j - 1; continue; }
      // depths
      let vals = depthsOf(w);
      if (!vals && BETWEEN_NUM[w] !== undefined && isNumWord(prev) && isNumWord(next)) vals = [BETWEEN_NUM[w]];
      if (vals) {
        if (NOT_DEPTH_AFTER.has(next || "")) { i++; continue; } // "2 weeks", "3 times"
        if (blocked) { say(`Not charted: “${w}”. Say the tooth, then the depths.`); continue; } // a command in this phrase didn't land, so this number is not a depth
        for (const v of vals) {
          if (!validCur()) { if (!history.length) cur = firstEmpty(); if (!cur) break; }
          const p = keyParts(cur), t = T(p.n);
          history.push({ key: cur, prev: t["pd" + p.s][p.i] }); if (history.length > 200) history.shift();
          t["pd" + p.s][p.i] = num(v); flash.push(cur); ctxTooth = p.n; depthSince = true;
          const label = `${toothLabel(p.n)} ${surfName(p.n, p.s)}`;
          if (!group || group.label !== label) { pushGroup(); group = { label, vals: [] }; }
          group.vals.push(num(v));
          cur = nextKey(cur);
        }
        continue;
      }
      // "chart done" and similar end voice charting
      if ((w === "charting" || w === "chart") && /^(complete|completed|done|finished|over)$/.test(next || "")) { pushGroup(); liveFinish("voice"); i++; continue; }
    }
    pushGroup();
    if (!log.length && !acted) return;
    // Pure depth updates do not rebuild the table; keep the cursor and focus stable.
    if(strict&&pureDepth&&beforeMissing===Object.values(chart).filter(t=>t.missing).length){for(const k of flash){const q=keyParts(k),v=T(q.n)["pd"+q.s][q.i],e=$("pcGrid").querySelector(`input[data-k="${k}"]`);if(e){e.value=v===null?"":String(v);e.classList.toggle("d4",v!==null&&v>=4&&v<6);e.classList.toggle("d6",v!==null&&v>=6);}}changed();}
    else { render(); if(previewT)clearTimeout(previewT);clearTimeout(saveT);const owner=note;saveT=setTimeout(()=>{if(note===owner&&note&&!note.isExample&&!workspaceDeleting)scheduleSave();},400); }
    flash.forEach((k) => { const el = $("pcGrid").querySelector(`input[data-k="${k}"]`); if (el) { el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash"); } });
    markCursor(true);
    if (log.length) $("pcLast").textContent = log.join(" · ");
  }

  // ---------- the cursor (highlighted next site)
  function markCursor(scroll) {
    $("pcGrid").querySelectorAll("input.pccur").forEach((el) => el.classList.remove("pccur"));
    validCur();
    const el = cur && $("pcGrid").querySelector(`input[data-k="${cur}"]`);
    if (el && (liveOn || document.activeElement !== el)) el.classList.add("pccur");
    if (el && scroll && liveOn) { const wrap = el.closest(".pcwrap"), r = el.getBoundingClientRect(), wr = wrap.getBoundingClientRect(); if (r.left < wr.left + 80 || r.right > wr.right - 80) wrap.scrollLeft += r.left - wr.left - wr.width / 2; }
    if (cur) { const p = keyParts(cur); $("pcNext").textContent = `${toothLabel(p.n)} ${siteName(p.n, p.s, p.i)} (${surfName(p.n, p.s)})`; }
    else $("pcNext").textContent = hasData() ? "End of chart" : "UR8 DB";
  }
  $("pcGrid").addEventListener("focusin", (e) => { const k = e.target.dataset && e.target.dataset.k; if (k && k.includes("|pd")) { cur = k; ctxTooth = keyParts(k).n; markCursor(); } });

  // ---------- the voice charting bar
  const recLive = () => ["recording", "starting"].includes(rec.state);
  function liveUI() {
    const st = rec.state;
    if (liveOn && !recLive() && !["paused", "pausing"].includes(st)) { liveOn = false; if (dict && typeof dict.setLive === "function") dict.setLive(false); setStatus("pcStatus", ["stopping", "stopped"].includes(st) ? "Voice charting ended because the recording stopped." : "Voice charting didn't start. See the message in the recording bar above."); }
    const on = liveOn && recLive(), paused = liveOn && ["paused", "pausing"].includes(st);
    $("pcLive").classList.toggle("live", on);
    $("pcRecDot").className = "recdot" + (on ? " on" : paused ? " paused" : "");
    $("pcRecLabel").textContent = on ? "Voice charting: listening" : paused ? "Voice charting paused" : recLive() ? "Recording (voice charting off)" : "Voice charting off";
    const S = $("pcLiveStart"), P = $("pcLivePause"), D = $("pcLiveDone");
    S.hidden = on; S.textContent = paused ? "Resume" : "Start voice charting";
    S.disabled = !dict || rec.blocked || ["checking", "unavailable", "blocked", "stopping", "pausing"].includes(st);
    S.title = !dict ? "Recording isn't available in this browser" : "";
    P.hidden = !on; D.hidden = !(on || paused);
    $("pcLiveInfo").hidden = !(on || paused);
    $("pcRecTime").textContent = fmtClock(recElapsed());
    $("tab-perio").classList.toggle("livetab", on);
    markCursor();
  }
  function liveStart() {
    if (!dict) { setStatus("pcStatus", "Recording isn't available in this browser. Use Chrome on a computer, or type the depths.", true); return; }
    if(workspaceDeleting)return;
    liveOn = true;correctionKey=null;correctionPending=false;namedPending=null;precisionMessage("Listening for final live measurements. Speak in short groups and check the next site.");
    if (typeof dict.setLive === "function") dict.setLive(true);
    if (!validCur()) cur = firstEmpty();
    $("pcHeard").textContent = "…"; if (!history.length) $("pcLast").textContent = "Nothing yet";
    setStatus("pcStatus", "");
    if (!recLive()) recStartOrResume();
    liveUI();
  }
  function liveFinish(how) {
    liveOn = false;correctionKey=null;correctionPending=false;namedPending=null;precisionMessage("Voice charting finished. Review all measurements.");
    if (dict && typeof dict.setLive === "function") dict.setLive(false);
    setStatus("pcStatus", "Voice charting finished. " + (recLive() ? "The appointment is still recording. Press Stop in the recording bar when it ends." : "") + (hasData() ? " Check the chart before exporting." : ""));
    liveUI();
  }
  $("pcLiveStart").addEventListener("click", liveStart);
  $("pcLivePause").addEventListener("click", () => {recPause();});
  $("pcLiveDone").addEventListener("click", () => liveFinish("button"));
  setInterval(() => { if (liveOn && recLive()) $("pcRecTime").textContent = fmtClock(recElapsed()); }, 1000);
  window.perioRecState = () => liveUI();
  window.perioHeard = (text) => { if (liveOn && text) $("pcHeard").textContent = String(text).slice(-90); };
  window.perioConnectionLost=()=>{if(!liveOn)return;liveOn=false;precisionMessage("Live connection lost. Chart entry paused; no delayed words will enter the chart.",true);liveUI();setStatus("pcStatus","Live connection lost. Check the chart, then restart voice charting or type the depths.",true);};
  window.perioLive = (text,confidence) => {
    if (!liveOn || !text || !recLive() || workspaceDeleting) return;
    const tk=precisionTokens(text);
    if(tk.some(isPotentialNumWord)&&(!Number.isFinite(confidence)||confidence<0.65)){namedPending=null;correctionKey=null;correctionPending=false;precisionMessage("Speech confidence is low or unavailable. Nothing entered. Check the next site and repeat, or enter it by hand.",true);return;}
    $("pcHeard").textContent = String(text).slice(-90);
    // A named correction can recover from a held phrase without applying stale sequential numbers.
    if(precisionHold && !/^(?:(?:correction|correct|redo|repeat|replace)\s+)?(?:u\s*[rl]|l\s*[rl]|upper\s+(?:right|left)|lower\s+(?:right|left)|tooth\s+)[\s0-9a-z]/i.test(text.trim()) && !/^correction[.!\s]*$/i.test(text.trim())) return;
    applySpeech(text,true);
  };
  window.perioVoiceTest = (text) => applySpeech(text); // used by the tests

  // ---------- hooks used by the rest of the app
  window.perioOnTemplate = function () {
    const show = PERIO_TEMPLATES.includes(currentTpl) || (note && !note.isExample && PERIO_TEMPLATES.includes(note.template)) || hasData();
    $("tab-perio").hidden = !show;
    if (!show && !$("panel-perio").hidden) showTab("note");
  };
  window.perioHasData = hasData;
  // Measurements only, for the BSP reference panel (js/bsp.js). Counts, no interpretation.
  window.perioFacts = function () {
    const st = stats(), all = [...UPPER, ...LOWER];
    let d5 = 0, bop4 = 0, calMax = 0, calSites = 0; const teethD4 = new Set(), teethD5 = new Set(); let present = 0;
    all.forEach((n) => {
      const t = T(n); if (t.missing) return;
      const charted = t.pdB.some((v) => v !== null) || t.pdL.some((v) => v !== null); if (charted) present++;
      ["B", "L"].forEach((s) => t["pd" + s].forEach((v, i) => {
        if (v === null) return;
        if (v >= 4) teethD4.add(n); if (v >= 5) { d5++; teethD5.add(n); }
        if (v === 4 && t["bop" + s][i]) bop4++;
        const r = t["rec" + s][i];
        if (i !== 1 && r !== null) { calSites++; calMax = Math.max(calMax, v + r); } // interproximal sites only
      }));
    });
    const list = (f) => all.filter((n) => !T(n).missing && T(n)[f] && T(n)[f] !== "0").map((n) => `${toothLabel(n)} ${T(n)[f]}`);
    return { sites: st.sites, bopPct: st.bopPct, d4: st.d4, d5, d6: st.d6, bop4, max: st.max, present, missing: all.filter((n) => T(n).missing).length,
      teethD4: teethD4.size, teethD5: teethD5.size, pctTeethD4: present ? Math.round((teethD4.size / present) * 100) : 0,
      calMax, calSites, furc: list("furc"), mob: list("mob") };
  };
  window.perioGet = () => JSON.parse(JSON.stringify(chart));
  window.perioLoad = (data) => {
    clearTimeout(saveT);clearTimeout(previewT);if(pending)clearTimeout(pending.timer);pending=null;liveOn=false;correctionKey=null;correctionPending=false;namedPending=null;$("pcHeard").textContent="…";$("pcLast").textContent="Nothing yet";precisionMessage("Only final live speech enters the chart.");
    chart = {}; cur = null; history = []; ctxTooth = null; pendingFlag = null;
    if (data && typeof data === "object") Object.entries(data).forEach(([k, v]) => {
      const n = +k; if (!UPPER.includes(n) && !LOWER.includes(n) || !v) return;
      const t = T(n);
      ["pdB", "pdL", "recB", "recL"].forEach((f) => { if (Array.isArray(v[f])) t[f] = [0, 1, 2].map((i) => num(v[f][i])); });
      ["bopB", "bopL"].forEach((f) => { if (Array.isArray(v[f])) t[f] = [0, 1, 2].map((i) => (v[f][i] ? 1 : 0)); });
      t.mob = String(v.mob || "").slice(0, 3); t.furc = String(v.furc || "").slice(0, 3); t.missing = !!v.missing;
    });
    render(); window.perioOnTemplate();
  };
  // After a note is drafted: if pocket depths were dictated and the chart is empty, fill it automatically.
  window.perioAfterDraft = function () {
    window.perioOnTemplate();
    if (hasData() || !PERIO_TEMPLATES.includes(currentTpl)) return;
    if (/pocket|probing depth|6[- ]?point|six[- ]point|6ppc|perio(dontal)? chart/i.test($("transcript").value)) fillFromTranscript(true);
  };
  $("tab-perio").addEventListener("click", () => $("tab-perio").classList.remove("hasnew"));
  render();
  window.perioOnTemplate();
})();
