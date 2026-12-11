"use strict";
// ================= SOP notes (beta) =================
// Based on Rattan, D'Cruz & Mehta, "Note bloat" (BDJ 2025) and NHS England's example SOPs
// for concise clinical record keeping (2026). With SOP notes on, drafted notes cite the SOP set
// in place of routine steps; any note can also be switched between its full and SOP versions.

const V = (key, label, tier, hint) => ({ key, label, tier, hint: hint || "" });
// Dentomic's own SOP set: the procedures repeated every day in general dental practice. Each SOP lists the
// routine steps it stands for and the details that change patient to patient, which are still recorded.
// Modelled on NHS England's example SOPs for concise record keeping (2026) and Rattan, D'Cruz & Mehta (BDJ 2025).
// Any SOP can be edited: the clinician's version (same code) replaces the standard one everywhere.
const DM = "dentomic";
const SOP_STARTER = [
  { id: "dm_mh", code: "DM-MH", codeSource: DM, title: "Medical history review", version: "1.0", keywords: "mh medical history medications allergies review update",
    steps: ["Medical history form completed or updated by the patient.", "Reviewed with the patient: conditions, medications, allergies, pregnancy where relevant, smoking and alcohol.", "Any change discussed and its relevance to dental treatment considered.", "Review signed and dated by the clinician."],
    vars: [V("changes", "Changes or relevant history", "R", "e.g. no changes, or the change")] },
  { id: "dm_con", code: "DM-CON", codeSource: DM, title: "Consent for routine treatment", version: "1.0", keywords: "consent verbal options risks benefits costs",
    steps: ["Findings and the reason for treatment explained in plain language.", "Options explained, including no treatment, with benefits, risks and costs.", "Questions answered and understanding checked.", "Consent given voluntarily by a patient with capacity; written consent used where practice policy requires it."],
    vars: [V("treatment", "Treatment consented", "R"), V("type", "Verbal or written", "C"), V("specific", "Patient-specific risks discussed", "C")] },
  { id: "dm_exam", code: "DM-SCR", codeSource: DM, title: "Soft tissue examination and oral cancer screen", version: "1.0", keywords: "eo io extra-oral intra-oral soft tissue oral cancer screen lymph nodes tmj",
    steps: ["Extra-oral examination: face, lips, lymph nodes, TMJ and muscles of mastication.", "Intra-oral soft tissue examination: lips, buccal mucosa, tongue, floor of mouth, hard and soft palate, oropharynx and gingivae.", "Oral cancer screen completed."],
    vars: [V("findings", "Findings", "R", "e.g. NAD, or what was found")] },
  { id: "dm_la", code: "DM-LA", codeSource: DM, title: "Local anaesthetic", version: "1.0", keywords: "la local anaesthetic anaesthesia infiltration block ianb articaine lidocaine",
    steps: ["Medical history checked for contraindications.", "Topical anaesthetic applied where appropriate.", "Injection given with an aspirating technique.", "Effective anaesthesia confirmed before starting.", "Post-operative LA advice given: numbness, avoid biting the lip or cheek and hot food or drink."],
    vars: [V("agent", "Agent & concentration", "R"), V("volume", "Volume", "R", "e.g. 2.2 ml"), V("site", "Technique & site", "R"), V("batch", "Batch & expiry", "C", "or 'per practice log'")] },
  { id: "dm_rd", code: "DM-RD", codeSource: DM, title: "Rubber dam isolation", version: "1.0", keywords: "rubber dam isolation clamp",
    steps: ["Latex allergy checked; non-latex dam used where needed.", "Clamp selected and secured with floss.", "Dam placed, inverted and seal checked."],
    vars: [V("teeth", "Teeth isolated", "R"), V("clamp", "Clamp", "G")] },
  { id: "dm_ca", code: "DM-CA", codeSource: DM, title: "Anterior composite restoration", version: "1.0", keywords: "composite filling restoration anterior incisor canine white",
    steps: ["Shade selected before isolation.", "Tooth isolated.", "Caries removed and cavity prepared as required.", "Etch and bond applied following the manufacturer's instructions.", "Composite placed and cured in increments.", "Finished and polished.", "Occlusion and contacts checked.", "Post-operative advice given."],
    vars: [V("tooth", "Tooth", "R"), V("surfaces", "Surfaces", "R"), V("material", "Composite", "R"), V("shade", "Shade", "R"), V("isolation", "Isolation", "C"), V("batch", "Material batch", "G")] },
  { id: "dm_cp", code: "DM-CP", codeSource: DM, title: "Posterior composite restoration", version: "1.0", keywords: "composite filling restoration posterior premolar molar white",
    steps: ["Tooth isolated.", "Caries removed; liner placed in deep cavities where indicated.", "Matrix and wedge placed.", "Etch and bond applied following the manufacturer's instructions.", "Composite placed in increments or bulk fill and cured.", "Finished and polished.", "Occlusion and contacts checked; floss passes the contact.", "Post-operative advice given, including sensitivity."],
    vars: [V("tooth", "Tooth", "R"), V("surfaces", "Surfaces", "R"), V("material", "Composite", "R"), V("shade", "Shade", "C"), V("liner", "Liner", "C"), V("isolation", "Isolation", "C"), V("batch", "Material batch", "G")] },
  { id: "dm_am", code: "DM-AM", codeSource: DM, title: "Amalgam restoration", version: "1.0", keywords: "amalgam filling restoration silver",
    steps: ["Amalgam confirmed as appropriate under current UK restrictions (not routinely for children under 15 or for pregnant or breastfeeding patients).", "Tooth isolated and caries removed.", "Cavity shaped for retention; liner placed where indicated.", "Matrix and wedge placed.", "Amalgam condensed, carved and burnished.", "Occlusion checked.", "Post-operative advice given."],
    vars: [V("tooth", "Tooth", "R"), V("surfaces", "Surfaces", "R"), V("liner", "Liner", "C"), V("reason", "Reason amalgam chosen", "C")] },
  { id: "dm_gi", code: "DM-GI", codeSource: DM, title: "Glass ionomer restoration", version: "1.0", keywords: "glass ionomer gic rmgic fuji temporary filling",
    steps: ["Tooth isolated and caries removed.", "Conditioner applied where indicated.", "Glass ionomer placed and contoured; light cured if resin-modified.", "Surface protected with varnish or bond where indicated.", "Occlusion checked and post-operative advice given."],
    vars: [V("tooth", "Tooth", "R"), V("surfaces", "Surfaces", "R"), V("material", "Material", "R")] },
  { id: "dm_fv", code: "DM-FV", codeSource: DM, title: "Fluoride varnish application", version: "1.0", keywords: "fluoride varnish duraphat fv prevention",
    steps: ["Allergies checked (including colophony).", "Teeth cleaned of excess plaque and dried.", "Fluoride varnish applied following the manufacturer's instructions.", "Post-application advice given following the product instructions."],
    vars: [V("teeth", "Teeth or areas", "C")] },
  { id: "dm_fs", code: "DM-FS", codeSource: DM, title: "Fissure sealant", version: "1.0", keywords: "fissure sealant sealant prevention",
    steps: ["Tooth cleaned and isolated.", "Enamel etched, rinsed and dried.", "Sealant applied to the fissures and cured.", "Retention and occlusion checked."],
    vars: [V("teeth", "Teeth", "R"), V("material", "Material", "C")] },
  { id: "dm_sp", code: "DM-SP", codeSource: DM, title: "Scale and polish (supragingival PMPR)", version: "1.0", keywords: "scale polish s&p pmpr cleaning supragingival",
    steps: ["Supragingival calculus and plaque removed with ultrasonic and hand instruments.", "Teeth polished.", "Oral hygiene reinforced."],
    vars: [V("areas", "Areas", "C", "e.g. full mouth")] },
  { id: "dm_nspt", code: "DM-RSD", codeSource: DM, title: "Non-surgical periodontal therapy (root surface debridement)", version: "1.0", keywords: "rsd root surface debridement nspt subgingival perio periodontal deep scaling",
    steps: ["Local anaesthetic given where needed (see SOP LA).", "Subgingival instrumentation with ultrasonic and hand instruments.", "Pockets irrigated.", "Post-operative advice given: sensitivity, gum shrinkage and home care.", "Re-evaluation arranged for about 3 months."],
    vars: [V("areas", "Sextants or teeth treated", "R"), V("reeval", "Re-evaluation date", "C")] },
  { id: "dm_ohi", code: "DM-OHI", codeSource: DM, title: "Oral hygiene and prevention advice", version: "1.0", keywords: "ohi oral hygiene instruction advice interdental brushing diet smoking prevention",
    steps: ["Brushing technique demonstrated: twice daily with fluoride toothpaste, spit don't rinse.", "Interdental cleaning shown and aids recommended.", "Diet advice given on sugar frequency.", "Smoking and alcohol advice given where relevant (very brief advice)."],
    vars: [V("aids", "Aids recommended", "C", "e.g. IDB sizes"), V("toothpaste", "Toothpaste fluoride level", "C"), V("specific", "Patient-specific advice", "C")] },
  { id: "dm_bw", code: "DM-BW", codeSource: DM, title: "Bitewing radiographs", version: "1.0", keywords: "bitewing bw radiograph x-ray",
    steps: ["Exposure justified under IR(ME)R following FGDP selection criteria.", "Pregnancy checked where relevant.", "Image holders and rectangular collimation used.", "Images quality graded.", "Clinical evaluation (report) recorded."],
    vars: [V("views", "Views", "R", "e.g. 2 × BW"), V("justification", "Justification", "R"), V("report", "Report", "R"), V("grade", "Quality grade", "R", "A or N")] },
  { id: "dm_pa", code: "DM-PA", codeSource: DM, title: "Periapical radiograph", version: "1.0", keywords: "periapical pa radiograph x-ray",
    steps: ["Exposure justified under IR(ME)R.", "Pregnancy checked where relevant.", "Image holder and rectangular collimation used.", "Image quality graded.", "Clinical evaluation (report) recorded."],
    vars: [V("tooth", "Tooth or area", "R"), V("justification", "Justification", "R"), V("report", "Report", "R"), V("grade", "Quality grade", "R", "A or N")] },
  { id: "dm_imp", code: "DM-IMP", codeSource: DM, title: "Impressions or intraoral scan", version: "1.0", keywords: "impression scan intraoral scanner bite registration lab",
    steps: ["Impressions taken or arches scanned.", "Bite registration recorded.", "Impressions checked and disinfected, or scan checked.", "Lab prescription completed and sent."],
    vars: [V("what", "Arches or teeth", "R"), V("material", "Material or scanner", "C"), V("lab", "Lab", "C")] },
  { id: "dm_crp", code: "DM-CRP", codeSource: DM, title: "Crown or onlay preparation", version: "1.0", keywords: "crown onlay inlay prep preparation pfm emax zirconia indirect",
    steps: ["Core built up where needed.", "Tooth prepared for the planned restoration.", "Gingival retraction where needed.", "Impressions or scan and bite taken (see SOP IMP).", "Shade recorded.", "Provisional placed (see SOP PROV).", "Lab prescription completed.", "Post-operative advice given."],
    vars: [V("tooth", "Tooth", "R"), V("type", "Restoration type", "R", "e.g. e.max crown, zirconia onlay"), V("core", "Core", "C"), V("shade", "Shade", "C"), V("lab", "Lab", "C")] },
  { id: "dm_crf", code: "DM-CRF", codeSource: DM, title: "Crown or onlay fit", version: "1.0", keywords: "crown onlay inlay fit cement cementation",
    steps: ["Provisional removed and preparation cleaned.", "Restoration tried in: fit, margins, contacts, occlusion and appearance checked.", "Patient approved the appearance.", "Tooth isolated and restoration cemented following the manufacturer's instructions.", "Excess cement removed and occlusion checked.", "Lab statement of conformity received.", "Post-operative advice given."],
    vars: [V("tooth", "Tooth", "R"), V("cement", "Cement", "R"), V("adjust", "Adjustments made", "C")] },
  { id: "dm_prov", code: "DM-PROV", codeSource: DM, title: "Provisional crown", version: "1.0", keywords: "provisional temporary crown temp",
    steps: ["Provisional made from a pre-operative index or a preformed crown.", "Trimmed, occlusion and contacts adjusted, and polished.", "Cemented with temporary cement and excess removed.", "Care of the provisional explained."],
    vars: [V("material", "Provisional material", "R"), V("cement", "Temporary cement", "R")] },
  { id: "dm_rct1", code: "DM-RCT1", codeSource: DM, title: "Root canal treatment: access and preparation", version: "1.0", keywords: "rct root canal endo access extirpation preparation instrumentation dressing",
    steps: ["Pre-operative radiograph reviewed.", "Local anaesthetic given (see SOP LA).", "Rubber dam placed (see SOP RD).", "Access cavity cut and canals located.", "Working lengths found with an apex locator, confirmed radiographically where needed.", "Canals shaped and irrigated.", "Canals dried and dressed with an intracanal medicament.", "Temporary seal placed and post-operative advice given."],
    vars: [V("tooth", "Tooth", "R"), V("canals", "Canals & working lengths", "R", "with reference points"), V("files", "File system & size", "C"), V("irrigant", "Irrigant & concentration", "C"), V("medicament", "Medicament", "C"), V("temp", "Temporary seal", "C")] },
  { id: "dm_rct2", code: "DM-RCT2", codeSource: DM, title: "Root canal treatment: obturation", version: "1.0", keywords: "rct root canal obturation fill gutta percha final",
    steps: ["Local anaesthetic given where needed (see SOP LA) and rubber dam placed (see SOP RD).", "Temporary and medicament removed; canals irrigated and dried.", "Master cones checked.", "Canals obturated with sealer.", "Coronal seal placed.", "Post-operative radiograph taken and reported (see SOP PA); post-operative advice given."],
    vars: [V("tooth", "Tooth", "R"), V("obturation", "Obturation technique & sealer", "R"), V("seal", "Coronal seal", "R"), V("report", "Post-op radiograph report", "C")] },
  { id: "dm_ext", code: "DM-EXT", codeSource: DM, title: "Routine extraction", version: "1.0", keywords: "extraction exo xla tooth removal forceps elevator simple",
    steps: ["Medical history, radiographs and consent checked; site confirmed with the patient.", "Local anaesthetic given (see SOP LA) and checked effective.", "Tooth extracted with elevators and forceps.", "Tooth checked intact including the apices, and socket inspected.", "Haemostasis achieved with a gauze pack.", "Post-operative advice given verbally and in writing, with analgesia advice and how to get urgent care."],
    vars: [V("tooth", "Tooth", "R"), V("intact", "Tooth intact incl. apices", "R"), V("haemostasis", "Haemostasis / sutures", "C")] },
  { id: "dm_sext", code: "DM-SEXT", codeSource: DM, title: "Surgical extraction", version: "1.0", keywords: "surgical extraction flap bone removal sectioning wisdom third molar sutures",
    steps: ["Medical history, radiographs and consent checked; site confirmed with the patient.", "Local anaesthetic given (see SOP LA) and checked effective.", "Mucoperiosteal flap raised.", "Bone removed and tooth sectioned as needed under saline irrigation.", "Tooth and fragments removed, socket debrided and irrigated.", "Flap closed with sutures and haemostasis achieved.", "Post-operative advice given verbally and in writing, with analgesia advice and how to get urgent care."],
    vars: [V("tooth", "Tooth", "R"), V("flap", "Flap design", "C"), V("bone", "Bone removal / sectioning", "C"), V("sutures", "Sutures", "R"), V("haemostasis", "Haemostasis", "R")] },
  { id: "dm_wht", code: "DM-WHT", codeSource: DM, title: "Whitening trays fit", version: "1.0", keywords: "whitening bleaching trays home whitening",
    steps: ["Trays checked for fit and comfort.", "Loading and wearing the gel demonstrated.", "Instructions given: wear time, sensitivity management and gum care.", "Shade recorded and review arranged."],
    vars: [V("product", "Product & concentration", "R"), V("shade", "Starting shade", "C")] },
  { id: "dm_spl", code: "DM-SPL", codeSource: DM, title: "Occlusal splint fit", version: "1.0", keywords: "splint night guard occlusal guard bruxism michigan",
    steps: ["Splint checked for fit and comfort.", "Occlusion adjusted for even contacts.", "Wear and cleaning instructions given.", "Review arranged."],
    vars: [V("type", "Splint type & arch", "R")] },
  { id: "dm_den", code: "DM-DEN", codeSource: DM, title: "Denture fit", version: "1.0", keywords: "denture fit insert partial complete p/- f/f",
    steps: ["Denture checked for fit, extension and retention.", "Occlusion and appearance checked; adjustments made.", "Care instructions given: cleaning, removing at night, sore spots.", "Review arranged."],
    vars: [V("type", "Denture type", "R"), V("adjust", "Adjustments made", "C")] },
];

let betaOn = false, betaSaved = false, betaRemote = null, sopCol = null, sopPractice = [], sopEditing = null;
let concise = null, cSaveTimer = null, cSaving = false, cSaveAgain = false, cAbort = null;

// ---------- SOP bank ----------
function sopClean(d) {
  const arr = (x) => (Array.isArray(x) ? x : []);
  return {
    id: "p_" + d.docId, docId: d.docId, practice: true,
    code: String(d.code || "").slice(0, 24), title: String(d.title || "Untitled SOP").slice(0, 120), version: String(d.version || "1.0").slice(0, 12),
    author: String(d.author || "").slice(0, 80), approvedBy: String(d.approvedBy || "").slice(0, 80), reviewBy: String(d.reviewBy || "").slice(0, 10),
    keywords: String(d.keywords || "").slice(0, 300),
    steps: arr(d.steps).filter((x) => typeof x === "string").slice(0, 40).map((x) => x.slice(0, 500)),
    vars: arr(d.vars).filter((v) => v && typeof v.label === "string" && typeof v.key === "string").slice(0, 20).map((v) => ({ key: v.key.slice(0, 32), label: v.label.slice(0, 80), tier: ["R", "C", "G"].includes(v.tier) ? v.tier : "C", hint: String(v.hint || "").slice(0, 120) })),
  };
}
function sopAll() {
  const prac = sopPractice.map(sopClean);
  const used = new Set(prac.map((s) => sopKey(s.code)));
  return [...prac, ...SOP_STARTER.filter((s) => !used.has(sopKey(s.code)))];
}
const sopById = (id) => sopAll().find((s) => s.id === id);
// How an SOP is named in notes: "SOP LA", "SOP 1". No "DM-" prefix and no version number.
const sopKey = (code) => String(code || "").trim().replace(/^(?:SOP[\s-]*|DM-)/i, "").trim().toLowerCase();
const sopLabel = (s) => "SOP " + String((s && s.code) || s || "").trim().replace(/^(?:SOP[\s-]*|DM-)/i, "").trim();
window.sopLabel = sopLabel;
const sopByCode = (code) => sopAll().find((s) => sopKey(s.code) === sopKey(code));
const reviewOverdue = (s) => s.reviewBy && s.reviewBy < new Date().toISOString().slice(0, 10);

function renderSopResults() {
  const q = $("sopSearch").value.toLowerCase().trim(), terms = q.split(/\s+/).filter(Boolean);
  const scored = sopAll().map((s) => {
    const hay = `${s.code} ${s.title} ${s.keywords} ${s.steps.join(" ")}`.toLowerCase();
    let score = 0;
    if (!terms.length) score = 1;
    else if (s.code.toLowerCase() === q || sopKey(s.code) === sopKey(q)) score = 100;
    else terms.forEach((t) => { if (s.code.toLowerCase().includes(t)) score += 6; if (s.title.toLowerCase().includes(t)) score += 4; if (s.keywords.toLowerCase().includes(t)) score += 3; else if (hay.includes(t)) score += 1; });
    if (terms.length && terms.some((t) => !hay.includes(t))) score = Math.min(score, terms.length > 1 ? score / 2 : 0);
    return { s, score };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 10);
  $("sopCount").textContent = `${sopAll().length} SOPs in your bank`;
  $("sopResults").innerHTML = scored.length ? scored.map(({ s }) => `<div class="sopr"><span class="code">${esc(sopLabel(s))}</span><div>${esc(s.title)} <span class="ver">v${esc(s.version)}${s.practice ? " · practice" : " · starter"}${reviewOverdue(s) ? " · review overdue" : ""}</span></div><button type="button" class="btn small" data-ins="${esc(s.id)}">Insert</button></div>`).join("")
    : `<div class="hint">No SOP matches. Add one to your practice bank below, or record this step in the additional information.</div>`;
}
$("sopSearch").addEventListener("input", renderSopResults);
$("sopResults").addEventListener("click", (e) => { const b = e.target.closest("[data-ins]"); if (!b) return; insertSop(sopById(b.dataset.ins)); });

function newItem(s, values, deviation) {
  return { uid: "i" + Date.now() + Math.random().toString(36).slice(2, 6), sopId: s.id, code: s.code, title: s.title, version: s.version, vars: s.vars.map((v) => ({ ...v })), steps: s.steps.slice(), values: values || {}, deviation: deviation || "" };
}
function insertSop(s) {
  if (!s) return;
  concise.items.push(newItem(s));
  touched(); renderConcise();
  const last = $("cItems").lastElementChild; if (last) { last.scrollIntoView({ behavior: "smooth", block: "nearest" }); const inp = last.querySelector("input"); if (inp) inp.focus(); }
}

// ---------- Concise note ----------
function blankConcise() { return { id: null, createdAt: null, mh: "", consent: "", additional: "", items: [], isExample: false }; }
function exampleConcise() {
  const c = blankConcise();
  c.isExample = true; c.mh = "MH reviewed, no changes."; c.consent = "Verbal consent obtained.";
  c.items.push(newItem(SOP_STARTER.find((s) => s.code === "DM-LA"), { agent: "Articaine 4% 1:100,000", volume: "1.0 ml", site: "Labial infiltration, UL1", batch: "Per practice log" }));
  c.items.push(newItem(SOP_STARTER.find((s) => s.code === "DM-CA"), { tooth: "UL1", surfaces: "MP", material: "Composite", shade: "A2", isolation: "Rubber dam" }));
  return c;
}
function renderConcise() {
  $("cMh").value = concise.mh; $("cConsent").value = concise.consent; $("cAdditional").value = concise.additional; autoGrow($("cAdditional"));
  $("cItems").innerHTML = concise.items.map((it, i) => `<div class="citem" data-uid="${it.uid}">
    <div class="chead"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="code">${esc(sopLabel(it))}</span><strong style="font-size:14px">${esc(it.title)}</strong><span class="hint">v${esc(it.version)}</span></div>
      <div class="tools"><button type="button" class="btn small" data-act="up" ${i === 0 ? "disabled" : ""} aria-label="Move up">↑</button><button type="button" class="btn small" data-act="down" ${i === concise.items.length - 1 ? "disabled" : ""} aria-label="Move down">↓</button><button type="button" class="btn small" data-act="del">Remove</button></div></div>
    ${it.vars.length ? `<div class="cvars">${it.vars.map((v) => { const val = it.values[v.key] || ""; return `<label>${esc(v.label)}${v.tier === "R" ? " *" : ""}<input type="text" data-k="${esc(v.key)}" value="${esc(val)}" placeholder="${esc(v.hint)}"></label>`; }).join("")}</div>` : ""}
    <label style="display:grid;gap:3px;font-size:12px;color:var(--muted)">Deviation or extra detail for this patient<input type="text" data-k="__dev" value="${esc(it.deviation)}" placeholder="Leave blank if done exactly as the SOP"></label>
    <details><summary class="hint" style="cursor:pointer">Protocol steps this code stands for</summary><ol class="steps">${it.steps.map((x) => `<li>${esc(x)}</li>`).join("")}</ol></details>
  </div>`).join("") || `<div class="empty" style="padding:12px 0">No SOPs added yet. Search above, or fill from the transcript.</div>`;
  renderConcisePreview();
}
function conciseIssues() {
  const issues = [];
  if (!concise.mh.trim()) issues.push("Medical history not recorded");
  if (!concise.consent.trim()) issues.push("Consent not recorded");
  concise.items.forEach((it) => it.vars.filter((v) => v.tier === "R" && !(it.values[v.key] || "").trim()).forEach((v) => issues.push(`${sopLabel(it)}: ${v.label} missing`)));
  return issues;
}
function conciseText() {
  const L = ["CONCISE RECORD (SOP-referenced)", `Date: ${fmtDate($("aDate").value)}${$("aClin").value.trim() ? `   Clinician: ${$("aClin").value.trim()}` : ""}`, "", ];
  const mh = concise.mh.trim();
  if (mh) L.push(/^(?:MH|medical history)\b/i.test(mh) ? mh : `${profile.abbrev === false ? "Medical history" : "MH"}: ${mh}`);
  if (concise.consent.trim()) L.push(`Consent: ${concise.consent.trim()}`);
  concise.items.forEach((it) => {
    const parts = it.vars.map((v) => { const val = (it.values[v.key] || "").trim(); return val ? `${v.label}: ${val}` : null; }).filter(Boolean);
    L.push(`${sopLabel(it)} (${it.title})${parts.length ? " – " + parts.join("; ") : ""}.`);
    if (it.deviation.trim()) L.push(`  Patient-specific: ${it.deviation.trim()}`);
  });
  if (concise.additional.trim()) L.push("", `Additional information: ${concise.additional.trim()}`);
  return L.join("\n");
}
function conciseFields(c) { const f = { mh: c.mh, consent: c.consent, additional: c.additional }; c.items.forEach((it, i) => { f["d" + i] = it.deviation; Object.entries(it.values).forEach(([k, v]) => { f[i + "_" + k] = v; }); }); return f; }
function conciseProFix(c) { c.mh = proWording(c.mh).fixed; c.consent = proWording(c.consent).fixed; c.additional = proWording(c.additional).fixed; c.items.forEach((it) => { it.deviation = proWording(it.deviation).fixed; /* structured clinical values are retained verbatim */ }); }
function renderConcisePreview() {
  $("cPreview").textContent = conciseText();
  const overdue = concise.items.filter((it) => { const s = sopById(it.sopId); return s && reviewOverdue(s); }).length;
  $("cPills").innerHTML = (concise.isExample ? `<span class="example-tag">Example</span>` : "") + `<span class="pill info">${concise.items.length} ${concise.items.length === 1 ? "SOP" : "SOPs"} cited</span>` +
    (overdue ? `<span class="pill warn">${overdue} SOP review overdue</span>` : "");
}
function touched() { concise.isExample = false; scheduleConciseSave(); if (!$("cCritique").hidden && !$("cCritique").querySelector(".stale")) $("cCritique").insertAdjacentHTML("afterbegin", `<div class="stale">The record has changed since this check. Press Check record again.</div>`); }
// On-demand check for the concise record: required SOP details, MH and consent.
function checkConcise() {
  const c = $("cCritique"), issues = conciseIssues(), pro = proCheckFields(conciseFields(concise));
  const changes = [...new Set(pro.changes)], waffle = [...new Set(pro.waffle.map((w) => w.toLowerCase()))];
  c.innerHTML = `<div class="ch"><h3>Record check</h3><div class="tools"><button type="button" class="btn small" data-c-recheck>Check again</button><button type="button" class="btn small" data-c-close>Hide</button></div></div>
    ${issues.length ? `<div class="cg"><h4>Required details not recorded</h4><ul>${issues.map((x) => `<li class="imp"><span><span class="sev">Missing</span>${esc(x)}</span></li>`).join("")}</ul></div>` : `<div class="allclear">Medical history, consent and every required SOP detail are recorded.</div>`}
    ${changes.length || waffle.length ? `<div class="cg"><h4>Wording</h4><ul><li class="min"><span>${changes.length ? `${changes.length} ${changes.length === 1 ? "term" : "terms"} could be changed to standard clinical wording (${esc(changes.slice(0, 8).join(", "))}).` : ""}${waffle.length ? ` Informal wording to rephrase: ${esc(waffle.join(", "))}.` : ""}</span>${changes.length ? `<button type="button" class="btn small" data-c-fix>Apply</button>` : ""}</li></ul></div>` : ""}
    <div class="hint">Check every SOP cited matches what was actually done. This is a documentation check, not clinical advice.</div>`;
  c.hidden = false; c.scrollIntoView({ block: "nearest", behavior: "smooth" });
}
$("cCheck").addEventListener("click", checkConcise);
$("cCritique").addEventListener("click", (e) => {
  if (e.target.closest("[data-c-close]")) { $("cCritique").hidden = true; return; }
  if (e.target.closest("[data-c-recheck]")) { checkConcise(); return; }
  if (e.target.closest("[data-c-fix]")) { conciseProFix(concise); touched(); renderConcise(); checkConcise(); }
});

$("cMh").addEventListener("input", (e) => { concise.mh = e.target.value; touched(); renderConcisePreview(); });
$("cConsent").addEventListener("input", (e) => { concise.consent = e.target.value; touched(); renderConcisePreview(); });
$("cAdditional").addEventListener("input", (e) => { concise.additional = e.target.value; autoGrow(e.target); touched(); renderConcisePreview(); });
$("cItems").addEventListener("input", (e) => {
  const card = e.target.closest(".citem"); if (!card) return;
  const it = concise.items.find((x) => x.uid === card.dataset.uid), k = e.target.dataset.k;
  if (k === "__dev") it.deviation = e.target.value; else it.values[k] = e.target.value;
  touched(); renderConcisePreview();
});
$("cItems").addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  const i = concise.items.findIndex((x) => x.uid === b.closest(".citem").dataset.uid);
  if (b.dataset.act === "del") concise.items.splice(i, 1);
  if (b.dataset.act === "up" && i > 0) concise.items.splice(i - 1, 0, concise.items.splice(i, 1)[0]);
  if (b.dataset.act === "down" && i < concise.items.length - 1) concise.items.splice(i + 1, 0, concise.items.splice(i, 1)[0]);
  touched(); renderConcise();
});
$("cCopy").addEventListener("click", () => copyText(plainChars(conciseText()), "cCopyStatus", "cFallback", "Copied as plain text. Paste it into the patient's record or a Word document."));
$("cClear").addEventListener("click", () => {
  const b = $("cClear");
  if (concise.items.length && b.dataset.confirm !== "1") { b.dataset.confirm = "1"; b.textContent = "Press again to clear"; setTimeout(() => { b.dataset.confirm = ""; b.textContent = "Start again"; }, 4000); return; }
  b.dataset.confirm = ""; b.textContent = "Start again";
  concise = blankConcise(); $("cCritique").hidden = true; renderConcise(); setStatus("cSaveStatus", "");
});

// ---------- AI fill ----------
function buildConcisePrompt(source) {
  const bank = sopAll().map((s) => `- ${sopLabel(s)}: ${s.title}\n  Steps: ${s.steps.join(" ")}\n  Details to record: ${s.vars.length ? s.vars.map((v) => `${v.key} (${v.label}${v.tier === "R" ? ", required" : ""})`).join(", ") : "none"}`).join("\n");
  return `You are turning a UK dental appointment into a concise, SOP-referenced clinical record. The practice's standard operating protocols (SOPs) describe routine steps, so the record cites the SOP code instead of repeating those steps. A registered clinician will check it.

Rules:
1. Cite an SOP only if the source shows that procedure was actually done. Never cite an SOP for something only discussed or planned.
2. For each cited SOP, fill its details from the source, copying names, volumes, teeth, shades, batches and materials exactly as stated. Use null for anything not stated.
3. "deviation": anything done for that SOP that differs from or goes beyond its steps, or a complication (for example "tooth sectioned", "extra 1.1 ml buccal infiltration", "two sutures placed"). Empty string if none.
4. "uncovered": procedures or events with no matching SOP. Write each as a short complete clinical note line, because they must be recorded in full.
5. "mh" and "consent": as stated in the source, or null.
6. "additional": other patient-specific information worth recording (patient questions, advice given, plans, findings), concisely. Empty string if none.
7. ${proStyle(source)}
8. Don't add clinical advice, diagnoses or anything not in the source. Keep tokens such as [NAME_1] exactly as written.

SOP bank:
${bank}

Source:
"""
${source}
"""

Return only JSON: {"mh": string|null, "consent": string|null, "sops": [{"code": string, "values": {"key": string|null}, "deviation": string}], "uncovered": [string], "additional": string}`;
}
async function conciseFill(fromNote, opts = {}) {
  if(workspaceDeleting||cAbort)return;const epoch=workspaceEpoch;
  if (!sample) { setStatus("cStatus", "AI filling isn't available in this view. Search and insert SOPs by hand.", true); return; }
  let src;
  if (fromNote) {
    if (!note) { setStatus("cStatus", "There's no clinical note yet. Draft one first, or fill from the transcript.", true); return; }
    src = noteText(true);
  } else {
    src = $("transcript").value.trim();
    if (src.length < 40) { setStatus("cStatus", "Record the appointment or add the transcript first.", true); return; }
    setApptDate();
  }
  if (!opts.force && concise.items.length && !concise.isExample && $("cFromTranscript").dataset.confirm !== "1") {
    $("cFromTranscript").dataset.confirm = "1"; setTimeout(() => { $("cFromTranscript").dataset.confirm = ""; }, 5000);
    setStatus("cStatus", "This replaces the current concise record. Press again to continue.", true); return;
  }
  $("cFromTranscript").dataset.confirm = "";
  cAbort = new AbortController();
  $("cFromTranscript").disabled = $("cFromNote").disabled = true;
  setStatus("cStatus", spin("Matching the appointment to your SOPs…"), false, true);
  try {
    const out = await askJSON(buildConcisePrompt(redact(src).text), { signal: cAbort.signal, feature: "templates" });
    if(workspaceDeleting||epoch!==workspaceEpoch||cAbort.signal.aborted)return;
    const c = blankConcise();
    c.id = concise.isExample ? null : concise.id; c.createdAt = concise.isExample ? null : concise.createdAt;
    c.mh = reinsert(typeof out.mh === "string" ? out.mh : "") || "";
    c.consent = reinsert(typeof out.consent === "string" ? out.consent : "") || "";
    const unknown = [];
    (Array.isArray(out.sops) ? out.sops : []).slice(0, 20).forEach((x) => {
      const s = x && sopByCode(x.code); if (!s) { if (x && x.code) unknown.push(String(x.code)); return; }
      const values = {}; s.vars.forEach((v) => { const val = x.values && x.values[v.key]; if (typeof val === "string" && val.trim()) values[v.key] = reinsert(val.trim()); });
      c.items.push(newItem(s, values, reinsert(typeof x.deviation === "string" ? x.deviation : "")));
    });
    const unc = (Array.isArray(out.uncovered) ? out.uncovered : []).filter((x) => typeof x === "string" && x.trim()).map((x) => reinsert(x.trim()));
    const add = reinsert(typeof out.additional === "string" ? out.additional.trim() : "");
    c.additional = [add, unc.length ? "Not covered by an SOP: " + unc.join(" ") : ""].filter(Boolean).join("\n");
    conciseProFix(c);
    concise = c; $("cCritique").hidden = true; renderConcise(); saveConcise();
    const n = c.items.length;
    setStatus("cStatus", `${n} ${n === 1 ? "SOP" : "SOPs"} matched${unc.length ? `, ${unc.length} ${unc.length === 1 ? "step" : "steps"} with no SOP added as free text` : ""}${unknown.length ? `. Ignored unknown codes: ${unknown.join(", ")}` : ""}. Check every line before copying.`);
  } catch (e) { setStatus("cStatus", aiErrorMessage(e, cAbort.signal)[0], true); }
  finally { $("cFromTranscript").disabled = $("cFromNote").disabled = false; cAbort = null; }
}
$("cFromTranscript").addEventListener("click", () => conciseFill(false));
$("cFromNote").addEventListener("click", () => conciseFill(true));
// ---------- Saving (shares the 7-day private store) ----------
function conciseDoc() {
  return { type: "note", kind: "concise", templateName: "Concise SOP note (beta)", concise: { mh: concise.mh, consent: concise.consent, additional: concise.additional, items: concise.items }, apptDate: $("aDate").value, clinician: $("aClin").value.slice(0, 80), createdAt: concise.createdAt, updatedAt: new Date().toISOString() };
}
function scheduleConciseSave() { if (workspaceDeleting || !notesCol || !concise || concise.isExample) return; clearTimeout(cSaveTimer); setStatus("cSaveStatus", "Saving…"); cSaveTimer = setTimeout(saveConcise, 1200); }
async function saveConcise() {
  clearTimeout(cSaveTimer);
  if (workspaceDeleting || !notesCol || !concise || concise.isExample || deletedHere.has(concise.id)) return;
  if (cSaving) { cSaveAgain = true; return; }
  cSaving = true;
  try {
    if (!concise.id) concise.id = "c" + Date.now() + Math.random().toString(36).slice(2, 6);
    if (!concise.createdAt) concise.createdAt = new Date().toISOString();
    await notesCol.doc(concise.id).set(conciseDoc());
    setStatus("cSaveStatus", `Saved to your notes. Deletes automatically on ${fmtDay(expiryOf(concise.createdAt))}.`);
  } catch (e) { setStatus("cSaveStatus", "Couldn't save. Copy the record before closing the page.", true); }
  finally { cSaving = false; if (cSaveAgain) { cSaveAgain = false; saveConcise(); } }
}
window.conciseStopSaving=()=>{clearTimeout(cSaveTimer);cSaveAgain=false;if(cAbort)cAbort.abort();};
window.conciseClearSession=()=>{window.conciseStopSaving();concise=blankConcise();concise.isExample=true;$("cCritique").hidden=true;renderConcise();};
function openConcise(s) {
  const src = s.concise || {};
  concise = { id: s.id, createdAt: s.createdAt, mh: String(src.mh || ""), consent: String(src.consent || ""), additional: String(src.additional || ""), isExample: false,
    items: (Array.isArray(src.items) ? src.items : []).filter((it) => it && it.code).map((it) => ({ uid: "i" + Math.random().toString(36).slice(2, 9), sopId: String(it.sopId || ""), code: String(it.code), title: String(it.title || ""), version: String(it.version || ""), vars: Array.isArray(it.vars) ? it.vars.filter((v) => v && v.key && v.label) : [], steps: Array.isArray(it.steps) ? it.steps.filter((x) => typeof x === "string") : [], values: it.values && typeof it.values === "object" ? { ...it.values } : {}, deviation: String(it.deviation || "") })) };
  setApptDate(s.apptDate);
  $("tab-concise").hidden = false; $("cCritique").hidden = true; renderConcise(); showTab("concise");
  setStatus("cSaveStatus", `Opened from your saved notes. Deletes automatically on ${fmtDay(expiryOf(s.createdAt))}.`);
}

// ---------- Beta toggle ----------
// On: every note drafted from now on cites the SOP set in place of routine steps.
// SOP notes are switched off until the SOP set is formally finalised. Set to true to bring back the top-bar
// switch and the SOP note switch; nothing else needs changing.
window.SOP_LIVE = false;
function setBeta(on, persist) {
  betaOn = !!on && window.SOP_LIVE;
  $("betaToggle").setAttribute("aria-pressed", String(betaOn));
  $("betaToggle").innerHTML = `<span class="lg">Concise </span>SOP notes<span class="lg"> (beta)</span>: ${betaOn ? "On" : "Off"}`;
  $("betaToggle").title = betaOn ? "New notes cite your SOPs in place of routine steps. Click to switch off." : "Switch on to have new notes cite your SOPs in place of routine steps.";
  if (persist) { betaSaved = betaOn; saveSettings(); }
}
$("betaToggle").addEventListener("click", () => {
  setBeta(!betaOn, true);
  setStatus("status", betaOn ? "SOP notes on: new notes cite your SOP set in place of routine steps. Use the SOP note switch to change a note already drafted." : "SOP notes off: new notes are written in full.");
});
// Only react when the saved choice itself changes, so a tab opened for one conversion stays open.
function sopApplySettings(data) {
  if (typeof data.betaSOP !== "boolean" || data.betaSOP === betaRemote) return;
  betaRemote = betaSaved = data.betaSOP;
  const want = data.betaSOP || profile.defaultMode === "concise";
  if (want !== betaOn) setBeta(want, false);
}

// ---------- SOP set management ----------
const isStdCode = (code) => SOP_STARTER.some((x) => sopKey(x.code) === sopKey(code));
function renderSopBank() {
  const all = sopAll().slice().sort((a, b) => a.code.localeCompare(b.code, "en", { numeric: true }));
  const q = ($("sopBankSearch") ? $("sopBankSearch").value : "").toLowerCase().trim();
  const shown = q ? all.filter((s) => `${s.code} ${s.title} ${s.keywords} ${s.steps.join(" ")}`.toLowerCase().includes(q)) : all;
  const yours = sopPractice.length;
  $("sopBankCount").textContent = `${all.length} SOPs${yours ? ` · ${yours} edited or added by you` : ""}`;
  $("sopBank").innerHTML = shown.map((s) => `<div class="bankrow" data-id="${esc(s.id)}">
    <div class="bh"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="code">${esc(sopLabel(s))}</span><b style="font-weight:600">${esc(s.title)}</b> <span class="hint">v${esc(s.version)}</span>
      ${s.practice ? `<span class="pill ok" style="font-size:11px">${isStdCode(s.code) ? "Your version" : "Your SOP"}</span>` : ""}${reviewOverdue(s) ? `<span class="pill warn" style="font-size:11px">Review overdue</span>` : ""}</div>
      <div class="tools"><button type="button" class="btn small" data-act="edit">Edit</button></div></div>
    ${s.practice && (s.author || s.approvedBy || s.reviewBy) ? `<div class="hint">${[s.author && "Author: " + esc(s.author), s.approvedBy && "Approved by: " + esc(s.approvedBy), s.reviewBy && "Review by: " + esc(fmtDate(s.reviewBy))].filter(Boolean).join(" · ")}</div>` : ""}
    <details><summary class="hint" style="cursor:pointer">Steps this code stands for, and what is still recorded each time</summary><ol class="steps">${s.steps.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>${s.vars.length ? `<div class="hint" style="margin-top:4px">Recorded each time: ${s.vars.map((v) => esc(v.label) + (v.tier === "R" ? " *" : "")).join(", ")}</div>` : ""}</details>
  </div>`).join("") || `<div class="hint">No SOP matches "${esc(q)}".</div>`;
}
if ($("sopBankSearch")) $("sopBankSearch").addEventListener("input", renderSopBank);
$("sopBank").addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  const s = sopById(b.closest(".bankrow").dataset.id); if (!s) return;
  openSopEditor(s.practice ? s : { ...s, docId: null, practice: false, author: "", approvedBy: "", reviewBy: "" });
});
$("sopNew").addEventListener("click", () => openSopEditor({ code: "", title: "", version: "1.0", keywords: "", steps: [], vars: [], author: "", approvedBy: "", reviewBy: "" }));
function openSopEditor(s) {
  sopEditing = { docId: s.docId || null, vars: s.vars.map((v) => ({ ...v })) };
  $("seCode").value = s.code; $("seTitle").value = s.title; $("seVersion").value = s.version || "1.0";
  $("seAuthor").value = s.author || ""; $("seApproved").value = s.approvedBy || ""; $("seReview").value = s.reviewBy || "";
  $("seKeywords").value = s.keywords || ""; $("seSteps").value = s.steps.join("\n");
  $("sopEditorTitle").textContent = sopEditing.docId ? `Edit ${s.code}` : s.code ? `Edit ${s.code} (saved as your version)` : "New SOP";
  $("seDelete").hidden = !sopEditing.docId;
  $("seDelete").textContent = sopEditing.docId && isStdCode(s.code) ? "Go back to the standard SOP" : "Delete SOP";
  setStatus("seStatus", sopCol ? "" : "Saving needs you to be signed in to claude.ai. Without it, the SOP lasts until you close the page.");
  renderSeVars(); $("sopEditor").hidden = false; $("sopBank").before($("sopEditor")); $("sopEditor").scrollIntoView({ behavior: "smooth", block: "start" });
}
function renderSeVars() {
  $("seVars").innerHTML = sopEditing.vars.map((v, i) => `<div class="editor-row" data-i="${i}" style="grid-template-columns:1.2fr 1.2fr 120px auto">
    <input type="text" data-k="label" value="${esc(v.label)}" aria-label="Detail name" placeholder="e.g. Shade">
    <input type="text" data-k="hint" value="${esc(v.hint || "")}" aria-label="Hint" placeholder="Hint (optional)">
    <select data-k="tier" aria-label="Tier">${["R", "C", "G"].map((k) => `<option value="${k}"${v.tier === k ? " selected" : ""}>${TIERS[k].label}</option>`).join("")}</select>
    <button type="button" class="btn small" data-act="del">Remove</button></div>`).join("") || `<div class="hint">No details yet. Add the things that change patient to patient, such as tooth, material or shade.</div>`;
}
["input", "change"].forEach((ev) => $("seVars").addEventListener(ev, (e) => { const r = e.target.closest(".editor-row"); if (!r || !e.target.dataset.k) return; sopEditing.vars[+r.dataset.i][e.target.dataset.k] = e.target.value; }));
$("seVars").addEventListener("click", (e) => { const b = e.target.closest("[data-act=del]"); if (!b) return; sopEditing.vars.splice(+b.closest(".editor-row").dataset.i, 1); renderSeVars(); });
$("seAddVar").addEventListener("click", () => { sopEditing.vars.push({ key: "", label: "", tier: "R", hint: "" }); renderSeVars(); const ins = $("seVars").querySelectorAll("input[data-k=label]"); ins[ins.length - 1].focus(); });
$("seCancel").addEventListener("click", () => { sopEditing = null; $("sopEditor").hidden = true; });
$("seSave").addEventListener("click", async () => {
  const code = $("seCode").value.trim(), title = $("seTitle").value.trim();
  const steps = $("seSteps").value.split("\n").map((x) => x.trim()).filter(Boolean);
  if (!code || !title) { setStatus("seStatus", "Give the SOP a code and a procedure name.", true); return; }
  if (!steps.length) { setStatus("seStatus", "Add at least one protocol step.", true); return; }
  const clash = sopPractice.map(sopClean).find((s) => sopKey(s.code) === sopKey(code) && s.docId !== sopEditing.docId);
  if (clash) { setStatus("seStatus", `${code} is already used by "${clash.title}". Choose another code.`, true); return; }
  const used = new Set();
  const vars = sopEditing.vars.filter((v) => (v.label || "").trim()).map((v) => { let k = slug(v.label), n = 2; while (used.has(k)) k = slug(v.label) + "_" + n++; used.add(k); return { key: k, label: v.label.trim(), tier: ["R", "C", "G"].includes(v.tier) ? v.tier : "C", hint: (v.hint || "").trim() }; });
  const body = { code, title, version: $("seVersion").value.trim() || "1.0", author: $("seAuthor").value.trim(), approvedBy: $("seApproved").value.trim(), reviewBy: $("seReview").value, keywords: $("seKeywords").value.trim(), steps, vars, updatedAt: new Date().toISOString() };
  if (!sopCol) { const docId = sopEditing.docId || "local" + Date.now(); sopPractice = sopPractice.filter((d) => d.docId !== docId).concat([{ ...body, docId }]); sopEditing = null; $("sopEditor").hidden = true; renderSopBank(); renderSopResults(); return; }
  $("seSave").disabled = true; setStatus("seStatus", spin("Saving…"), false, true);
  try {
    const ref = sopEditing.docId ? sopCol.doc(sopEditing.docId) : sopCol.doc();
    await ref.set(body);
    if (!sopPractice.some((d) => d.docId === ref.id)) sopPractice.push({ ...body, docId: ref.id });
    sopEditing = null; $("sopEditor").hidden = true; renderSopBank(); renderSopResults();
  } catch (e) { setStatus("seStatus", e && e.code === "invalid_argument" ? "You don't have permission to change the practice SOP bank. Ask the owner to make you an editor." : "Couldn't save. Try again.", true); }
  finally { $("seSave").disabled = false; }
});
$("seDelete").addEventListener("click", async () => {
  const b = $("seDelete"); if (!sopEditing || !sopEditing.docId) return;
  if (b.dataset.confirm !== "1") { b.dataset.confirm = "1"; b.textContent = "Press again to delete"; setTimeout(() => { b.dataset.confirm = ""; b.textContent = "Delete SOP"; }, 4000); return; }
  try { if (sopCol && !sopEditing.docId.startsWith("local")) await sopCol.doc(sopEditing.docId).delete(); sopPractice = sopPractice.filter((d) => d.docId !== sopEditing.docId); sopEditing = null; $("sopEditor").hidden = true; renderSopBank(); renderSopResults(); }
  catch (e) { setStatus("seStatus", "Couldn't delete. Try again.", true); }
});

function sopDbReady(d) {
  sopCol = d.collection("sops");
  sopCol.onSnapshot((snap) => {
    sopPractice = snap.docs.filter((x) => x.exists).map((x) => ({ ...x.data(), docId: x.id }));
    renderSopBank(); renderSopResults(); if (concise) renderConcisePreview();
  }, () => {});
}

// ---------- Init ----------
concise = exampleConcise(); conciseProFix(concise);
renderConcise(); renderSopResults(); renderSopBank();
if (typeof profile !== "undefined" && profile.defaultMode === "concise") setBeta(true, false);

// ================= SOP notes in the clinical note =================
// The drafting rule: routine steps covered by an SOP are cited by code, never written out.
function sopBankText() {
  return sopAll().map((s) => `- ${sopLabel(s)}: ${s.title}. Covers: ${s.steps.join(" ")} Still record: ${s.vars.length ? s.vars.map((v) => v.label).join(", ") : "nothing extra"}.`).join("\n");
}
function sopPromptRule(n) {
  return `${n ? n + ". " : ""}SOP-referenced recording is switched on. The practice's standard operating protocols (SOPs) below cover routine steps. When the transcript shows a procedure covered by an SOP was done today, don't write out its routine steps: name it by its SOP label exactly as listed (for example "SOP LA" or "SOP 1"), adding the key agent or material in brackets where there is one, then record only the details that SOP lists under "Still record" and anything that differed from it or went wrong. Never write a version number or a "DM-" code. For example "SOP LA (articaine): 4% 1:100,000, 2.2 ml buccal infiltration UR6." or "UR6 crown prep, SOP CRP (e.max): shade A2. Scan and bite sent to the lab." Use the SOP for MH, consent and the soft tissue examination only when nothing out of the ordinary was said. Cite an SOP only for what was actually done, never for something discussed or planned. Findings, diagnoses, discussion, the patient's questions and decisions, the treatment plan, and anything not covered by an SOP are written in full as usual.
SOPs:
${sopBankText()}`;
}
// The SOPs a note cites ("SOP LA", or an older "DM-LA v1.0"), for the count shown after converting.
function sopCodesIn(text) {
  const all = sopAll(), found = [];
  all.forEach((s) => { const k = escRe(String(s.code).replace(/^(?:SOP[\s-]*|DM-)/i, "").trim()); if (k && new RegExp(`(^|[^A-Za-z0-9-])(?:SOP[\\s-]*|DM-)${k}(?![A-Za-z0-9])`, "i").test(text) && !found.includes(s)) found.push(s); });
  return found;
}
// No "SOPs cited" line at the end of the note any more: this only tidies older notes (old footer and codes).
function sopFooter(body) {
  return String(body || "").replace(/\n*SOPs cited:[^\n]*(\n[^\n]*held in the practice SOP (?:set|bank)[^\n]*)?\s*$/i, "").replace(/\s+$/, "")
    .replace(/\bDM-([A-Za-z0-9]+)(?:\s+v\d+(?:\.\d+)*)?/g, "SOP $1"); // older notes: "DM-LA v1.0" reads "SOP LA"
}
window.sopFooter = sopFooter;
window.sopPromptRule = sopPromptRule;

// The SOP note switch beside Dental abbreviations: the same note, full or SOP-referenced.
// Both versions are kept, so switching back is instant; only the first switch each way uses AI.
let sopBusy = null;
function sopSwitchSync() {
  const sw = $("sopToggle"); if (!sw) return;
  sw.checked = !!(note && note.sopMode);
  if (!window.SOP_LIVE) {
    // Off for now. A note already in SOP form can still be switched back to the full note.
    sw.disabled = !(note && note.sopMode) || !!sopBusy || (!sample && !note.alt);
    sw.closest(".switch").classList.toggle("soon", !(note && note.sopMode));
    sw.closest(".switch").title = note && note.sopMode ? "Switch off for the full note." : "SOP notes are coming soon, once the SOP set has been finalised.";
    return;
  }
  sw.disabled = !note || !!sopBusy || (!sample && !(note && note.alt));
  sw.closest(".switch").title = !note ? "Draft a note first" : note.sopMode ? "This note cites your SOPs. Switch off for the full note." : "Switch on to cite your SOPs in place of routine steps, so the note is shorter";
}
window.sopSwitchSync = sopSwitchSync;
function buildSopConvertPrompt(src) {
  return `You are shortening a UK dental clinical record by citing the practice's standard operating protocols (SOPs) in place of routine steps, to reduce note bloat. A registered clinician will check it.

Rules:
1. Where the note shows a procedure covered by an SOP was done, replace the sentences that only describe that SOP's routine steps with one line naming it by its SOP label exactly as listed (for example "SOP LA" or "SOP 1"), with the key agent or material in brackets where there is one, followed by the details that SOP lists under "Still record" and anything that differed from it. Never write a version number or a "DM-" code. For example "SOP LA (articaine): 4% 1:100,000, 2.2 ml buccal infiltration UR6."
2. Cite an SOP only for what the note shows was done, never for something discussed or planned.
3. Keep every heading and everything patient-specific exactly: findings, measurements, teeth, materials, shades, batches, the patient's words, discussion, decisions, the treatment plan, flags and anything not covered by an SOP. Never add information that isn't in the note.
4. Keep the layout: each heading starts a line ("Heading: text"), each sentence on its own line, treatment plan items as "- " lines, a blank line between headings.
5. Keep tokens such as [NAME_1] exactly as written. ${typeof proStyle === "function" ? proStyle(src) : ""}

SOPs:
${sopBankText()}

Note:
"""
${src}
"""

Return only JSON: {"text": string}`;
}
function buildSopExpandPrompt(src) {
  return `You are rewriting a UK dental clinical record that cites the practice's standard operating protocols (SOPs) as a full record. A registered clinician will check it.

Rules:
1. Expand a cited SOP only into details explicitly documented as performed in the source note. Retain the citation where individual steps are not documented; never infer routine steps occurred.
2. Keep every heading and everything else exactly as written. Never add information that isn't in the note or the SOP steps.
3. Keep the layout: each heading starts a line ("Heading: text"), each sentence on its own line, treatment plan items as "- " lines, a blank line between headings. Leave out any "SOPs cited" line.
4. Keep tokens such as [NAME_1] exactly as written. ${proStyle(src)}

SOPs:
${sopBankText()}

Note:
"""
${src}
"""

Return only JSON: {"text": string}`;
}
async function sopSwitch(on) {
  if (!note || on === !!note.sopMode) { sopSwitchSync(); return; }
  const snap = () => ({ fields: { ...(note.fields || {}) }, ...(typeof note.text === "string" ? { text: note.text } : {}) });
  const restore = (v) => { note.fields = { ...(v.fields || {}) }; if (typeof v.text === "string") note.text = v.text; else delete note.text; };
  const want = on ? "sop" : "full";
  if (note.alt && note.alt.mode === want) {
    const cur = snap(); restore(note.alt); note.alt = { mode: on ? "full" : "sop", ...cur }; note.sopMode = on;
    renderNote(); scheduleSave(); if (typeof markCritiqueStale === "function") markCritiqueStale();
    setStatus("copyStatus", on ? "Showing the SOP version of this note." : "Showing the full note.");
    return;
  }
  if (!sample) { sopSwitchSync(); setStatus("copyStatus", "AI isn't available in this view, so the note can't be converted.", true); return; }
  const ctrl = sopBusy = new AbortController();
  const wrap = $("sopToggle").closest(".switch"); wrap.classList.add("busy"); sopSwitchSync();
  setStatus("copyStatus", spin(on ? "Citing your SOPs in place of routine steps…" : "Writing the full note…"), false, true);
  try {
    const src = redact(noteBody().replace(/\n*SOPs cited:[^\n]*$/i, "")).text;
    const out = await askJSON(on ? buildSopConvertPrompt(src) : buildSopExpandPrompt(src), useModel("templates", { signal: ctrl.signal, effort: "low" }));
    let text = reinsert(String((out && out.text) || "").trim());
    if (!text) throw new Error("empty");
    text = proWording(text).fixed;
    const cur = snap();
    note.alt = { mode: on ? "full" : "sop", ...cur };
    note.text = on ? sopFooter(text) : text.replace(/\n*SOPs cited:[^\n]*$/i, "");
    note.sopMode = on;
    renderNote(); scheduleSave(); if (typeof markCritiqueStale === "function") markCritiqueStale();
    const n = on ? sopCodesIn(note.text).length : 0;
    setStatus("copyStatus", on ? (n ? `${n} ${n === 1 ? "SOP" : "SOPs"} cited. Check each one matches what was done.` : "Nothing in this note matched an SOP, so it is unchanged.") : "Full note written from your SOP steps. Check it before copying.");
  } catch (e) {
    if (!ctrl.signal.aborted) setStatus("copyStatus", aiErrorMessage(e, ctrl.signal)[0], true);
  } finally { sopBusy = null; wrap.classList.remove("busy"); sopSwitchSync(); }
}
$("sopToggle").addEventListener("change", (e) => { if (!window.SOP_LIVE && e.target.checked) { e.target.checked = false; return; } sopSwitch(e.target.checked); });
sopSwitchSync();
