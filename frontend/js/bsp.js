// ================= BSP guideline reference beside the perio chart =================
// Documentation only. dentomic shows the chart's measurements next to the published BSP criteria
// (BSP implementation of the 2017 classification, Dietrich et al. BDJ 2019; BSP S3 treatment guideline,
// West et al. J Dent 2021). It never labels the patient: the clinician chooses the diagnosis, stage,
// grade, status and step of care, and dentomic writes their choice into the note and checks only that
// the record is complete. Matching chart values to criteria automatically would be decision support
// (a likely MHRA medical device), so it is deliberately not done here.
(function () {
  const $id = (x) => document.getElementById(x);
  const host = $id("pcBsp"); if (!host) return;
  const blank = () => ({ dx: "", extent: "", stage: "", grade: "", status: "", smoke: "", diab: "", steps: [], reeval: "", bl: "", age: "" });
  let sel = blank();

  const OPTS = {
    dx: [["", "Choose"], ["health", "Periodontal health (BPE 0–2, BOP <10%)"], ["gingivitis", "Gingivitis (BPE 0–2, BOP ≥10%)"], ["perio", "Periodontitis (BPE 3/4 or interdental recession from periodontitis)"]],
    extent: [["", "Choose"], ["Localised", "Localised (<30% of teeth)"], ["Generalised", "Generalised (≥30% of teeth)"], ["Molar-incisor pattern", "Molar-incisor pattern (molars and incisors only)"]],
    stage: [["", "Choose"], ["I", "Stage I (<15% bone loss or <2 mm from CEJ)"], ["II", "Stage II (coronal third of root, 15–33%)"], ["III", "Stage III (mid third of root)"], ["IV", "Stage IV (apical third of root)"]],
    grade: [["", "Choose"], ["A", "Grade A (<0.5, slow progression)"], ["B", "Grade B (0.5–1.0, moderate progression)"], ["C", "Grade C (>1.0, rapid progression)"]],
    status: [["", "Choose"], ["currently stable", "Currently stable (BOP <10%, PPD ≤4 mm, no BOP at 4 mm sites)"], ["currently in remission", "Currently in remission (BOP ≥10%, PPD ≤4 mm, no BOP at 4 mm sites)"], ["currently unstable", "Currently unstable (PPD ≥5 mm, or 4 mm with BOP)"]],
    smoke: [["", "Choose"], ["non-smoker", "Never smoked"], ["ex-smoker", "Ex-smoker"], ["current smoker", "Current smoker"], ["vapes", "Vapes"]],
    diab: [["", "Choose"], ["no diabetes", "No diabetes"], ["diabetes, well controlled", "Diabetes, well controlled"], ["diabetes, poorly controlled", "Diabetes, poorly controlled"], ["diabetes, control unknown", "Diabetes, control not known"]],
    reeval: [["", "Choose"], ["re-evaluation in 3 months", "Re-evaluate in 3 months (after Step 2)"], ["recall 3 months", "Recall 3 months"], ["recall 6 months", "Recall 6 months"], ["recall 12 months", "Recall 12 months"]],
  };
  const STEPS = [
    ["1", "Step 1", "OHI, risk factors, supragingival PMPR", "Behaviour change and oral hygiene instruction (including interdental cleaning), risk factor control (smoking cessation, diabetes), supragingival PMPR, removal of plaque-retentive factors. For health or gingivitis this may be all that is needed."],
    ["2", "Step 2", "subgingival instrumentation", "Subgingival instrumentation (hand or powered), with Step 1 reinforced. Re-evaluate with a full chart after healing, usually about 3 months."],
    ["3", "Step 3", "non-responding sites, consider surgery/referral", "Non-responding sites (PPD ≥5 mm, or 4 mm with BOP): repeat subgingival instrumentation. Deep residual pockets (≥6 mm): consider periodontal surgery or referral."],
    ["4", "Step 4", "supportive periodontal care", "Supportive periodontal care: plaque control and risk factor support, recall tailored to risk (3 to 12 months). Sites that become unstable go back to Step 2 or 3."],
  ];
  const opt = (k) => OPTS[k].map(([v, l]) => `<option value="${esc(v)}"${sel[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("");
  const WIDE = ["dx", "extent", "stage", "grade", "status"];
  const field = (k, label, hide) => `<label class="bsp-f${WIDE.includes(k) ? " bsp-wide" : ""}"${hide ? " hidden" : ""} data-f="${k}"><span>${label}</span><select data-k="${k}">${opt(k)}</select></label>`;

  function factsHtml(F) {
    if (!F || !F.sites) return `<p class="hint">Chart some depths and the measurements appear here.</p>`;
    const row = (l, v) => `<tr><th scope="row">${l}</th><td>${v}</td></tr>`;
    return `<table class="bsp-t bsp-facts"><tbody>
      ${row("Sites charted", F.sites)}${row("Teeth charted", F.present + (F.missing ? ` (${F.missing} missing)` : ""))}
      ${row("Bleeding on probing", F.bopPct + "% of sites")}
      ${row("PPD ≥4 mm", `${F.d4} sites on ${F.teethD4} teeth (${F.pctTeethD4}% of teeth charted)`)}
      ${row("PPD ≥5 mm", `${F.d5} sites on ${F.teethD5} teeth`)}
      ${row("4 mm sites that bled", F.bop4)}
      ${row("PPD ≥6 mm", F.d6 + " sites")}${row("Deepest", F.max ? F.max + " mm" : "None")}
      ${row("Interproximal CAL", F.calSites ? `Max ${F.calMax} mm (PPD + recession, ${F.calSites} sites with recession recorded)` : "Recession not recorded")}
      ${row("Furcation", F.furc.length ? esc(F.furc.join(", ")) : "None recorded")}${row("Mobility", F.mob.length ? esc(F.mob.join(", ")) : "None recorded")}
    </tbody></table>`;
  }

  const REF = `
    <details class="bsp-ref"><summary>1. Diagnosis pathway</summary>
      <table class="bsp-t"><tbody>
        <tr><th scope="row">BPE 0, 1 or 2, no interdental recession from periodontitis</th><td>BOP &lt;10%: periodontal health. BOP ≥10%: gingivitis (localised 10–30%, generalised &gt;30%).</td></tr>
        <tr><th scope="row">BPE 3 or 4, or interdental recession from periodontitis</th><td>Periodontitis suspected. Confirm with radiographs, then record extent, stage, grade, current status and risk factors.</td></tr>
      </tbody></table></details>
    <details class="bsp-ref"><summary>2. Extent</summary>
      <table class="bsp-t"><tbody>
        <tr><th scope="row">Localised</th><td>&lt;30% of teeth with bone loss from periodontitis</td></tr>
        <tr><th scope="row">Generalised</th><td>≥30% of teeth</td></tr>
        <tr><th scope="row">Molar-incisor pattern</th><td>Bone loss limited to molars and incisors</td></tr>
      </tbody></table></details>
    <details class="bsp-ref"><summary>3. Stage (worst site of interproximal bone loss, radiographic)</summary>
      <table class="bsp-t"><tbody>
        <tr><th scope="row">Stage I</th><td>&lt;15% bone loss, or &lt;2 mm attachment loss from the CEJ</td></tr>
        <tr><th scope="row">Stage II</th><td>Coronal third of the root (15–33%)</td></tr>
        <tr><th scope="row">Stage III</th><td>Mid third of the root</td></tr>
        <tr><th scope="row">Stage IV</th><td>Apical third of the root</td></tr>
      </tbody></table></details>
    <details class="bsp-ref"><summary>4. Grade (% bone loss at the worst site ÷ age)</summary>
      <table class="bsp-t"><tbody>
        <tr><th scope="row">Grade A</th><td>&lt;0.5, slow rate of progression</td></tr>
        <tr><th scope="row">Grade B</th><td>0.5–1.0, moderate rate</td></tr>
        <tr><th scope="row">Grade C</th><td>&gt;1.0, rapid rate</td></tr>
      </tbody></table></details>
    <details class="bsp-ref"><summary>5. Current status</summary>
      <table class="bsp-t"><tbody>
        <tr><th scope="row">Currently stable</th><td>BOP &lt;10%, PPD ≤4 mm, no BOP at 4 mm sites</td></tr>
        <tr><th scope="row">Currently in remission</th><td>BOP ≥10%, PPD ≤4 mm, no BOP at 4 mm sites</td></tr>
        <tr><th scope="row">Currently unstable</th><td>PPD ≥5 mm, or PPD 4 mm with BOP</td></tr>
      </tbody></table></details>
    <details class="bsp-ref"><summary>6. Steps of care (stage I–III)</summary>
      <table class="bsp-t"><tbody>${STEPS.map(([, l, , d]) => `<tr><th scope="row">${l}</th><td>${esc(d)}</td></tr>`).join("")}
        <tr><th scope="row">Treatment goals</th><td>No pockets &gt;4 mm with BOP, and no pockets ≥6 mm.</td></tr>
      </tbody></table></details>
    <p class="hint bsp-src">Sources: BSP implementation of the 2017 classification (Dietrich et al., BDJ 2019); BSP UK S3 guideline for stage I–III periodontitis (West et al., J Dent 2021). Stage IV and peri-implant disease follow their own guidance.</p>`;

  function render() {
    const F = window.perioFacts ? perioFacts() : null, P = sel.dx === "perio";
    const ratio = +sel.bl > 0 && +sel.age > 0 ? (Math.round(((+sel.bl) / (+sel.age)) * 100) / 100).toFixed(2) : "";
    host.innerHTML = `
      <details class="bsp" open>
        <summary><b>BSP guideline cross-check</b> <span class="hint">Reference only: you choose, dentomic records it</span></summary>
        <div class="bsp-grid">
          <div>
            <h3>From this chart</h3>${factsHtml(F)}
            <h3>BSP guidance</h3>${REF}
          </div>
          <div>
            <h3>Your diagnosis and plan</h3>
            <div class="bsp-form">
              ${field("dx", "Diagnosis")}${field("extent", "Extent", !P)}${field("stage", "Stage", !P)}
              <div class="bsp-calc"${P ? "" : " hidden"}><span>Grade calculator</span>
                <label>Bone loss at worst site <input type="text" inputmode="decimal" data-k="bl" value="${esc(sel.bl)}" placeholder="%" aria-label="Bone loss percent at the worst site"></label>
                <label>Age <input type="text" inputmode="numeric" data-k="age" value="${esc(sel.age)}" placeholder="years" aria-label="Patient age"></label>
                <output>${ratio ? `% bone loss ÷ age = <b>${ratio}</b>` : "Enter both to see % bone loss ÷ age"}</output>
              </div>
              ${field("grade", "Grade", !P)}${field("status", "Current status", !P)}
              ${field("smoke", "Smoking")}${field("diab", "Diabetes")}
              <fieldset class="bsp-steps"><legend>Step of care planned</legend>
                ${STEPS.map(([v, l, s]) => `<label><input type="checkbox" data-step="${v}"${sel.steps.includes(v) ? " checked" : ""}> ${l} <span class="hint">(${esc(s)})</span></label>`).join("")}
              </fieldset>
              ${field("reeval", "Re-evaluation / recall")}
            </div>
            <div class="bsp-check" aria-live="polite">${checkHtml()}</div>
            <div class="actions" style="justify-content:flex-start"><button type="button" class="btn primary" id="bspAdd"${sel.dx ? "" : " disabled"}>Add diagnosis and plan to note</button></div>
            <div class="hint" id="bspStatus" role="status"></div>
          </div>
        </div>
      </details>`;
  }

  // ---------- record completeness (documentation only: is it written down, not is it right)
  function checks() {
    const txt = typeof noteBody === "function" ? noteBody() : "", P = sel.dx === "perio";
    const has = (re) => re.test(txt);
    const out = [["Diagnosis recorded", !!sel.dx]];
    if (P) out.push(["Extent, stage, grade and current status recorded", !!(sel.extent && sel.stage && sel.grade && sel.status)],
      ["Radiographs referred to in the note", has(/radiograph|bitewing|\bopg\b|\bdpt\b|periapical|\bpa\b|bone loss|bone levels/i)]);
    out.push(["Smoking status recorded", !!sel.smoke || has(/smok|cigar|vap(e|ing)|tobacco/i)],
      ["Diabetes status recorded", !!sel.diab || has(/diabet|hba1c/i)],
      ["Oral hygiene advice recorded", has(/\bohi\b|oral hygiene|interdental|tepe|brushing|floss/i)],
      ["Step of care recorded", sel.steps.length > 0],
      ["Re-evaluation or recall interval recorded", !!sel.reeval || has(/re-?evaluat|recall|review in/i)]);
    return out;
  }
  function checkHtml() {
    const c = checks(), missing = c.filter(([, ok]) => !ok).length;
    return `<h3>Record check <span class="hint">${missing ? `${missing} to add` : "Complete"}</span></h3><ul class="bsp-cl">${c.map(([l, ok]) => `<li class="${ok ? "ok" : "no"}"><span aria-hidden="true">${ok ? "✓" : "○"}</span> ${esc(l)}${ok ? "" : '<span class="sr-only"> (not yet recorded)</span>'}</li>`).join("")}</ul>`;
  }
  const refreshChecks = () => { const el = host.querySelector(".bsp-check"); if (el) el.innerHTML = checkHtml(); const b = $id("bspAdd"); if (b) b.disabled = !sel.dx; };

  // ---------- the lines written into the note
  function dxLine() {
    const name = { health: "Periodontal health", gingivitis: "Gingivitis", perio: "Periodontitis" }[sel.dx]; if (!name) return "";
    let s = name;
    if (sel.dx === "perio") {
      s = `${sel.extent ? sel.extent + " p" : "P"}eriodontitis`;
      const sg = [sel.stage && `Stage ${sel.stage}`, sel.grade && `Grade ${sel.grade}`].filter(Boolean).join(", ");
      if (sg) s += `; ${sg}`; if (sel.status) s += `; ${sel.status}`;
      if (sel.bl && sel.age && sel.grade) s += ` (worst-site bone loss ${sel.bl}%, age ${sel.age})`;
    }
    const rf = [sel.smoke, sel.diab].filter(Boolean);
    return `Periodontal diagnosis (BSP 2017 classification): ${s}.${rf.length ? ` Risk factors: ${rf.join(", ")}.` : ""}`;
  }
  function planLine() {
    if (!sel.steps.length && !sel.reeval) return "";
    const st = sel.steps.slice().sort();
    const steps = st.length ? `BSP Step${st.length > 1 ? "s" : ""} ${st.length > 1 ? st.slice(0, -1).join(", ") + " and " + st[st.length - 1] : st[0]} of care` : "";
    return `Periodontal care: ${[steps, sel.reeval].filter(Boolean).join("; ")}.`;
  }
  function upsert(lines, headKey, prefixRe, text) {
    const heads = window.NOTE_HEADS || [];
    const headIdx = (l) => heads.findIndex(([, lbl]) => new RegExp(`^\\s*${escRe(lbl)}\\s*:`, "i").test(l));
    const want = heads.findIndex(([k]) => k === headKey), lbl = heads[want] ? heads[want][1] : headKey;
    // Drop an earlier copy wherever it sits (on its own line or inside a heading line).
    for (let i = lines.length - 1; i >= 0; i--) {
      if (!prefixRe.test(lines[i])) continue;
      const cleaned = lines[i].replace(new RegExp(`\\s*${prefixRe.source}[^\\n]*$`, "i"), "").replace(/\s+$/, "");
      if (!cleaned.trim() || /^\s*-\s*$/.test(cleaned)) lines.splice(i, 1); else lines[i] = cleaned;
    }
    if (!text) return lines;
    const at = lines.findIndex((l) => headIdx(l) === want);
    if (at >= 0) {
      let end = at + 1; while (end < lines.length && lines[end].trim() && headIdx(lines[end]) < 0) end++;
      if (new RegExp(`^\\s*${escRe(lbl)}\\s*:\\s*$`, "i").test(lines[at])) lines[at] = `${lbl}: ${text}`;
      else if (/^\s*-\s/.test(lines[at + 1] || "")) lines.splice(at + 1, 0, `- ${text}`); // a list: first item under the heading
      else lines.splice(end, 0, text);
    } else {
      let pos = lines.findIndex((l) => headIdx(l) > want);
      if (pos < 0) { while (lines.length && !lines[lines.length - 1].trim()) lines.pop(); if (lines.length) lines.push(""); lines.push(`${lbl}: ${text}`); }
      else lines.splice(pos, 0, `${lbl}: ${text}`, "");
    }
    return lines;
  }
  function addToNote() {
    if (typeof note === "undefined" || !note) { setStatus("bspStatus", "Draft the clinical note first, then add your diagnosis and plan to it.", true); return; }
    const apply = (text) => {
      let lines = (text || "").split("\n");
      lines = upsert(lines, "DX", /Periodontal diagnosis \(BSP 2017 classification\):/, dxLine());
      lines = upsert(lines, "PLAN", /Periodontal care:/, planLine());
      return lines.join("\n");
    };
    if (window.toolEdit) toolEdit(apply); else note.text = apply(noteBody());
    note.bsp = JSON.parse(JSON.stringify(sel));
    renderNote(); if (typeof scheduleSave === "function") scheduleSave();
    setStatus("bspStatus", "Added to the note under Diagnosis and Treatment plan. This is your clinical decision; dentomic only recorded it.");
    refreshChecks();
  }

  host.addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset.step) { sel.steps = [...host.querySelectorAll("[data-step]:checked")].map((x) => x.dataset.step); }
    else if (t.dataset.k) {
      sel[t.dataset.k] = t.value;
      if (t.dataset.k === "dx") { if (t.value !== "perio") Object.assign(sel, { extent: "", stage: "", grade: "", status: "" }); if (note) note.bsp = JSON.parse(JSON.stringify(sel)); window.bspRefresh(); return; }
    }
    if (note) note.bsp = JSON.parse(JSON.stringify(sel));
    refreshChecks();
  });
  host.addEventListener("input", (e) => {
    const k = e.target.dataset.k; if (k !== "bl" && k !== "age") return;
    sel[k] = e.target.value.replace(/[^\d.]/g, "").slice(0, 5);
    const o = host.querySelector(".bsp-calc output"), r = +sel.bl > 0 && +sel.age > 0 ? (Math.round((+sel.bl / +sel.age) * 100) / 100).toFixed(2) : "";
    if (o) o.innerHTML = r ? `% bone loss ÷ age = <b>${r}</b>` : "Enter both to see % bone loss ÷ age";
    if (note) note.bsp = JSON.parse(JSON.stringify(sel));
  });
  host.addEventListener("click", (e) => { if (e.target.id === "bspAdd") addToNote(); });

  window.bspRefresh = () => {
    const open = host.querySelector("details.bsp"), wasOpen = !open || open.open;
    const refOpen = [...host.querySelectorAll("details.bsp-ref")].map((d) => d.open);
    render();
    const d = host.querySelector("details.bsp"); if (d) d.open = wasOpen;
    host.querySelectorAll("details.bsp-ref").forEach((x, i) => { x.open = !!refOpen[i]; });
  };
  window.bspGet = () => (sel.dx || sel.steps.length ? JSON.parse(JSON.stringify(sel)) : null);
  window.bspLoad = (data) => { sel = blank(); if (data && typeof data === "object") Object.keys(sel).forEach((k) => { if (k === "steps") sel.steps = Array.isArray(data.steps) ? data.steps.filter((x) => ["1", "2", "3", "4"].includes(String(x))).map(String) : []; else if (typeof data[k] === "string") sel[k] = data[k].slice(0, 40); }); render(); };
  render();
  const tab = $id("tab-perio"); if (tab) tab.addEventListener("click", () => window.bspRefresh());
})();
