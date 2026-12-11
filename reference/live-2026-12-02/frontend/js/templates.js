// Record-keeping criteria and appointment templates.
// Tiers: R = record every time, C = record if it happened, G = good practice.

window.SOURCES = {
  GDC: { name: "GDC Standards for the Dental Team, standard 4.1 (records)", url: "https://standards.gdc-uk.org/pages/principle4/principle4.aspx" },
  GDC3: { name: "GDC Standards for the Dental Team, principle 3 (consent)", url: "https://standards.gdc-uk.org/" },
  CQC: { name: "CQC Dental mythbuster 8: dental care records", url: "https://www.cqc.org.uk/guidance-providers/dentists/dental-mythbuster-8-dental-care-records" },
  NICE: { name: "NICE CG19 Dental checks: intervals between oral health reviews", url: "https://www.nice.org.uk/guidance/cg19/chapter/recommendations" },
  PRACTICE: { name: "Your practice's own criteria", url: null },
};

window.TIERS = {
  R: { label: "Required", desc: "Record at every appointment of this type" },
  C: { label: "If done", desc: "Record whenever it happened" },
  G: { label: "Good practice", desc: "Recommended, not mandatory" },
};

// Criteria come from the GDC and CQC only. Treatment-specific sections fall under GDC 4.1 (a complete
// and accurate record of the treatment provided); everything else is attributed to the source that sets it.
const ONLY = (src) => [...new Set((src || ["GDC"]).map((x) => (x === "GDC3" || x === "CQC" || x === "GDC" ? x : x === "PRACTICE" || x === "NICE" ? x : x === "SPEC" ? "GDC" : "CQC")))];
// Anatomical checklist, not an assertion that these sites were examined.
window.DN_SOFT_TISSUE_SITES = "lips, labial and buccal mucosa, gingivae, tongue, floor of mouth, palate and oropharynx";
window.DN_SOFT_TISSUE_LABEL = `Soft tissues (${window.DN_SOFT_TISSUE_SITES})`;
window.DN_SOFT_TISSUE_RULE = `Site checklist: ${window.DN_SOFT_TISSUE_SITES}. Record only explicitly stated examination findings and the oral cancer screening outcome if stated. Preserve site-specific detail where supplied (e.g. lateral tongue, hard/soft palate or retromolar region). An overall normal soft-tissue finding remains an overall finding; do not infer that individual sites were examined or individually normal. If the clinician explicitly states that the soft-tissue examination was unremarkable, normal, or that no abnormalities were detected, record NAD (do not repeat the heading). If only completion of the soft-tissue examination is explicitly stated with no outcome, record exactly "Soft tissue examination performed; findings not stated." Where the structured response requests softTissueExamQuote, include verbatim source evidence for that completion. Do not include this sentinel if any abnormal finding was stated. Never infer NAD, completion of screening or normality from silence or appointment type. If nothing was stated, return null. The checklist is a heading, not clinical evidence; do not repeat it in the findings.`;
const F = (id, label, hint, tier, src, mono) => ({ id, label, hint: id === "io" ? [window.DN_SOFT_TISSUE_RULE, hint].filter(Boolean).join(" ") : (hint || ""), tier, src: ONLY(src), mono: !!mono, ...(id === "io" ? { siteChecklist: true } : {}) });

window.CORE_START = [
  F("attendance", "Reason for attendance & complaints", "why the patient attended and any complaints, in the patient's own words where possible", "R", ["CQC"]),
  F("mh", "Medical history checked & updated", "changes, medications, allergies, or 'no changes'", "R", ["GDC", "CQC"]),
];
window.CORE_CONSENT = [
  F("options", "Options, risks, benefits & costs discussed", "including no treatment; NHS and private options kept separate", "C", ["GDC3", "CQC"]),
  F("consent", "Consent", "verbal or written; the patient's questions and understanding", "C", ["GDC3", "CQC"]),
];
window.CORE_END = [
  F("la", "Local anaesthetic", "agent and concentration, volume, technique/site; batch and expiry only if said", "C", ["CQC"], 1),
  F("materials", "Materials & products", "manufacturer, product, batch number, shade", "C", ["CQC"], 1),
  F("xrays", "Radiographs", "views, justification, report of findings by tooth, quality grade (A/N)", "C", ["CQC"], 1),
  F("rx", "Prescriptions", "drug, dose, frequency, duration and justification", "C", ["CQC"], 1),
  F("poi", "Post-op instructions & risks", "instructions given, verbal or written", "C", ["CQC"]),
  F("prevention", "Preventive advice", "Delivering Better Oral Health advice given", "G", ["CQC"]),
  F("referral", "Referral", "to whom, why, and how urgent", "C", ["GDC"]),
  F("deviation", "Anything different from usual protocol", "patient-specific changes, complications, departures from the practice SOP", "C", ["CQC"]),
  F("team", "Team present", "dental nurse and any other team members", "G", ["CQC"]),
  F("next", "Next appointment", "what happens next and when", "R", ["CQC"]),
];

const EXAM_END = ["xrays", "materials", "rx", "prevention", "referral", "team", "next"];

// ================= Examination layout (recall examination) =================
// Laid out the way the clinician writes an examination record: one line per item, sections with "- " items,
// and the treatment plan grouped and numbered. Sections follow GDC standard 4.1, CQC (Regulation 17,
// dental mythbuster 8), IR(ME)R for radiographs and NICE CG19 for recall.
// sec: the section heading the item sits under; sub: its label inside the section ("" = no label, one bullet per line);
// keep: always printed, empty if not said, so the clinician can fill it; dflt: written when nothing was said
// (listed in the check flags so the clinician confirms it); dash: false prints the section's items without "- ".
const XF = (id, label, hint, tier, src, o) => ({ ...F(id, label, hint, tier, src), ...(o || {}) });
window.EXAM_LAYOUT = [
  XF("attendance", "Reason for attendance", "why the patient attended, e.g. \"Routine examination and hygiene appointment.\" Complaints go under Complaints, not here", "R", ["CQC"], { keep: true }),
  XF("team", "Team members present", "names and roles of the team members present where said, e.g. \"Esther (nurse).\"; otherwise the role, e.g. \"Dental nurse.\"", "G", ["CQC"], { keep: true }),
  XF("complaint", "Complaints", "the patient's complaints, in their own words where useful; \"Nil.\" when the patient had none", "R", ["CQC"], { keep: true }),
  XF("lastvisit", "Last dental visit", "when the patient was last seen and for what, e.g. 6/12 examination, only if said", "G", ["CQC"], { keep: true }),
  XF("mh", "Medical history", "checked and updated: changes, medications, allergies; e.g. \"Medical history checked verbally. No changes reported.\"", "R", ["GDC", "CQC"]),
  XF("social", "Alcohol units/tobacco use", "alcohol and tobacco use only if discussed, with amounts where given (e.g. units a week, cigarettes a day); otherwise leave empty", "G", ["CQC"], { keep: true }),
  XF("occupation", "Occupation", "only if said", "G", ["CQC"], { keep: true }),
  XF("ocrisk", "Oral cancer risk", "Oral cancer risk level only if the clinician stated it; record stated risk factors under history and flag missing assessment.", "R", ["CQC"], { keep: true }),
  XF("anxiety", "Dental anxiety", "Record stated dental anxiety and patient-reported experiences; severity only if clinician explicitly stated it.", "G", ["CQC"], { keep: true }),
  XF("tmj", "TMJ exam", "TMJ findings", "R", ["CQC"], { sec: "Extra-oral examination", sub: "TMJ exam", dash: false }),
  XF("eo", "Skin/lymph nodes/glands", "Record extra-oral examination and findings explicitly stated; never infer normal findings from silence.", "R", ["CQC"], { sec: "Extra-oral examination", sub: "Skin/lymph nodes/glands", dash: false }),
  XF("io", "Soft tissues & oral cancer screening", "Distinguish soft-tissue findings from the separately stated screening outcome.", "R", ["CQC"], { sec: "Intra-oral examination", sub: window.DN_SOFT_TISSUE_LABEL, keep: true }),
  XF("occlusion", "Occlusion", "e.g. canine guidance, only if said", "G", ["CQC"], { sec: "Intra-oral examination", sub: "Occlusion", keep: true }),
  XF("bpe", "BPE", "the six sextant scores as a grid without spaces, e.g. 222/323, with any related finding by tooth, e.g. \"Borderline pocketing LR7, LR6 lingually.\"; \"BPE recorded.\" if a BPE was done but the scores were not said", "R", ["CQC"], { sec: "Intra-oral examination", sub: "BPE", keep: true }),
  XF("perio", "Periodontal condition", "plaque, calculus (\"significant deposits\" where heavy, with the site), staining, gingival inflammation and erythema, BOP, recession, symptoms the patient reported, and family history of periodontal disease. Calculus or plaque the clinician linked to cleaning technique goes under oral hygiene, not here", "C", ["CQC"], { sec: "Intra-oral examination", sub: "Periodontal condition" }),
  XF("oh", "Oral hygiene", "Record clinician-stated oral hygiene standard and specific findings and advice; do not assign a grade.", "G", ["CQC"], { sec: "Oral hygiene/Brushing", sub: "" }),
  XF("idc", "ID cleaning", "interdental cleaning habits and advice, e.g. \"Nil. Floss or TePe recommended.\"", "G", ["CQC"], { sec: "Oral hygiene/Brushing", sub: "ID cleaning", keep: true }),
  XF("diet", "Diet", "diet and sugar or acid intake, only if said", "G", ["CQC"], { sec: "Oral hygiene/Brushing", sub: "Diet" }),
  XF("wear", "Wear risk factor", "Record clinician-stated wear risk and type only. Preserve stated uncertainty.", "R", ["CQC"], { sec: "Risk assessment", sub: "Wear risk factor" }),
  XF("periorisk", "Perio risk", "Record clinician-stated periodontal risk and reasons only. Do not infer from BPE or BOP.", "R", ["CQC"], { sec: "Risk assessment", sub: "Perio risk", keep: true }),
  XF("cariesrisk", "Caries risk", "Record clinician-stated caries risk and reasons only.", "R", ["CQC"], { sec: "Risk assessment", sub: "Caries risk", keep: true }),
  XF("xrays", "Radiographs", "Record views, number, justification, report and quality grade only where explicitly supplied. No inferred grade, guideline claim or view. Distinguish taken today from reviewed.", "C", ["CQC"], { sec: "Radiographs", sub: "", mono: true }),
  XF("bw", "Bitewings", "whether bitewings are due and when, e.g. \"Due in 12 months. No radiographs indicated today.\"", "C", ["CQC"], { sec: "Radiographs", sub: "Bitewings" }),
  XF("records", "Digital records", "one line each, only for what was done today: a digital (intra-oral) scan as \"Digital scan done as part of new patient records.\" or \"Digital scan done as part of examination.\"; clinical photographs as \"Clinical photographs collected and added to patient file.\" Clinical photographs means photographs taken with a camera (often with retractors), only when the transcript shows they were taken; the scanner capturing many images or photos is part of the scan, not clinical photographs. Findings from a scan comparison go under clinical findings, not here", "C", ["CQC"], { sec: "Digital records", sub: "" }),
  XF("caries", "Caries", "caries noted clinically or on radiographs, by tooth only where the tooth was named, with what will confirm a suspected lesion, e.g. \"Possible caries at the margin of the UL6 restoration (to be inspected clinically when UL7 is restored).\" or \"No caries noted clinically.\" Leave out findings that name no tooth and flag them", "R", ["CQC"], { sec: "Clinical findings", sub: "Caries" }),
  XF("restorations", "Restorations", "existing restorations and whether they are sound, by tooth only where the tooth was named", "R", ["CQC"], { sec: "Clinical findings", sub: "Restorations" }),
  XF("charting", "Other findings", "Record stated hard tissue findings. Distinguish extracted, congenitally absent, avulsed and otherwise absent teeth; do not infer cause.", "C", ["CQC"], { sec: "Clinical findings", sub: "", mono: true }),
  XF("diagnosis", "Diagnosis", "the findings restated as diagnoses in diagnostic terms, one per line, only as the clinician stated them, e.g. \"Failed composite restoration UL7.\", \"Generalised calculus with gingivitis.\", \"Possible recurrent caries UL6.\" Never list normal or negative findings (no periapical infection, sound crowns) as diagnoses", "R", ["CQC"], { sec: "Diagnosis", sub: "" }),
  XF("treatment", "Treatment provided today", "procedures carried out today only, e.g. \"Debridement, calculus removal and polish.\", \"Hand instrumentation and ultrasonic scaling.\", \"LA offered; patient declined.\" Radiographs, photographs and scans are not listed here (scans and photographs go under Digital records). Leave out anything whose wording in the transcript was garbled or uncertain (for example a product name that makes no sense) and flag it", "C", ["CQC"], { sec: "Treatment provided today", sub: "" }),
  XF("rx", "Prescriptions", "drug, dose, frequency, duration and justification", "C", ["CQC"], { sec: "Treatment provided today", sub: "Prescriptions", mono: true }),
  XF("materials", "Materials", "manufacturer, product and batch number", "C", ["CQC"], { sec: "Treatment provided today", sub: "Materials", mono: true }),
  XF("plan", "Treatment plan", "grouped under these category lines, each ending with a colon and followed by its items one per line: \"Preventive care:\" (hygiene appointment, advice summary), \"Restorative care:\" (proposed treatment, with urgency and any reason given), \"Surgical care:\" (extractions, periodontal surgery, and referral for surgical removal such as a wisdom tooth), \"Referral needs:\" (any discussion of a specialist referral, e.g. orthodontist, periodontist, endodontist or oral surgeon, whether or not the patient goes ahead, and further investigations), \"Patient's treatment preferences:\" (only a preference not already shown in the plan). Leave out any category with nothing discussed. Items are definite and say what they are for, e.g. \"Hygienist appointment in 4 months until inflammation reduces and BPE scores improve.\", \"Replace failed composite restoration UL7 and inspect adjacent restoration (UL6); patient warned this may also need replacement.\", \"Monitor RCTs; retreatment if symptomatic.\", \"Orthodontic alignment (clear aligners or fixed braces) discussed to aid cleaning; patient declined.\" No \"about\" or \"approximately\" (keep a stated range as a range). Generic names, never brands. Record who supplies anything (\"earlier radiograph to be supplied by patient\"). No lines such as \"to be booked when patient ready\". Never put the recall interval here", "R", ["CQC"]),
  XF("consent", "Consent", "Record explicitly stated consent, refusal and information provided. Do not infer consent from treatment or satisfaction.", "R", ["GDC3", "CQC"], { sec: "Patient's Consent", sub: "" }),
  XF("options", "Options discussed", "only genuine alternatives the patient weighed for a decision, including no treatment, with costs if given; never restate the treatment plan as options", "C", ["GDC3", "CQC"], { sec: "Patient's Consent", sub: "Options discussed" }),
  XF("risks", "Risks", "specific risks of the proposed treatment that were explained to this patient; leave empty rather than write general risks", "C", ["GDC3"], { sec: "Patient's Consent", sub: "Risks" }),
  XF("benefits", "Benefits", "specific benefits of the proposed treatment that were explained to this patient; leave empty rather than write general benefits", "C", ["GDC3"], { sec: "Patient's Consent", sub: "Benefits" }),
  XF("recall", "Recall", "Record stated recall interval and patient agreement if stated. Preserve approximation; do not infer NICE compliance.", "R", ["NICE"], { sec: "Follow-up Plan", sub: "" }),
  XF("next", "Next appointment", "next appointment or return to continue the treatment plan, with its length where said, e.g. \"Restoration appointment of 45 minutes, to be arranged through reception.\"", "R", ["CQC"], { sec: "Follow-up Plan", sub: "" }),
];
window.EXAM_INSTRUCTIONS = [
  "Write a clinical summary in a formal medical tone for the dental record, not for the patient. Use precise clinical terms in place of lay terms (white filling: tooth-coloured restoration unless material explicitly confirmed; composite: composite restoration; painkillers: analgesics; record procedures only as stated).",
  "Record only what was said. Never guess tooth notation: name a tooth (for example UL7) only when the clinician named it; otherwise describe it without notation (for example \"an upper posterior tooth\"). Never invent patient details such as occupation or the last visit.",
  "Never write in the note that something was not stated, not mentioned or unclear: leave the heading empty and put the gap in flags.",
  "Each fact goes under one heading only. The diagnosis may restate findings as diagnoses; nothing else is repeated.",
  "Where the clinician gave a reason for an option or a plan item (for example a night guard being optional because the tooth surface loss is mild), include the reason.",
  "Record only the stated recall interval; do not add a guideline claim.",
].join(" ");

window.TEMPLATES = [
  // ---------- General note: no specialty, no preset criteria, no tiers ----------
  // For a discussion or anything that doesn't fit an appointment type. Only headings with content appear,
  // and Check note compares it with the transcript only.
  { id: "general", group: "General", name: "General note", menuName: "General note (discussion, no set criteria)", core: false, freeform: true,
    instructions: "Write a concise clinical record of what was discussed, in the order it came up. Record only what was said: no analysis, interpretation or recommendations of your own. Leave a heading empty if it wasn't covered.",
    fields: [
      { id: "discussion", label: "Discussion", hint: "What was discussed and why the patient attended, briefly and in order.", tier: "C", src: ["GENERAL"] },
      { id: "concerns", label: "Patient's concerns and questions", hint: "The patient's concerns, questions and wishes, in their own words where useful.", tier: "C", src: ["GENERAL"] },
      { id: "info", label: "Information and advice given", hint: "What the clinician explained or advised, including any options, risks or costs mentioned.", tier: "C", src: ["GENERAL"] },
      { id: "outcome", label: "Outcome and next steps", hint: "What the patient decided or agreed, and anything arranged (appointments, referrals, things to send).", tier: "C", src: ["GENERAL"] },
      { id: "other", label: "Other notes", hint: "Anything else said that's worth recording and doesn't fit above.", tier: "C", src: ["GENERAL"] },
    ] },
  // ---------- Specialist templates ----------
  // Shown only to clinicians registered as a specialist on the matching GDC specialist list (forSpec; see
  // SPECIALTIES below). Specialists see these first, after the General note. Recall is left to the referring
  // dentist, so these templates have no recall line; a report back to the referring dentist is recorded instead.
  { id: "sp_endo_assess", forSpec: ["endodontics", "restorative"], group: "Endodontics (specialist)", name: "Endodontic assessment", recall: false, end: ["rx", "team", "next"], fields: [
    F("referrer", "Referral details", "referring dentist and practice, and the reason for referral or question asked (e.g. retreatment opinion, calcified canals, persistent pain after RCT); 'self-referred' if so", "R", ["GDC", "CQC"]),
    F("pain", "Presenting complaint & pain history", "site, onset and duration, character, triggers (hot, cold, biting), lingering or spontaneous pain, night pain, swelling, analgesics or antibiotics taken", "R", ["CQC"]),
    F("toothhx", "History of the tooth", "previous treatment and when (restorations, crown, post, RCT, retreatment, apicectomy), trauma, symptoms since", "R", ["CQC"]),
    F("eo", "Extra-oral examination", "facial swelling, lymph nodes, extra-oral sinus tract, TMJ and muscles", "R", ["CQC"]),
    F("io", "Soft tissues", "soft tissues and oral cancer screen; intra-oral swelling or sinus tract and the tooth it was traced to (gutta-percha tracing) if done", "R", ["CQC"]),
    F("tooth", "Tooth & restorative status", "the tooth, its restoration or crown and margins, caries, cracks or fractures (site, extent, transillumination), remaining tooth structure and ferrule, coronal seal", "R", ["CQC"], 1),
    F("periostatus", "Periodontal status of the tooth", "probing depths around the tooth (note any isolated deep narrow pocket), mobility, bleeding, furcation, recession", "R", ["GDC"], 1),
    F("tests", "Special tests", "cold, EPT, heat if done, percussion, palpation, bite test: the result for the tooth and for the control teeth", "R", ["CQC"], 1),
    F("xrays", "Radiographs & CBCT", "views (periapical with paralleling technique, small field of view CBCT), justification for each and quality grade; report: periapical radiolucency and size, canal number and anatomy, calcification, resorption, length and quality of any existing root filling, posts, perforations, separated instruments, bone levels", "R", ["CQC"], 1),
    F("pulpdx", "Pulpal & periapical diagnosis", "in standard terms (e.g. symptomatic irreversible pulpitis, pulp necrosis, previously treated; asymptomatic apical periodontitis, chronic apical abscess), only as the clinician stated", "R", ["CQC"]),
    F("prognosis", "Restorability & prognosis", "restorability, periodontal and endodontic prognosis as the clinician stated (favourable, questionable or unfavourable) with the reasons, and the tooth's strategic value", "R", ["GDC"]),
    F("options", "Options discussed", "each option with its benefits, risks and fees: root canal treatment or retreatment, surgical endodontics, extraction and the replacement options, no treatment and its consequences", "R", ["GDC3", "CQC"]),
    F("risks", "Risks discussed", "the specific risks explained to this patient, e.g. post-operative pain or flare-up, instrument separation, perforation, canals that can't be negotiated, tooth fracture and the need for cuspal coverage, a guarded prognosis", "R", ["GDC3"]),
    F("fees", "Fees", "fees quoted, the number of visits and what's included (e.g. review radiograph)", "C", ["GDC3", "CQC"]),
    F("consent", "Consent", "the patient's decision, questions and understanding; written consent to follow before treatment", "R", ["GDC3", "CQC"]),
    F("plan", "Treatment plan", "the agreed treatment and visits, and anything the referring dentist does first (e.g. caries or crown removal)", "R", ["CQC"]),
    F("report", "Report to referring dentist", "letter to the referring dentist with findings, diagnosis and plan: sent or to be sent", "R", ["GDC"]),
  ]},
  { id: "sp_rct", forSpec: ["endodontics", "restorative"], group: "Endodontics (specialist)", name: "Root canal treatment", recall: false, end: ["la", "materials", "xrays", "rx", "poi", "deviation", "team", "next"], fields: [
    F("tooth", "Tooth & visit", "tooth, visit (single visit, first or subsequent), symptoms since the last visit", "R", ["CQC"], 1),
    F("pulpdx", "Pulpal & periapical diagnosis", "only as the clinician stated", "R", ["CQC"]),
    F("consent", "Consent", "written consent checked and verbal consent confirmed today; the patient's questions", "R", ["GDC3", "CQC"]),
    F("isolation", "Rubber dam isolation", "rubber dam, clamp and tooth, seal (e.g. caulking), field disinfection if done", "R", ["CQC"]),
    F("magnification", "Magnification", "operating microscope or loupes", "G", ["GDC"]),
    F("access", "Access & canals located", "access cavity, restoration or caries removed, pulp chamber findings (calcification, bleeding, necrotic tissue), canals located, e.g. MB2 searched for and found or not found", "R", ["CQC"], 1),
    F("wl", "Working lengths", "per canal: length in mm, reference point, method (electronic apex locator, working length radiograph)", "R", ["CQC"], 1),
    F("prep", "Shaping", "glide path, patency, file system, final apical size and taper per canal", "R", ["CQC"], 1),
    F("irrigation", "Irrigation", "sodium hypochlorite concentration and delivery (e.g. side-vented needle), activation (sonic or ultrasonic), EDTA and final rinse", "R", ["CQC"]),
    F("medicament", "Intracanal medicament", "e.g. non-setting calcium hydroxide between visits", "C", ["CQC"]),
    F("obturation", "Obturation", "technique (e.g. warm vertical compaction, single cone with bioceramic sealer), master cone fit confirmed, sealer", "C", ["CQC"], 1),
    F("coronal", "Coronal seal", "orifice barrier, core or temporary material and thickness (e.g. Cavit and GIC, composite core)", "R", ["CQC"]),
    F("complications", "Complications", "only if they happened (e.g. separated instrument, perforation, ledge, sodium hypochlorite incident): how managed and what the patient was told", "C", ["CQC", "GDC"]),
    F("definitive", "Definitive restoration", "advice on the definitive restoration (e.g. cuspal coverage) and timescale, and who provides it", "R", ["GDC"]),
    F("review", "Review", "clinical and radiographic review, e.g. at 12 months", "G", ["GDC"]),
    F("report", "Report to referring dentist", "letter with the treatment carried out, the post-operative radiograph and the restorative advice: sent or to be sent", "R", ["GDC"]),
  ]},
  { id: "sp_rerct", forSpec: ["endodontics", "restorative"], group: "Endodontics (specialist)", name: "Root canal retreatment", recall: false, end: ["la", "materials", "xrays", "rx", "poi", "deviation", "team", "next"], fields: [
    F("tooth", "Tooth & visit", "tooth, visit (single visit, first or subsequent), symptoms since the last visit", "R", ["CQC"], 1),
    F("pulpdx", "Diagnosis & reason for retreatment", "e.g. previously treated tooth with asymptomatic apical periodontitis, and the likely cause of failure as the clinician stated (missed canal, short or poorly condensed root filling, coronal leakage)", "R", ["CQC"]),
    F("consent", "Consent", "written consent checked and verbal consent confirmed today; the patient's questions", "R", ["GDC3", "CQC"]),
    F("isolation", "Rubber dam isolation", "rubber dam, clamp and tooth, seal (e.g. caulking)", "R", ["CQC"]),
    F("magnification", "Magnification", "operating microscope or loupes", "G", ["GDC"]),
    F("removal", "Removal of existing restoration", "crown, core or post removed and how (e.g. ultrasonics, post removal system), or access made through the crown; findings such as leakage, caries or cracks", "C", ["CQC"]),
    F("access", "Access & canals located", "canals located, including any missed canal found (e.g. MB2)", "R", ["CQC"], 1),
    F("gpremoval", "Removal of previous root filling", "per canal: rotary retreatment files, solvent if used, ultrasonics; whether removal was complete", "R", ["CQC"], 1),
    F("obstacles", "Obstacles managed", "only if present: separated instruments, ledges, blockages, perforations or carrier-based fillings, how managed and the outcome (removed, bypassed or retained)", "C", ["CQC"]),
    F("wl", "Working lengths", "per canal: length in mm, reference point, method", "R", ["CQC"], 1),
    F("prep", "Shaping", "patency, file system, final apical size and taper per canal", "R", ["CQC"], 1),
    F("irrigation", "Irrigation", "sodium hypochlorite concentration and delivery, activation, EDTA and final rinse", "R", ["CQC"]),
    F("medicament", "Intracanal medicament", "e.g. non-setting calcium hydroxide between visits", "C", ["CQC"]),
    F("obturation", "Obturation", "technique and sealer; MTA or bioceramic apical plug or perforation repair if done", "C", ["CQC"], 1),
    F("coronal", "Coronal seal", "orifice barrier, core or temporary material and thickness", "R", ["CQC"]),
    F("complications", "Complications", "only if they happened: how managed and what the patient was told", "C", ["CQC", "GDC"]),
    F("prognosis", "Prognosis", "prognosis as explained to the patient, and surgical endodontics as a later option if retreatment doesn't heal, where said", "G", ["GDC3"]),
    F("definitive", "Definitive restoration", "advice on the definitive restoration (e.g. cuspal coverage) and timescale, and who provides it", "R", ["GDC"]),
    F("review", "Review", "clinical and radiographic review, e.g. at 12 months", "G", ["GDC"]),
    F("report", "Report to referring dentist", "letter with the treatment carried out, the post-operative radiograph and the restorative advice: sent or to be sent", "R", ["GDC"]),
  ]},
  { id: "sp_surg_endo", forSpec: ["endodontics", "restorative"], group: "Endodontics (specialist)", name: "Surgical endodontics (apicectomy)", recall: false, end: ["la", "materials", "xrays", "rx", "poi", "deviation", "team", "next"], fields: [
    F("tooth", "Tooth & root(s)", "", "R", ["CQC"], 1),
    F("indication", "Indication", "e.g. persistent apical periodontitis after adequate root canal treatment, post that can't be removed, biopsy needed", "R", ["CQC"]),
    F("consent", "Consent", "written consent checked and verbal consent confirmed today; the patient's questions", "R", ["GDC3", "CQC"]),
    F("checklist", "Safety checks", "patient, tooth and consent confirmed (surgical safety checklist)", "R", ["CQC"]),
    F("magnification", "Magnification", "operating microscope or loupes", "G", ["GDC"]),
    F("flap", "Flap design", "incision (e.g. papilla-base, submarginal, sulcular), full thickness, findings on reflection", "R", ["CQC"]),
    F("osteotomy", "Osteotomy & lesion", "bony window, lesion size, curettage of the lesion", "R", ["CQC"]),
    F("rootend", "Root-end resection", "length resected (e.g. 3 mm), bevel, inspection with methylene blue for cracks or isthmuses", "R", ["CQC"]),
    F("retrofill", "Root-end preparation & filling", "ultrasonic preparation depth, material (e.g. MTA, bioceramic putty)", "R", ["CQC"], 1),
    F("specimen", "Specimen for histology", "tissue sent for histopathology, pot labelled, request completed", "C", ["CQC"]),
    F("closure", "Closure & sutures", "suture type, size and technique", "R", ["CQC"]),
    F("haemostasis", "Haemostasis", "achieved, and how (e.g. ferric sulphate, adrenaline pellet)", "R", ["CQC"]),
    F("complications", "Complications", "only if they happened (e.g. sinus perforation, nerve proximity): how managed and what the patient was told", "C", ["CQC", "GDC"]),
    F("review", "Review", "suture removal, and clinical and radiographic review, e.g. at 12 months", "R", ["GDC"]),
    F("report", "Report to referring dentist", "letter with the procedure and follow-up: sent or to be sent", "R", ["GDC"]),
  ]},
  { id: "sp_os_consult", forSpec: ["oral_surgery"], group: "Oral surgery & implants (specialist)", name: "Oral surgery consultation", recall: false, end: ["xrays", "rx", "team", "next"], fields: [
    F("referrer", "Referral details", "referring dentist or GP and practice, and the reason for referral", "R", ["GDC", "CQC"]),
    F("pain", "Presenting complaint & history", "symptoms, duration, episodes (e.g. pericoronitis episodes in the last year), antibiotics taken", "R", ["CQC"]),
    F("mh", "Medical history & surgical risk factors", "medications and allergies, and specifically anticoagulants or antiplatelets, antiresorptives, bleeding disorders, head and neck radiotherapy, immunosuppression; or 'no changes'", "R", ["GDC", "CQC"]),
    F("social", "Smoking & alcohol", "with amounts", "R", ["CQC"]),
    F("eo", "Extra-oral examination", "swelling, lymph nodes, mouth opening, TMJ, sensation of lip and chin", "R", ["CQC"]),
    F("io", "Soft tissues", "soft tissues and oral cancer screen", "R", ["CQC"]),
    F("tooth", "Tooth or site assessment", "tooth or lesion, eruption status, pericoronal tissues, caries, access", "R", ["CQC"], 1),
    F("xrays", "Radiographs & CBCT", "views (OPG, periapical, CBCT) with justification and quality grade; report: angulation, root form, relation to the inferior alveolar canal (darkening of the root, interruption of the white lines, diversion of the canal) or the maxillary sinus, associated pathology", "R", ["CQC"], 1),
    F("indication", "Diagnosis & indication", "the diagnosis and why treatment is indicated (e.g. recurrent pericoronitis, unrestorable caries, distal caries in the second molar), as the clinician stated", "R", ["CQC"]),
    F("options", "Options discussed", "e.g. extraction, coronectomy, monitoring, no treatment; local anaesthetic, sedation or general anaesthetic; benefits, risks and fees of each", "R", ["GDC3", "CQC"]),
    F("risks", "Risks discussed", "the specific risks explained to this patient: pain, swelling, bruising, trismus, bleeding, infection, dry socket, temporary or permanent altered sensation of lip, chin or tongue, oro-antral communication, damage to adjacent teeth, jaw fracture", "R", ["GDC3"]),
    F("consent", "Consent", "the patient's decision, questions and understanding; written consent before surgery", "R", ["GDC3", "CQC"]),
    F("plan", "Treatment plan", "the procedure agreed, under local anaesthetic, sedation or general anaesthetic, and when", "R", ["CQC"]),
    F("report", "Report to referring dentist", "letter with findings and plan: sent or to be sent", "R", ["GDC"]),
  ]},
  { id: "sp_os_surgical", forSpec: ["oral_surgery"], group: "Oral surgery & implants (specialist)", name: "Surgical extraction or coronectomy", recall: false, end: ["la", "materials", "xrays", "rx", "poi", "deviation", "team", "next"], fields: [
    F("tooth", "Tooth", "", "R", ["CQC"], 1),
    F("indication", "Indication", "", "R", ["CQC"]),
    F("consent", "Consent", "written consent checked and verbal consent confirmed today, including the nerve risk explained; the patient's questions", "R", ["GDC3", "CQC"]),
    F("checklist", "Safety checks", "correct tooth confirmed with the patient, the consent form and the radiograph (surgical safety checklist)", "R", ["CQC"]),
    F("flap", "Flap design", "incision (e.g. envelope, triangular), full thickness, lingual retraction or protection if used", "R", ["CQC"]),
    F("boneremoval", "Bone removal", "site and instrument (e.g. round bur under irrigation)", "C", ["CQC"]),
    F("technique", "Technique", "sectioning, elevation, forceps; for coronectomy: crown sectioned and removed, roots reduced below the crest (depth), pulp left untreated", "R", ["CQC"]),
    F("completion", "Completion", "tooth removed complete, or roots left (coronectomy), or any retained fragment and how it was managed", "R", ["CQC"]),
    F("socket", "Socket", "debridement, irrigation, nerve visible or not, oro-antral communication checked", "R", ["CQC"]),
    F("closure", "Closure & sutures", "suture type, size and number", "R", ["CQC"]),
    F("haemostasis", "Haemostasis", "achieved, and how", "R", ["CQC"]),
    F("complications", "Complications", "only if they happened: how managed and what the patient was told", "C", ["CQC", "GDC"]),
    F("review", "Review & suture removal", "when, and any check of sensation", "C", ["GDC"]),
    F("report", "Report to referring dentist", "letter with the procedure: sent or to be sent", "C", ["GDC"]),
  ]},
  { id: "sp_implant_assess", forSpec: ["oral_surgery", "periodontics", "prosthodontics", "restorative"], group: "Oral surgery & implants (specialist)", name: "Implant assessment", recall: false, end: ["rx", "team", "next"], fields: [
    F("referrer", "Referral details", "referring dentist and practice and the reason for referral; 'self-referred' if so", "C", ["GDC", "CQC"]),
    F("goals", "Patient's concerns & goals", "what the patient wants to replace and why, function and appearance expectations, timescale", "R", ["GDC"]),
    F("mh", "Medical history & implant risk factors", "medications and allergies, and specifically antiresorptives (bisphosphonates, denosumab), anticoagulants or antiplatelets, diabetes and its control, head and neck radiotherapy, immunosuppression; or 'no changes'", "R", ["GDC", "CQC"]),
    F("social", "Smoking, alcohol & habits", "smoking or vaping with amounts, alcohol, bruxism or clenching", "R", ["CQC"]),
    F("toothhx", "History of tooth loss", "which teeth, when and why they were lost, previous grafting, current replacement (denture, bridge or none)", "R", ["CQC"]),
    F("eo", "Extra-oral examination", "smile line and lip support, facial symmetry, mouth opening, TMJ, lymph nodes", "R", ["CQC"]),
    F("io", "Soft tissues", "soft tissues and oral cancer screen", "R", ["CQC"]),
    F("periostatus", "Periodontal status", "BPE, plaque and bleeding; whether periodontal disease is stable before implant treatment", "R", ["CQC"], 1),
    F("dentition", "Remaining dentition", "caries, restorations and prognosis of the adjacent and opposing teeth, tooth wear", "R", ["CQC"], 1),
    F("siteassess", "Implant site assessment", "per site: ridge width and height, mesiodistal space, interarch (restorative) space, soft tissue thickness and keratinised mucosa, adjacent teeth", "R", ["GDC"], 1),
    F("occlusion", "Occlusion & parafunction", "opposing dentition, occlusal scheme, signs of bruxism", "R", ["CQC"]),
    F("xrays", "Radiographs & CBCT", "views (periapical, OPG, CBCT) with the justification for each and quality grade; report: bone height, width and quality, relation to the inferior alveolar canal, mental foramen, maxillary sinus, nasal floor and incisive canal, sinus health, adjacent roots", "R", ["CQC"], 1),
    F("implantrisk", "Implant risk & complexity", "surgical, restorative and aesthetic risk and the case complexity (e.g. straightforward, advanced or complex) as the clinician stated, with the main reasons", "R", ["CQC"]),
    F("diagnosis", "Diagnosis", "e.g. missing LL6 with adequate bone; horizontal ridge deficiency at the UR1 site; only as the clinician stated", "R", ["CQC"]),
    F("options", "Options discussed", "implant (single, implant bridge or overdenture), conventional bridge, resin-bonded bridge, removable denture, no treatment; benefits, risks and fees of each", "R", ["GDC3", "CQC"]),
    F("graftplan", "Grafting needs", "whether bone grafting, guided bone regeneration or a sinus lift is needed, staged or at the same time as placement, and the graft's origin (synthetic, bovine or porcine) discussed", "C", ["GDC3"]),
    F("risks", "Risks discussed", "the specific risks explained to this patient: pain, swelling and bruising, infection, failure to integrate, altered sensation of lip, chin or tongue, sinus involvement, damage to adjacent teeth, graft failure, peri-implantitis, appearance of the gum, higher risk with smoking or diabetes", "R", ["GDC3"]),
    F("maintenance", "Maintenance commitment", "long-term care explained: home cleaning, hygiene visits, regular reviews, components that may need replacing", "R", ["GDC3"]),
    F("fees", "Fees", "fees for each stage and what's included", "C", ["GDC3", "CQC"]),
    F("consent", "Consent", "the patient's decision, questions and understanding; time to reflect; written consent before surgery", "R", ["GDC3", "CQC"]),
    F("plan", "Treatment plan", "the agreed sequence and timings: treatment needed first (periodontal, caries), extraction and healing, grafting, implant placement, restoration", "R", ["CQC"]),
    F("report", "Report to referring dentist", "letter to the referring dentist with findings and plan: sent or to be sent", "C", ["GDC"]),
  ]},
  { id: "sp_exo_sp", forSpec: ["oral_surgery", "periodontics", "restorative"], group: "Oral surgery & implants (specialist)", name: "Extraction with socket preservation", recall: false, end: ["la", "materials", "xrays", "rx", "poi", "deviation", "team", "next"], fields: [
    F("tooth", "Tooth", "", "R", ["CQC"], 1),
    F("indication", "Indication / diagnosis", "reason for extraction, e.g. unrestorable caries, vertical root fracture, failed root canal treatment", "R", ["CQC"]),
    F("options", "Options discussed", "socket preservation, healing without a graft, immediate implant placement, no replacement; benefits, risks and fees", "R", ["GDC3", "CQC"]),
    F("risks", "Specific risks discussed", "pain, swelling, bleeding, infection, dry socket, nerve injury or sinus involvement where relevant, root fracture, loss of graft particles, membrane exposure, further grafting needed", "R", ["GDC3", "GDC"]),
    F("graftconsent", "Graft origin discussed", "the graft material's origin explained (bovine, porcine, synthetic or human) and any religious, cultural or dietary objection the patient raised", "R", ["GDC3"]),
    F("consent", "Consent", "written consent checked and verbal consent confirmed today; the patient's questions", "R", ["GDC3", "CQC"]),
    F("checklist", "Safety checks", "correct tooth confirmed with the patient, the consent form and the radiograph before extraction (surgical safety checklist)", "R", ["CQC"]),
    F("technique", "Technique", "atraumatic, flapless or with a flap; periotomes, luxators, forceps, sectioning; buccal plate preserved", "R", ["CQC"]),
    F("completion", "Tooth removed complete?", "complete, or any retained fragment and how it was managed", "R", ["CQC"]),
    F("socket", "Socket assessment & debridement", "granulation tissue curetted, irrigation, socket walls intact or buccal plate dehiscence or fenestration (size)", "R", ["CQC"]),
    F("graft", "Graft material", "product, particle size, volume and lot number", "R", ["CQC", "GDC"], 1),
    F("membrane", "Membrane or collagen plug", "product, lot number and technique (e.g. collagen plug, membrane tucked under the buccal flap, left exposed)", "C", ["CQC", "GDC"], 1),
    F("closure", "Closure & sutures", "suture type, size and technique (e.g. 5-0 criss-cross), primary closure or not", "R", ["CQC"]),
    F("haemostasis", "Haemostasis", "achieved, and how", "R", ["CQC"]),
    F("healing", "Healing & next stage", "healing time before implant placement (e.g. 4 months) and what follows (CBCT, implant placement)", "R", ["GDC"]),
    F("review", "Review & suture removal", "when", "C", ["GDC"]),
  ]},
  { id: "sp_implant_place", forSpec: ["oral_surgery", "periodontics", "restorative"], group: "Oral surgery & implants (specialist)", name: "Implant placement", recall: false, end: ["la", "materials", "xrays", "rx", "poi", "deviation", "team", "next"], fields: [
    F("site", "Site", "implant site(s)", "R", ["GDC"], 1),
    F("planning", "Planning", "CBCT reviewed, planned implant size and position, surgical guide (fully guided, pilot or freehand), restorative plan", "R", ["GDC"]),
    F("consent", "Consent", "written consent checked and verbal consent confirmed today; the patient's questions", "R", ["GDC3", "CQC"]),
    F("checklist", "Safety checks", "surgical safety checklist: patient, site and consent confirmed, implant sizes and stock checked", "R", ["CQC"]),
    F("preop", "Pre-operative measures", "chlorhexidine rinse; pre-operative antibiotic (drug, dose, time) only if given", "C", ["CQC"]),
    F("flap", "Flap design", "flapless or flap (incision design, full thickness), findings on exposure (bone quality, defects)", "R", ["CQC"]),
    F("osteotomy", "Osteotomy", "drilling sequence, irrigation, depth checked against vital structures, bone quality (D1 to D4)", "R", ["CQC"]),
    F("implant", "Implant system, size & lot number", "manufacturer, system, diameter, length, lot number and expiry, for traceability", "R", ["CQC", "GDC"], 1),
    F("position", "Implant position", "depth relative to the crest, position and angulation, any dehiscence or fenestration", "R", ["GDC"]),
    F("torque", "Primary stability", "insertion torque in Ncm, ISQ values", "R", ["GDC"], 1),
    F("graft", "Grafting & membrane", "guided bone regeneration or sinus lift (crestal or lateral window), graft and membrane products with lot numbers", "C", ["CQC", "GDC"], 1),
    F("closure", "Cover screw or healing abutment & closure", "submerged or transmucosal healing, cover screw or healing abutment (size), suture type and size, primary closure", "R", ["GDC"]),
    F("provisional", "Immediate provisional", "only if fitted: type, and kept out of occlusion", "C", ["GDC"]),
    F("complications", "Complications", "only if they happened (e.g. sinus membrane perforation, low primary stability): how managed and what the patient was told", "C", ["CQC", "GDC"]),
    F("passport", "Implant record given", "implant details or implant passport given to the patient", "G", ["GDC"]),
    F("healing", "Healing & restoration timing", "integration period before restoration (e.g. 3 months) and the next stage", "R", ["GDC"]),
    F("review", "Review & suture removal", "when", "C", ["GDC"]),
  ]},
  { id: "sp_implant_rest", forSpec: ["oral_surgery", "periodontics", "prosthodontics", "restorative"], group: "Oral surgery & implants (specialist)", name: "Implant restoration", recall: false, end: ["materials", "poi", "deviation", "team", "next"], fields: [
    F("stage", "Stage", "second-stage surgery, impression or scan, try-in, fit or review", "R", ["CQC"]),
    F("site", "Site", "", "R", ["GDC"], 1),
    F("integration", "Integration & soft tissue assessment", "no pain or mobility, ISQ if measured, peri-implant soft tissues (probing, bleeding, suppuration)", "R", ["GDC"]),
    F("impressions", "Impression or scan", "implant or abutment level, open or closed tray or scan body, shade", "C", ["CQC"]),
    F("components", "Components & lot numbers", "abutment type and material, screw-retained or cemented, crown material, lot numbers", "R", ["CQC", "GDC"], 1),
    F("screwtorque", "Screw torque", "abutment or prosthetic screw torque in Ncm as per the manufacturer; re-torqued if done", "C", ["GDC"], 1),
    F("screwaccess", "Screw access sealing", "e.g. PTFE tape and composite", "C", ["CQC"]),
    F("cementation", "Cementation", "cement used and how excess cement was removed and checked", "C", ["CQC"]),
    F("checks", "Fit, contacts & occlusion", "seating confirmed (radiograph), contact points, occlusion (light centric contact, no excursive contacts), appearance and the patient's satisfaction", "R", ["GDC"]),
    F("xrays", "Radiographs", "seating radiograph and baseline bone level radiograph, with justification, report and quality grade", "C", ["CQC"], 1),
    F("lab", "Lab prescription & statement of conformity", "", "C", ["GDC", "CQC"]),
    F("maintenance", "Maintenance advice", "cleaning around the implant (interdental brushes, floss, water flosser), hygiene visits, night guard if bruxist", "R", ["GDC"]),
    F("passport", "Implant record given", "implant and restoration details given to the patient", "G", ["GDC"]),
    F("review", "Review", "implant review and bone level check, e.g. at 12 months", "R", ["GDC"]),
    F("report", "Report to referring dentist", "letter with the restoration fitted and maintenance advice: sent or to be sent", "C", ["GDC"]),
  ]},
  // ---------- Periodontics (specialist) ----------
  { id: "sp_perio_assess", forSpec: ["periodontics", "restorative"], group: "Periodontics (specialist)", name: "Periodontal assessment", recall: false, end: ["xrays", "rx", "team", "next"], fields: [
    F("referrer", "Referral details", "referring dentist and practice, and the reason for referral", "R", ["GDC", "CQC"]),
    F("concerns", "Patient's concerns", "bleeding gums, mobility, drifting, bad breath, appearance, in the patient's words where useful", "R", ["CQC"]),
    F("mh", "Medical history & periodontal risk factors", "medications and allergies, and specifically diabetes and its control (HbA1c if given), medications causing gingival overgrowth, pregnancy; or 'no changes'", "R", ["GDC", "CQC"]),
    F("riskf", "Smoking & other risk factors", "smoking or vaping with amounts, stress, family history of early tooth loss", "R", ["GDC"]),
    F("dentalhx", "Periodontal history", "previous periodontal treatment and when, home care routine (toothbrush type, interdental cleaning)", "R", ["CQC"]),
    F("eo", "Extra-oral examination", "lymph nodes, TMJ", "R", ["CQC"]),
    F("io", "Soft tissues", "soft tissues and oral cancer screen", "R", ["CQC"]),
    F("scores", "Plaque & bleeding scores", "full-mouth plaque and bleeding scores (%)", "R", ["GDC"], 1),
    F("chart", "Periodontal chart", "6-point pocket depths, recession, bleeding on probing, mobility, furcation involvement, by tooth where said", "R", ["GDC"], 1),
    F("xrays", "Radiographs", "views with justification and quality grade; report: bone loss pattern (horizontal or vertical), % bone loss at the worst site and bone loss/age, furcations, other findings", "R", ["CQC"], 1),
    F("diagnosis", "Diagnosis (BSP staging & grading)", "e.g. generalised periodontitis, stage III, grade B, currently unstable, risk factor: smoking; only as the clinician stated", "R", ["CQC"]),
    F("prognosis", "Tooth prognosis", "teeth with a hopeless or questionable prognosis, as the clinician stated", "C", ["GDC"]),
    F("options", "Options discussed", "steps of care, extraction of hopeless teeth, replacement, no treatment and its consequences; fees", "R", ["GDC3", "CQC"]),
    F("risks", "Risks discussed", "e.g. sensitivity, recession and black triangles, tooth loss despite treatment, the role of smoking and home care", "R", ["GDC3"]),
    F("consent", "Consent", "the patient's decision, questions and understanding", "R", ["GDC3", "CQC"]),
    F("ohi", "OHI & behaviour change", "tailored advice given (brush, interdental brush sizes), smoking cessation advice and referral", "R", ["GDC"]),
    F("plan", "Treatment plan", "the steps of care agreed and by whom (specialist or referring practice), re-evaluation timing", "R", ["CQC"]),
    F("report", "Report to referring dentist", "letter with diagnosis and plan: sent or to be sent", "R", ["GDC"]),
  ]},
  { id: "sp_perio_nst", forSpec: ["periodontics", "restorative"], group: "Periodontics (specialist)", name: "Non-surgical therapy (steps 1–2)", recall: false, end: ["la", "materials", "rx", "poi", "deviation", "team", "next"], fields: [
    F("scores", "Plaque & bleeding scores", "today's scores (%)", "R", ["GDC"], 1),
    F("ohi", "OHI & behaviour change", "tailored advice reinforced, interdental brush sizes, smoking cessation advice", "R", ["GDC"]),
    F("riskf", "Risk factor control", "smoking and diabetes update, as said", "G", ["GDC"]),
    F("therapy", "Subgingival instrumentation", "quadrants or sextants treated, ultrasonic and hand instrumentation, sites with residual deposits", "R", ["CQC"]),
    F("product", "Adjuncts", "only if used: product, site and lot number", "C", ["CQC"]),
    F("reeval", "Re-evaluation", "when, e.g. in 8 to 12 weeks", "R", ["GDC"]),
  ]},
  { id: "sp_perio_reeval", forSpec: ["periodontics", "restorative"], group: "Periodontics (specialist)", name: "Periodontal re-evaluation", recall: false, end: ["xrays", "rx", "team", "next"], fields: [
    F("scores", "Plaque & bleeding scores", "today's scores (%) compared with baseline", "R", ["GDC"], 1),
    F("chart", "Periodontal chart", "6-point pocket depths and bleeding; residual pockets of 5 mm or more, or 4 mm with bleeding, by tooth", "R", ["GDC"], 1),
    F("stability", "Periodontal stability & response", "e.g. stable, in remission or unstable, as the clinician stated, and the response to treatment", "R", ["CQC"]),
    F("ohi", "OHI & behaviour change", "", "R", ["GDC"]),
    F("options", "Options discussed", "e.g. re-instrumentation, periodontal surgery, extraction, supportive care", "C", ["GDC3", "CQC"]),
    F("plan", "Treatment plan", "step 3 treatment, or supportive periodontal care and by whom", "R", ["CQC"]),
    F("spc", "Supportive care interval", "e.g. 3-monthly, and with whom (specialist, hygienist, referring practice)", "C", ["GDC"]),
    F("report", "Report to referring dentist", "letter with the response and the maintenance plan: sent or to be sent", "R", ["GDC"]),
  ]},
  { id: "sp_perio_surg", forSpec: ["periodontics", "restorative"], group: "Periodontics (specialist)", name: "Periodontal surgery", recall: false, end: ["la", "materials", "xrays", "rx", "poi", "deviation", "team", "next"], fields: [
    F("site", "Site & procedure", "teeth or sextant, and procedure (access flap, regenerative surgery, resective surgery, crown lengthening, soft tissue graft)", "R", ["CQC"], 1),
    F("consent", "Consent", "written consent checked and verbal consent confirmed today; the patient's questions", "R", ["GDC3", "CQC"]),
    F("checklist", "Safety checks", "patient, site and consent confirmed (surgical safety checklist)", "R", ["CQC"]),
    F("flap", "Flap design", "incisions, full or split thickness, papilla preservation", "R", ["CQC"]),
    F("defect", "Defect findings", "defect type and depth (e.g. 3-wall intrabony defect), furcation, calculus found", "R", ["CQC"]),
    F("debride", "Debridement", "root surface debridement, granulation tissue removed, bone recontouring if done", "R", ["CQC"]),
    F("graft", "Regenerative materials", "e.g. enamel matrix derivative, bone graft: product and lot number", "C", ["CQC", "GDC"], 1),
    F("membrane", "Membrane", "product and lot number", "C", ["CQC", "GDC"], 1),
    F("donor", "Donor site", "only for soft tissue grafts: site, graft type and size, donor site management", "C", ["CQC"]),
    F("closure", "Closure & sutures", "suture type, size and technique", "R", ["CQC"]),
    F("haemostasis", "Haemostasis", "achieved, and how", "R", ["CQC"]),
    F("complications", "Complications", "only if they happened: how managed and what the patient was told", "C", ["CQC", "GDC"]),
    F("review", "Review & suture removal", "when", "R", ["GDC"]),
  ]},
  { id: "sp_perio_spc", forSpec: ["periodontics", "restorative"], group: "Periodontics (specialist)", name: "Supportive periodontal care", recall: false, end: ["la", "materials", "xrays", "rx", "poi", "team", "next"], fields: [
    F("mh", "Medical history & risk factors", "changes, smoking and diabetes update, or 'no changes'", "R", ["GDC", "CQC"]),
    F("scores", "Plaque & bleeding scores", "today's scores (%)", "R", ["GDC"], 1),
    F("chart", "Periodontal chart", "pocket depths and bleeding, or the sites of 4 mm or more", "R", ["GDC"], 1),
    F("stability", "Periodontal stability", "stable, in remission or unstable, as the clinician stated", "R", ["CQC"]),
    F("ohi", "OHI & behaviour change", "", "R", ["GDC"]),
    F("therapy", "Treatment provided", "professional mechanical plaque removal, sites re-instrumented", "R", ["CQC"]),
    F("spc", "Supportive care interval", "e.g. 3-monthly", "R", ["GDC"]),
  ]},

  // ---------- Prosthodontics (specialist) ----------
  { id: "sp_prosth_assess", forSpec: ["prosthodontics", "restorative"], group: "Prosthodontics (specialist)", name: "Prosthodontic assessment", recall: false, end: ["rx", "team", "next"], fields: [
    F("referrer", "Referral details", "referring dentist and practice, and the reason for referral", "R", ["GDC", "CQC"]),
    F("goals", "Patient's concerns & goals", "function, appearance, comfort, expectations and timescale", "R", ["GDC"]),
    F("toothhx", "Dental history", "teeth lost and why, previous and current prostheses and how they've worked", "R", ["CQC"]),
    F("social", "Smoking, alcohol, diet & habits", "acid intake, bruxism or clenching", "R", ["CQC"]),
    F("eo", "Extra-oral examination", "TMJ and muscles, mouth opening, facial support, lip line and smile, occlusal vertical dimension", "R", ["CQC"]),
    F("io", "Soft tissues", "soft tissues and oral cancer screen", "R", ["CQC"]),
    F("periostatus", "Periodontal status", "BPE and periodontal stability", "R", ["CQC"], 1),
    F("dentition", "Dentition", "missing teeth, caries, restorations and their condition, prognosis of key teeth", "R", ["CQC"], 1),
    F("wear", "Tooth wear", "pattern and severity (e.g. BEWE score), dentine exposure, as the clinician stated", "C", ["CQC"]),
    F("occlusion", "Occlusion", "RCP and ICP, slide, guidance, restorative space, occlusal plane", "R", ["CQC"]),
    F("prostheses", "Existing prostheses", "type, fit, retention, stability, wear, the patient's satisfaction", "C", ["CQC"]),
    F("xrays", "Radiographs", "views with justification and quality grade; report", "C", ["CQC"], 1),
    F("records", "Records taken", "scans, study models, photographs, facebow", "C", ["CQC"]),
    F("diagnosis", "Diagnosis", "only as the clinician stated", "R", ["CQC"]),
    F("options", "Options discussed", "e.g. no treatment, removable or fixed prosthodontics, implants; benefits, risks, longevity and fees", "R", ["GDC3", "CQC"]),
    F("risks", "Risks discussed", "the specific risks explained to this patient", "R", ["GDC3"]),
    F("consent", "Consent", "the patient's decision, questions and understanding", "R", ["GDC3", "CQC"]),
    F("plan", "Treatment plan", "the phased plan agreed and by whom", "R", ["CQC"]),
    F("report", "Report to referring dentist", "letter with findings and plan: sent or to be sent", "R", ["GDC"]),
  ]},
  { id: "sp_wear", forSpec: ["prosthodontics", "restorative"], group: "Prosthodontics (specialist)", name: "Tooth wear assessment", recall: false, end: ["xrays", "prevention", "team", "next"], fields: [
    F("referrer", "Referral details", "", "C", ["GDC", "CQC"]),
    F("goals", "Patient's concerns & goals", "sensitivity, appearance, chipping, shortening teeth", "R", ["GDC"]),
    F("mh", "Medical history & wear risk factors", "reflux or GORD, vomiting, medications causing dry mouth, sports drinks or acidic medicines; or 'no changes'", "R", ["GDC", "CQC"]),
    F("diet", "Diet", "acidic food and drink, frequency and timing", "R", ["CQC"]),
    F("social", "Habits", "bruxism, clenching, nail or object biting, occupation where relevant", "R", ["CQC"]),
    F("eo", "Extra-oral examination", "TMJ and muscles, facial height", "R", ["CQC"]),
    F("io", "Soft tissues", "soft tissues and oral cancer screen", "R", ["CQC"]),
    F("wear", "Tooth wear", "pattern, sites, severity (e.g. BEWE score), dentine exposure, as the clinician stated", "R", ["CQC"], 1),
    F("occlusion", "Occlusion & space", "restorative space, slide, guidance", "R", ["CQC"]),
    F("records", "Baseline records", "scans, study models, photographs to monitor progression", "R", ["CQC"]),
    F("wearcause", "Likely causes", "erosion, attrition, abrasion or combined, as the clinician stated", "R", ["CQC"]),
    F("options", "Options discussed", "prevention and monitoring, night guard, additive composite (e.g. Dahl approach), indirect restorations; benefits, risks and fees", "R", ["GDC3", "CQC"]),
    F("consent", "Consent", "the patient's decision, questions and understanding", "R", ["GDC3", "CQC"]),
    F("plan", "Treatment plan", "prevention first, then any restorative phase, and monitoring interval", "R", ["CQC"]),
    F("report", "Report to referring dentist", "", "C", ["GDC"]),
  ]},
  { id: "sp_dentures", forSpec: ["prosthodontics", "restorative"], group: "Prosthodontics (specialist)", name: "Complex dentures (stage)", recall: false, end: ["materials", "poi", "deviation", "team", "next"], fields: [
    F("stage", "Stage", "primary impressions, secondary (master) impressions, jaw registration, try-in, fit, review", "R", ["GDC"]),
    F("type", "Denture type & arch", "complete, partial (acrylic or cobalt-chrome), copy denture, implant-retained overdenture", "R", ["GDC"]),
    F("impressions", "Impressions", "tray, border moulding, material", "C", ["CQC"]),
    F("jawreg", "Jaw registration", "OVD (rest and occlusal), freeway space, occlusal plane, centre line, tooth mould and shade", "C", ["CQC"]),
    F("tryin", "Try-in", "appearance, OVD, occlusion, speech, the patient's approval", "C", ["CQC"]),
    F("checks", "Fit checks", "retention, stability, extension, occlusion, pressure areas adjusted", "C", ["GDC"]),
    F("lab", "Lab prescription & statement of conformity", "", "C", ["GDC", "CQC"]),
    F("care", "Denture care advice", "cleaning, overnight removal, review of sore spots", "C", ["GDC"]),
  ]},

  // ---------- Restorative dentistry (specialist) ----------
  { id: "sp_preradio", forSpec: ["restorative", "special_care", "oral_medicine"], group: "Restorative dentistry (specialist)", name: "Pre-radiotherapy dental assessment", recall: false, end: ["xrays", "rx", "prevention", "team", "next"], fields: [
    F("referrer", "Referral details", "referring head and neck team and the urgency", "R", ["GDC", "CQC"]),
    F("oncology", "Cancer diagnosis & planned treatment", "site, planned radiotherapy (fields, dose if given) and chemotherapy, start date", "R", ["CQC"]),
    F("social", "Smoking & alcohol", "with amounts", "R", ["CQC"]),
    F("eo", "Extra-oral examination", "mouth opening (mm), TMJ, lymph nodes", "R", ["CQC"]),
    F("io", "Soft tissues", "soft tissues and the tumour site as described", "R", ["CQC"]),
    F("periostatus", "Periodontal status", "BPE, mobility, furcations", "R", ["CQC"], 1),
    F("dentition", "Dentition", "caries, restorations, teeth in or near the planned radiation field", "R", ["CQC"], 1),
    F("prognosis", "Tooth prognosis", "teeth with a poor long-term prognosis, as the clinician stated", "R", ["GDC"]),
    F("options", "Options discussed", "extractions before radiotherapy and timing, restorations, prevention; the risk of osteoradionecrosis explained", "R", ["GDC3", "CQC"]),
    F("consent", "Consent", "the patient's decision, questions and understanding", "R", ["GDC3", "CQC"]),
    F("plan", "Treatment plan", "extractions and restorations to finish before radiotherapy (healing time), fluoride trays, high-fluoride toothpaste, trismus exercises", "R", ["CQC"]),
    F("mdt", "Communication with the oncology team", "letter or MDT update sent, timing agreed with the radiotherapy start", "R", ["GDC"]),
  ]},
  { id: "sp_hypodontia", forSpec: ["restorative", "orthodontics", "prosthodontics", "paediatric"], group: "Restorative dentistry (specialist)", name: "Hypodontia assessment", recall: false, end: ["xrays", "team", "next"], fields: [
    F("referrer", "Referral details", "", "R", ["GDC", "CQC"]),
    F("accompanied", "Accompanied by & parental responsibility", "for under-16s: who attended and who has parental responsibility", "C", ["GDC3"]),
    F("goals", "Concerns & goals", "appearance, function, the patient's and parents' expectations", "R", ["GDC"]),
    F("mh", "Medical history & family history", "medications, allergies, syndromes, family history of missing teeth", "R", ["GDC", "CQC"]),
    F("io", "Soft tissues", "", "R", ["CQC"]),
    F("charting", "Missing & retained teeth", "congenitally absent teeth, retained primary teeth and their condition, microdont teeth", "R", ["CQC"], 1),
    F("occlusion", "Occlusion & spaces", "incisor relationship, spacing, centrelines, space available for replacements", "R", ["CQC"]),
    F("xrays", "Radiographs", "OPG with justification and quality grade; report confirming which teeth are absent", "R", ["CQC"], 1),
    F("records", "Records taken", "photographs, scans or study models", "C", ["CQC"]),
    F("options", "Options discussed", "keeping primary teeth, orthodontic space closure or opening, resin-bonded bridges, implants after growth, dentures; with timing", "R", ["GDC3", "CQC"]),
    F("consent", "Consent", "", "R", ["GDC3", "CQC"]),
    F("plan", "Treatment plan", "sequence and who provides each part (orthodontist, restorative, paediatric)", "R", ["CQC"]),
    F("mdt", "Joint clinic & communication", "multidisciplinary clinic, letters sent", "C", ["GDC"]),
  ]},

  // ---------- Orthodontics (specialist) ----------
  { id: "sp_ortho_assess", forSpec: ["orthodontics"], group: "Orthodontics (specialist)", name: "Orthodontic assessment", recall: false, end: ["xrays", "team", "next"], fields: [
    F("referrer", "Referral details", "", "C", ["GDC", "CQC"]),
    F("accompanied", "Accompanied by & parental responsibility", "for under-16s: who attended and who has parental responsibility", "C", ["GDC3"]),
    F("orthogoals", "Concerns & goals", "the patient's own concerns and motivation", "R", ["GDC"]),
    F("orthomh", "Ortho-relevant medical history", "e.g. asthma, epilepsy, nickel or latex allergy, bisphosphonates", "R", ["GDC", "CQC"]),
    F("habits", "Habits", "digit sucking, nail biting, contact sports", "C", ["CQC"]),
    F("skeletal", "Skeletal pattern & growth", "anteroposterior, vertical and transverse; facial asymmetry; growth stage", "R", ["GDC"]),
    F("smile", "Soft tissues & smile", "lip competence, profile, incisor show", "R", ["GDC"]),
    F("tmjfunc", "TMJ", "", "R", ["CQC"]),
    F("oh", "Oral hygiene & dental health", "plaque, caries, periodontal health, BPE", "R", ["GDC"]),
    F("incisor", "Incisor relationship, overjet & overbite", "", "R", ["GDC"], 1),
    F("arches", "Crowding, spacing & centrelines", "", "R", ["GDC"]),
    F("buccal", "Molar & canine relationships", "", "R", ["GDC"]),
    F("crossbite", "Crossbites & displacements", "", "R", ["GDC"]),
    F("xrays", "Radiographs", "OPG, lateral ceph, upper standard occlusal: justification and quality grade; report: unerupted, ectopic or absent teeth, root resorption", "C", ["CQC"], 1),
    F("ceph", "Cephalometric analysis", "e.g. ANB, MMPA, incisor angulations, as stated", "C", ["GDC"]),
    F("records", "Records taken", "photos, scans, radiographs", "R", ["GDC"]),
    F("iotn", "IOTN (DHC & AC)", "and NHS eligibility where said", "R", ["GDC"], 1),
    F("diagnosis", "Diagnosis & problem list", "", "R", ["CQC"]),
    F("options", "Options discussed", "no treatment, appliance types, extractions, orthognathic surgery; benefits, risks, duration and fees", "R", ["GDC3", "CQC"]),
    F("risks", "Risks discussed", "decalcification, root resorption, relapse, gingival recession, pain and ulcers, treatment taking longer", "R", ["GDC3"]),
    F("retention", "Retention discussed", "commitment to long-term retention", "R", ["GDC3", "GDC"]),
    F("consent", "Consent", "the patient's and parent's decision, questions and understanding", "R", ["GDC3", "CQC"]),
    F("plan", "Treatment plan", "appliance, extractions, and when treatment starts or the waiting list", "R", ["CQC"]),
  ]},
  { id: "sp_ortho_bond", forSpec: ["orthodontics"], group: "Orthodontics (specialist)", name: "Fixed appliance bond-up", recall: false, end: ["materials", "poi", "deviation", "team", "next"], fields: [
    F("consent", "Consent", "written consent checked and verbal consent confirmed today", "R", ["GDC3", "CQC"]),
    F("oh", "Oral hygiene", "", "R", ["GDC"]),
    F("appliance", "Appliance fitted", "arches, bracket system and prescription, bands or tubes, teeth bonded or left", "R", ["GDC"]),
    F("procedure", "Bonding", "isolation, etch, primer and adhesive", "R", ["CQC"]),
    F("wires", "Archwires & auxiliaries", "archwire size and material per arch, ligation, bite turbos", "R", ["GDC"], 1),
    F("poi", "Appliance instructions", "care, diet, cleaning, pain relief, what to do if something breaks; written instructions given", "R", ["CQC"]),
    F("prevention", "Preventive advice", "high-fluoride toothpaste and mouthwash", "R", ["CQC"]),
  ]},
  { id: "sp_ortho_adjust", forSpec: ["orthodontics"], group: "Orthodontics (specialist)", name: "Fixed appliance adjustment", recall: false, end: ["materials", "xrays", "poi", "prevention", "deviation", "team", "next"], fields: [
    F("appliance", "Appliance & stage", "", "R", ["GDC"]),
    F("progress", "Progress & compliance", "elastics wear, attendance, problems reported", "R", ["GDC"]),
    F("oh", "Oral hygiene, decalcification & breakages", "", "R", ["GDC"]),
    F("adjustment", "Adjustments made", "brackets rebonded or repositioned, IPR, power chain, springs", "R", ["GDC"], 1),
    F("wires", "Archwires & elastics", "archwire size and material per arch, elastic size and wear", "R", ["GDC"], 1),
  ]},
  { id: "sp_ortho_debond", forSpec: ["orthodontics"], group: "Orthodontics (specialist)", name: "Debond & retention", recall: false, end: ["materials", "poi", "deviation", "team", "next"], fields: [
    F("procedure", "Debond", "appliance removed, adhesive cleaned up, enamel checked", "R", ["CQC"]),
    F("oh", "Dental health after treatment", "decalcification, gingival health", "R", ["GDC"]),
    F("par", "Outcome", "PAR score or reduction where said, and the patient's satisfaction", "G", ["GDC"]),
    F("records", "Records taken", "end-of-treatment photos and scans", "R", ["GDC"]),
    F("retainers", "Retainers fitted", "type per arch (bonded or removable), wear regime, retainer care", "R", ["GDC3", "GDC"]),
    F("plan", "Retention review", "review schedule and who maintains bonded retainers", "R", ["CQC"]),
  ]},

  // ---------- Paediatric dentistry (specialist) ----------
  { id: "sp_paeds_assess", forSpec: ["paediatric"], group: "Paediatric dentistry (specialist)", name: "Paediatric assessment", recall: false, end: ["xrays", "rx", "team", "next"], fields: [
    F("referrer", "Referral details", "", "R", ["GDC", "CQC"]),
    F("accompanied", "Accompanied by & parental responsibility", "who attended and who has parental responsibility", "R", ["GDC3"]),
    F("mh", "Medical history", "medications, allergies, conditions; or 'no changes'", "R", ["GDC", "CQC"]),
    F("devhx", "Birth & developmental history", "only if said", "C", ["CQC"]),
    F("diet", "Diet", "sugar frequency, bottle or sippy cup at night", "R", ["CQC"]),
    F("dentalhx", "Dental history & home care", "previous treatment and how the child coped, brushing, toothpaste strength", "R", ["CQC"]),
    F("io", "Soft tissues", "", "R", ["CQC"]),
    F("examfindings", "Dentition & findings", "caries by tooth, MIH or other developmental defects, eruption", "R", ["CQC"], 1),
    F("xrays", "Radiographs", "views with justification and quality grade; report", "C", ["CQC"], 1),
    F("caries", "Caries risk", "", "R", ["CQC"]),
    F("behaviour", "Behaviour & cooperation", "e.g. Frankl rating, anxiety, as stated", "R", ["GDC"]),
    F("diagnosis", "Diagnosis", "", "R", ["CQC"]),
    F("options", "Options discussed", "e.g. prevention, restorations, extractions, inhalation sedation, general anaesthetic; benefits and risks", "R", ["GDC3", "CQC"]),
    F("consent", "Consent", "from the person with parental responsibility, and the child's assent", "R", ["GDC3", "CQC"]),
    F("prevention_child", "Prevention", "fluoride varnish, fissure sealants, toothpaste strength, diet advice", "R", ["CQC"]),
    F("plan", "Treatment plan", "", "R", ["CQC"]),
    F("safeguarding", "Safeguarding concerns", "only if the clinician raised them, including dental neglect and action taken", "C", ["CQC"]),
    F("report", "Report to referring dentist", "", "R", ["GDC"]),
  ]},
  { id: "sp_paeds_tx", forSpec: ["paediatric"], group: "Paediatric dentistry (specialist)", name: "Paediatric treatment visit", recall: false, end: ["la", "materials", "xrays", "rx", "poi", "deviation", "team", "next"], fields: [
    F("accompanied", "Accompanied by & parental responsibility", "", "R", ["GDC3"]),
    F("consent", "Consent", "from the person with parental responsibility, and the child's assent", "R", ["GDC3", "CQC"]),
    F("tooth", "Teeth treated", "", "R", ["CQC"], 1),
    F("procedure", "Treatment", "e.g. Hall crown, preformed metal crown, pulpotomy (medicament), composite or GIC, fissure sealant, extraction", "R", ["CQC"]),
    F("isolation", "Isolation", "", "C", ["CQC"]),
    F("behaviour", "Behaviour & management", "tell-show-do, distraction, inhalation sedation; how the child coped", "R", ["GDC"]),
    F("prevention_child", "Prevention", "fluoride varnish applied", "C", ["CQC"]),
  ]},
  { id: "sp_trauma", forSpec: ["paediatric", "endodontics", "restorative"], group: "Dental trauma (specialist)", name: "Dental trauma", recall: false, end: ["la", "materials", "xrays", "rx", "poi", "referral", "deviation", "team", "next"], fields: [
    F("accompanied", "Accompanied by & parental responsibility", "for under-16s", "C", ["GDC3"]),
    F("injury", "History of the injury", "when, where and how it happened, time since injury, where any lost tooth or fragment is and how it was stored, head injury signs or loss of consciousness, tetanus status", "R", ["CQC"]),
    F("mh", "Medical history", "", "R", ["GDC", "CQC"]),
    F("eo", "Extra-oral examination", "facial injuries, lacerations, TMJ, occlusion", "R", ["CQC"]),
    F("io", "Soft tissues", "lacerations, embedded fragments", "R", ["CQC"]),
    F("traumaexam", "Injured teeth", "per tooth: injury type (e.g. enamel-dentine fracture, pulp exposure, lateral luxation, avulsion), displacement, mobility, percussion, colour, sensibility tests", "R", ["CQC"], 1),
    F("xrays", "Radiographs", "views with justification and quality grade; report: root fractures, displacement, stage of root development", "R", ["CQC"], 1),
    F("photos", "Photographs", "", "G", ["CQC"]),
    F("diagnosis", "Diagnosis", "", "R", ["CQC"]),
    F("procedure", "Treatment", "e.g. repositioning, replantation, fragment reattachment, pulp cap, pulpotomy", "C", ["CQC"]),
    F("splint", "Splint", "type, teeth included, duration", "C", ["CQC"]),
    F("consent", "Consent", "", "R", ["GDC3", "CQC"]),
    F("safeguarding", "Safeguarding", "only if the clinician raised a concern (e.g. history inconsistent with the injury) and action taken", "C", ["CQC"]),
    F("review", "Follow-up", "review schedule with clinical and radiographic checks", "R", ["GDC"]),
  ]},

  // ---------- Special care dentistry (specialist) ----------
  { id: "sp_sc_assess", forSpec: ["special_care"], group: "Special care dentistry (specialist)", name: "Special care assessment", recall: false, end: ["xrays", "rx", "prevention", "team", "next"], fields: [
    F("referrer", "Referral details", "", "R", ["GDC", "CQC"]),
    F("accompanied", "Accompanied by", "carer, family member or advocate; any Lasting Power of Attorney for health and welfare", "R", ["GDC3"]),
    F("commneeds", "Communication needs", "how the patient communicates and what helps", "R", ["CQC"]),
    F("mh", "Medical history", "conditions, medications, allergies; ASA grade where said", "R", ["GDC", "CQC"]),
    F("mobility", "Mobility & access", "wheelchair, hoist, transfer, positioning", "C", ["CQC"]),
    F("dentalhx", "Dental history & home care", "who brushes, previous treatment and how it went", "R", ["CQC"]),
    F("io", "Soft tissues", "", "R", ["CQC"]),
    F("examfindings", "Examination findings", "what could be examined and the findings", "R", ["CQC"], 1),
    F("xrays", "Radiographs", "", "C", ["CQC"], 1),
    F("diagnosis", "Diagnosis", "", "R", ["CQC"]),
    F("capacity", "Mental capacity", "for this decision: whether the patient has capacity, as assessed under the Mental Capacity Act 2005", "R", ["GDC3"]),
    F("bestinterests", "Best interests", "only where the patient lacks capacity: who was consulted and the decision reached", "C", ["GDC3"]),
    F("options", "Options discussed", "e.g. prevention only, treatment under local anaesthetic, sedation or general anaesthetic", "R", ["GDC3", "CQC"]),
    F("consent", "Consent", "", "R", ["GDC3", "CQC"]),
    F("adjustments", "Reasonable adjustments", "appointment length and time, environment, desensitisation visits", "C", ["CQC"]),
    F("plan", "Treatment plan", "", "R", ["CQC"]),
    F("safeguarding", "Safeguarding concerns", "only if raised", "C", ["CQC"]),
  ]},
  { id: "sp_sc_tx", forSpec: ["special_care"], group: "Special care dentistry (specialist)", name: "Special care treatment visit", recall: false, end: ["la", "materials", "xrays", "rx", "poi", "deviation", "team", "next"], fields: [
    F("accompanied", "Accompanied by", "", "R", ["GDC3"]),
    F("capacity", "Mental capacity", "for today's treatment, as assessed", "R", ["GDC3"]),
    F("bestinterests", "Best interests", "only where the patient lacks capacity", "C", ["GDC3"]),
    F("consent", "Consent", "", "R", ["GDC3", "CQC"]),
    F("tooth", "Teeth treated", "", "C", ["CQC"], 1),
    F("procedure", "Treatment", "", "R", ["CQC"]),
    F("behaviour", "Management & adjustments", "how the patient coped, techniques used, any clinical holding (who, why, how long)", "R", ["GDC"]),
    F("care", "Advice to carers", "home care and what to watch for", "C", ["CQC"]),
  ]},

  // ---------- Oral medicine (specialist) ----------
  { id: "sp_om_consult", forSpec: ["oral_medicine"], group: "Oral medicine (specialist)", name: "Oral medicine consultation", recall: false, end: ["rx", "referral", "team", "next"], fields: [
    F("referrer", "Referral details", "referring dentist or GP, the reason and urgency (e.g. suspected cancer pathway)", "R", ["GDC", "CQC"]),
    F("hpc", "History of presenting complaint", "onset, duration, site, symptoms (pain, burning, altered taste), triggers, treatments tried", "R", ["CQC"]),
    F("mh", "Medical history", "conditions, medications (including new ones), allergies, skin, eye or genital symptoms where relevant", "R", ["GDC", "CQC"]),
    F("riskf", "Smoking, alcohol & other risk factors", "tobacco in any form, alcohol units, betel or paan", "R", ["CQC"]),
    F("eo", "Extra-oral examination", "lymph nodes, salivary glands, cranial nerves, skin", "R", ["CQC"]),
    F("io", "Soft tissues", "", "R", ["CQC"]),
    F("lesion", "Lesion description", "site, size (mm), colour, surface, texture, borders, induration, tenderness", "R", ["CQC"], 1),
    F("photos", "Clinical photographs", "", "G", ["CQC"]),
    F("differential", "Differential diagnosis", "only as the clinician stated", "R", ["CQC"]),
    F("investigations", "Investigations", "biopsy, blood tests, swabs, imaging requested", "C", ["CQC"]),
    F("diagnosis", "Working diagnosis", "only as the clinician stated", "C", ["CQC"]),
    F("options", "Options & information given", "management options and leaflets", "R", ["GDC3", "CQC"]),
    F("consent", "Consent", "", "R", ["GDC3", "CQC"]),
    F("plan", "Management plan", "", "R", ["CQC"]),
    F("followup", "Results & follow-up", "how and when results will be given, review interval", "R", ["GDC"]),
    F("report", "Letter to referrer & GP", "", "R", ["GDC"]),
  ]},
  { id: "sp_om_review", forSpec: ["oral_medicine"], group: "Oral medicine (specialist)", name: "Oral medicine review", recall: false, end: ["rx", "referral", "team", "next"], fields: [
    F("hpc", "Progress since last visit", "symptoms, response to treatment, side effects", "R", ["CQC"]),
    F("mh", "Medical history", "changes or 'no changes'", "R", ["GDC", "CQC"]),
    F("io", "Soft tissues", "", "R", ["CQC"]),
    F("lesion", "Lesion description", "compared with last time: site, size, colour, surface", "R", ["CQC"], 1),
    F("photos", "Clinical photographs", "", "G", ["CQC"]),
    F("results", "Results reviewed", "histopathology, blood tests, swabs, as the clinician stated", "C", ["CQC"]),
    F("diagnosis", "Diagnosis", "", "C", ["CQC"]),
    F("plan", "Management plan", "", "R", ["CQC"]),
    F("followup", "Follow-up", "review interval or discharge", "R", ["GDC"]),
    F("report", "Letter to referrer & GP", "", "C", ["GDC"]),
  ]},
  { id: "sp_biopsy", forSpec: ["oral_medicine", "oral_surgery", "omfp"], group: "Oral medicine (specialist)", name: "Oral biopsy", recall: false, end: ["la", "materials", "rx", "poi", "deviation", "team", "next"], fields: [
    F("site", "Site & lesion", "site and description of the lesion", "R", ["CQC"], 1),
    F("indication", "Indication", "the reason for biopsy and suspected diagnosis", "R", ["CQC"]),
    F("consent", "Consent", "written consent: scarring, altered sensation, bleeding, that results may need further tests", "R", ["GDC3", "CQC"]),
    F("checklist", "Safety checks", "patient, site and consent confirmed (surgical safety checklist)", "R", ["CQC"]),
    F("procedure", "Biopsy", "incisional, excisional or punch; size; margin", "R", ["CQC"]),
    F("specimen", "Specimen", "fixative (e.g. formalin), pot labelled, request form with clinical details, sent to which laboratory", "R", ["CQC"]),
    F("closure", "Closure & sutures", "suture type and size", "R", ["CQC"]),
    F("haemostasis", "Haemostasis", "", "R", ["CQC"]),
    F("followup", "Results", "how and when results will be given", "R", ["GDC"]),
  ]},

  // ---------- Reports (radiology, pathology, microbiology, public health) ----------
  // Reports print their sections in the order below, with no clinical-record headings.
  { id: "sp_radiology", forSpec: ["dmfr"], group: "Dental & maxillofacial radiology (specialist)", name: "Radiology report (CBCT or radiograph)", core: false, recall: false, fields: [
    F("rpt_request", "Request & clinical question", "referrer, the clinical question asked", "R", ["CQC"]),
    F("rpt_justification", "Justification", "IR(ME)R justification and who justified the exposure", "R", ["CQC"]),
    F("rpt_exposure", "Examination", "modality, field of view, exposure settings, date, operator", "R", ["CQC"]),
    F("rpt_quality", "Image quality", "quality grade and any artefacts limiting interpretation", "R", ["CQC"]),
    F("rpt_findings", "Findings", "systematically, by region, answering the clinical question first", "R", ["CQC"]),
    F("rpt_incidental", "Incidental findings", "everything else in the field of view, including outside the area of interest", "R", ["CQC"]),
    F("rpt_conclusion", "Conclusion", "", "R", ["CQC"]),
    F("rpt_recommend", "Recommendations", "e.g. further imaging, referral, clinical correlation", "C", ["CQC"]),
  ]},
  { id: "sp_histopath", forSpec: ["omfp"], group: "Oral & maxillofacial pathology (specialist)", name: "Histopathology report", core: false, recall: false, fields: [
    F("rpt_specimen", "Specimen", "type, site, how received (e.g. in formalin), labelling checked", "R", ["CQC"]),
    F("rpt_clinical", "Clinical details", "from the request form, including the clinical differential", "R", ["CQC"]),
    F("rpt_macro", "Macroscopic description", "size, colour, orientation, blocks taken", "R", ["CQC"]),
    F("rpt_micro", "Microscopic description", "", "R", ["CQC"]),
    F("rpt_special", "Special stains & immunohistochemistry", "only if done", "C", ["CQC"]),
    F("rpt_diagnosis", "Diagnosis", "including dysplasia grade and margin status where relevant", "R", ["CQC"]),
    F("rpt_comment", "Comment", "advice to the clinician", "C", ["CQC"]),
    F("rpt_communication", "Urgent communication", "only if an urgent result was phoned or emailed: to whom and when", "C", ["CQC"]),
  ]},
  { id: "sp_micro", forSpec: ["oral_microbiology"], group: "Oral microbiology (specialist)", name: "Microbiology report & advice", core: false, recall: false, fields: [
    F("rpt_specimen", "Specimen", "type (e.g. pus aspirate, swab, oral rinse), site, date collected", "R", ["CQC"]),
    F("rpt_clinical", "Clinical details", "from the request, including antimicrobials already given", "R", ["CQC"]),
    F("rpt_tests", "Tests performed", "e.g. microscopy, culture, PCR", "R", ["CQC"]),
    F("rpt_results", "Results", "organisms identified and quantities", "R", ["CQC"]),
    F("rpt_sensitivity", "Antimicrobial susceptibility", "", "C", ["CQC"]),
    F("rpt_interpretation", "Interpretation", "", "R", ["CQC"]),
    F("rpt_advice", "Advice", "antimicrobial choice, dose and duration where advised, and stewardship advice", "C", ["CQC"]),
    F("rpt_communication", "Communication", "who was told and when, if urgent", "C", ["CQC"]),
  ]},
  { id: "sp_dph", forSpec: ["dph"], group: "Dental public health (specialist)", name: "Public health advice record", core: false, recall: false, fields: [
    F("rpt_attendees", "Meeting or contact", "date, who was present or who asked", "R", ["GDC"]),
    F("rpt_question", "Question or purpose", "", "R", ["GDC"]),
    F("rpt_evidence", "Evidence & data considered", "e.g. epidemiological survey data, guidance, needs assessment", "C", ["GDC"]),
    F("rpt_discussion", "Discussion", "", "C", ["GDC"]),
    F("rpt_recommend", "Advice & recommendations", "", "R", ["GDC"]),
    F("rpt_actions", "Actions", "each action with its owner and deadline", "R", ["GDC"]),
  ]},
  // ---------- General & preventive ----------
  { id: "exam_new", group: "General & preventive", name: "New patient examination", end: EXAM_END, fields: [
    F("dentalhx", "Dental history", "previous care, attendance pattern, anxiety", "G", ["CQC"]),
    F("social", "Social history", "smoking, alcohol, diet/sugar, contact sports, musical instruments", "G", ["CQC"]),
    F("eo", "Extra-oral examination", "TMJ, muscles, lymph nodes, skin and lips", "R", ["CQC"]),
    F("io", "Soft tissues & oral cancer screen", "Record the oral cancer screening outcome separately if stated.", "R", ["CQC"]),
    F("bpe", "Periodontal screening (BPE)", "scores by sextant; pocket charting if indicated", "R", ["CQC"], 1),
    F("charting", "Hard tissues & charting", "teeth: caries, existing and defective restorations, root fillings, fractures, mobility, wear, prostheses; one tooth per line", "R", ["CQC"], 1),
    F("occlusion", "Occlusion & TMJ function", "", "G", ["CQC"]),
    F("risk", "Risk assessment", "caries, periodontal disease, tooth surface loss and oral cancer: low, medium or high for each, as the clinician stated", "R", ["CQC"]),
    F("diagnosis", "Diagnosis", "only what the clinician stated", "R", ["CQC"]),
    F("treatment", "Treatment provided today", "", "C", ["CQC"]),
    F("plan", "Treatment plan", "itemised, NHS and private separated, costs", "R", ["CQC"]),
  ]},
  { id: "exam_recall", group: "General & preventive", name: "Recall examination", layout: "exam", core: false, instructions: EXAM_INSTRUCTIONS, fields: EXAM_LAYOUT },
  { id: "review", group: "General & preventive", name: "Review appointment", core: false, recall: false, fields: [
    F("attendance", "Reason for review", "reason, prior treatment and timing only as stated", "C", ["GDC"]),
    F("symptoms", "Patient-reported symptoms & progress", "reported change, duration, concerns, response to treatment", "C", ["GDC"]),
    F("exam", "Review findings & investigations", "only examination findings, tests and radiographs explicitly recorded; if intra-oral soft tissues were assessed, " + window.DN_SOFT_TISSUE_RULE, "C", ["CQC"]),
    F("assessment", "Clinical assessment", "clinician's stated assessment or diagnosis only", "C", ["GDC"]),
    F("discussion", "Discussion & treatment provided", "options, advice and any treatment actually performed", "C", ["GDC"]),
    F("plan", "Agreed next steps", "explicit decisions, follow-up, referrals or review interval", "C", ["GDC"]),
  ]},
  { id: "urgent", group: "General & preventive", name: "Urgent / emergency appointment", fields: [
    F("pain", "Pain history", "site, onset, character, radiation, timing, triggers and relief, severity, painkillers taken", "R", ["CQC"]),
    F("systemic", "Swelling & systemic signs", "fever, trismus, difficulty swallowing or breathing, spreading swelling", "C", ["GDC"]),
    F("exam", "Examination & special tests", "sensibility, percussion, palpation, mobility, probing", "R", ["CQC"]),
    F("diagnosis", "Diagnosis", "only what the clinician stated", "R", ["CQC"]),
    F("treatment", "Treatment provided", "", "R", ["CQC"]),
    F("safetynet", "Safety-net advice", "when and how to seek urgent help", "R", ["GDC"]),
  ]},
  { id: "hygiene", group: "General & preventive", name: "Hygienist / therapist visit", fields: [
    F("risk", "Risk assessment", "caries, periodontal disease, tooth surface loss and oral cancer: low, medium or high for each, as the clinician stated", "G", ["CQC"]),
    F("access", "Prescription or direct access", "prescribing dentist and date, or direct access", "C", ["GDC"]),
    F("periostatus", "Periodontal status", "BPE or pocket chart changes, bleeding", "R", ["GDC"], 1),
    F("scores", "Plaque & bleeding scores", "", "G", ["GDC"], 1),
    F("treatment", "Treatment provided", "areas treated, instruments, PMPR/scaling, polish", "R", ["CQC"]),
    F("ohi", "Oral hygiene instruction", "technique, interdental brush sizes, toothpaste", "R", ["CQC"]),
    F("smoking", "Smoking cessation advice", "Very Brief Advice given, signposting", "C", ["GDC"]),
  ]},

  // ---------- Restorative ----------
  { id: "filling", group: "Restorative", name: "Direct restoration (filling)", fields: [
    F("tooth", "Tooth & surfaces", "", "R", ["CQC"], 1),
    F("findings", "Findings", "caries depth, cracks, pulp involvement", "R", ["GDC"]),
    F("isolation", "Isolation", "rubber dam, cotton wool, other", "G", ["GDC"]),
    F("procedure", "Procedure", "caries removal, liner/base, bonding, matrix, material and shade", "R", ["CQC"]),
    F("occlusion", "Occlusion & contacts checked", "", "R", ["CQC"]),
  ]},
  { id: "indirect", group: "Restorative", name: "Crown, bridge, onlay or veneer", fields: [
    F("stage", "Stage", "preparation, impressions/scan, try-in, fit", "R", ["CQC"]),
    F("tooth", "Tooth / teeth", "", "R", ["CQC"], 1),
    F("prep", "Preparation details", "core, margins, retraction", "G", ["CQC"]),
    F("shade", "Shade", "", "C", ["CQC"]),
    F("impressions", "Impressions / scan & bite", "", "C", ["CQC"]),
    F("temp", "Provisional restoration", "material and cement", "C", ["CQC"]),
    F("lab", "Lab prescription & statement of conformity", "", "C", ["GDC", "CQC"]),
    F("cementation", "Fit & cementation", "checks, cement used", "C", ["CQC"]),
    F("occlusion", "Occlusion & contacts checked", "", "C", ["CQC"]),
  ]},
  { id: "dentures", group: "Restorative", name: "Dentures", fields: [
    F("stage", "Stage", "impressions, jaw registration, try-in, fit, review/ease", "R", ["GDC"]),
    F("type", "Denture type & arch", "full/partial, acrylic/cobalt-chrome", "R", ["GDC"]),
    F("details", "Stage details", "impression material, OVD, mould and shade, try-in feedback, fit checks", "R", ["GDC"]),
    F("lab", "Lab prescription & statement of conformity", "", "C", ["GDC"]),
    F("care", "Denture care advice", "", "C", ["GDC"]),
  ]},

  // ---------- Endodontics ----------
  { id: "endo", group: "Endodontics", name: "Root canal treatment", fields: [
    F("tooth", "Tooth & visit", "tooth, first or subsequent visit", "R", ["CQC"], 1),
    F("pulpdx", "Pulpal & periapical diagnosis", "only what the clinician stated", "R", ["CQC"]),
    F("tests", "Special tests", "sensibility, percussion, palpation, mobility, probing", "C", ["GDC"]),
    F("isolation", "Rubber dam / isolation", "", "R", ["CQC"]),
    F("access", "Access & canals located", "", "C", ["CQC"]),
    F("wl", "Working lengths", "per canal, reference point, method", "C", ["CQC"], 1),
    F("prep", "Instrumentation", "system, final file/taper per canal", "C", ["CQC"], 1),
    F("irrigation", "Irrigation", "agent, concentration, activation", "C", ["CQC"]),
    F("medicament", "Intracanal medicament", "", "C", ["CQC"]),
    F("obturation", "Obturation", "technique, sealer", "C", ["CQC"]),
    F("coronal", "Coronal seal / temporary", "", "C", ["CQC"]),
    F("prognosis", "Prognosis & definitive restoration discussed", "", "G", ["GDC"]),
  ]},

  // ---------- Periodontics ----------
  { id: "perio", group: "Periodontics", name: "Periodontal assessment & therapy", fields: [
    F("risk", "Risk assessment", "caries, periodontal disease, tooth surface loss and oral cancer: low, medium or high for each, as the clinician stated", "G", ["CQC"]),
    F("riskf", "Risk factors", "smoking, diabetes, other factors as stated", "R", ["GDC"]),
    F("chart", "Pocket chart summary", "pockets ≥4 mm, recession, bleeding %, mobility, furcation", "R", ["GDC"], 1),
    F("scores", "Plaque & bleeding scores", "", "R", ["GDC"], 1),
    F("diagnosis", "Diagnosis (BSP staging & grading)", "stage, grade, extent, current status: only as stated", "R", ["CQC"]),
    F("therapy", "Treatment provided", "step of care, quadrants, PMPR/root surface debridement", "C", ["CQC"]),
    F("ohi", "OHI & behaviour change", "", "R", ["GDC"]),
    F("reeval", "Re-evaluation plan", "", "C", ["GDC"]),
  ]},

  // ---------- Oral surgery & implants ----------
  { id: "exo", group: "Oral surgery & implants", name: "Extraction (simple or surgical)", fields: [
    F("tooth", "Tooth", "", "R", ["CQC"], 1),
    F("indication", "Indication / diagnosis", "", "R", ["CQC"]),
    F("risks", "Specific risks discussed", "pain, swelling, bleeding, dry socket, nerve injury, sinus, fracture", "R", ["GDC3", "GDC"]),
    F("technique", "Technique", "forceps/elevators, flap, bone removal, sectioning", "R", ["CQC"]),
    F("completion", "Tooth removed complete?", "complete or any retained fragments", "R", ["CQC"]),
    F("haemostasis", "Haemostasis & sutures", "", "R", ["CQC"]),
  ]},
  { id: "implant_surg", group: "Oral surgery & implants", name: "Implant placement", fields: [
    F("site", "Site", "", "R", ["GDC"], 1),
    F("planning", "Planning & imaging", "CBCT, surgical guide", "G", ["GDC"]),
    F("implant", "Implant system, size & lot number", "for traceability", "R", ["CQC", "GDC"], 1),
    F("torque", "Insertion torque / stability", "Ncm, ISQ", "R", ["GDC"], 1),
    F("graft", "Grafting & membrane", "materials with lot numbers", "C", ["CQC", "GDC"], 1),
    F("closure", "Healing abutment / cover screw & sutures", "", "R", ["GDC"]),
  ]},
  { id: "implant_rest", group: "Oral surgery & implants", name: "Implant restoration / review", fields: [
    F("site", "Site", "", "R", ["GDC"], 1),
    F("components", "Components & lot numbers", "", "C", ["CQC", "GDC"], 1),
    F("screwtorque", "Screw torque", "", "C", ["GDC"], 1),
    F("checks", "Fit, occlusion & soft tissue checks", "", "R", ["GDC"]),
    F("maintenance", "Maintenance advice", "", "G", ["GDC"]),
  ]},

  // ---------- Orthodontics ----------
  { id: "ortho_assess", group: "Orthodontics", name: "Orthodontic assessment", fields: [
    F("iotn", "IOTN (DHC & AC)", "", "R", ["GDC"], 1),
    F("skeletal", "Skeletal pattern", "", "R", ["GDC"]),
    F("incisor", "Incisor relationship, overjet & overbite", "", "R", ["GDC"], 1),
    F("arches", "Crowding, spacing & centrelines", "", "R", ["GDC"]),
    F("buccal", "Molar & canine relationships", "", "R", ["GDC"]),
    F("records", "Records taken", "photos, scans, radiographs", "C", ["GDC"]),
    F("retention", "Retention discussed", "commitment to long-term retention", "R", ["GDC3", "GDC"]),
  ]},
  // A full orthodontic assessment for clear aligners: what a specialist or a dento-legal reviewer would expect
  // to see before aligner treatment is offered (baseline, diagnosis, suitability, informed consent, retention).
  { id: "aligner_consult", skipStart: ["attendance"], group: "Orthodontics", name: "Clear aligner consultation", recall: false, end: ["referral", "team", "next"], fields: [
    F("orthogoals", "Reason for attendance, goals & expectations", "what they want to change, in their own words; previous orthodontics and relapse; timescale or events; motivation", "R", ["GDC"]),
    F("orthomh", "Orthodontically relevant history", "bisphosphonates or other antiresorptives, allergies to plastics, latex or nickel, epilepsy, diabetes, joint conditions, pregnancy; or 'none'", "R", ["GDC", "CQC"]),
    F("dentalhx", "Dental history", "regular dentist and dental fitness, previous orthodontics and retainers, trauma, root-treated teeth, extractions", "R", ["CQC"]),
    F("habits", "Habits & lifestyle", "bruxism, digit sucking, nail biting, tongue thrust, smoking or vaping, contact sports, wind instruments, ability to wear aligners 22 hours a day", "G", ["GDC"]),
    F("skeletal", "Skeletal pattern", "anteroposterior (Class I, II or III, with severity), vertical (FMPA, lower face height), transverse and facial asymmetry", "R", ["GDC"]),
    F("smile", "Facial profile & smile", "profile, lip competence, incisor show at rest and on smiling, smile arc, gingival display, buccal corridors, upper and lower centrelines to the facial midline", "R", ["GDC"]),
    F("tmjfunc", "TMJ & mandibular function", "maximum opening in mm, deviation, clicks or crepitus, pain or tenderness, history of TMD; baseline before tooth movement", "R", ["GDC"]),
    F("io", "Soft tissues", "soft tissues and oral cancer screen, frenal attachments, tongue", "R", ["CQC"]),
    F("oh", "Oral hygiene", "plaque control and gingival condition", "R", ["GDC"]),
    F("bpe", "Periodontal screening (BPE)", "scores by sextant; periodontal health must be stable before tooth movement", "R", ["CQC"], 1),
    F("recession", "Gingival recession & biotype", "sites and depth of recession, thin or thick biotype, keratinised tissue, black triangles", "R", ["GDC"]),
    F("dentition", "Dentition", "teeth present, missing, unerupted or impacted; caries and restoration status; crowns and veneers (affect attachments); tooth size or shape anomalies; tooth wear", "R", ["CQC"], 1),
    F("incisor", "Incisor relationship, overjet & overbite", "incisor classification, overjet in mm, overbite (increased, reduced, complete or incomplete, open bite in mm)", "R", ["GDC"], 1),
    F("arches", "Crowding, spacing & alignment", "crowding or spacing per arch in mm (mild, moderate or severe), rotations, displaced teeth, incisor inclination, curve of Spee, centrelines", "R", ["GDC"], 1),
    F("buccal", "Molar & canine relationships", "right and left, in units", "R", ["GDC"], 1),
    F("crossbite", "Crossbites & displacements", "anterior or posterior crossbites with teeth involved, scissor bites, any displacement on closure", "R", ["GDC"], 1),
    F("records", "Records taken", "extra- and intra-oral photographs, intraoral scan or impressions, radiographs", "R", ["GDC"]),
    F("xrays", "Radiographs", "views (OPG, bitewings, periapicals, cephalogram if indicated), justification, report including root length or resorption, bone levels, pathology and unerupted teeth, quality grade", "R", ["CQC"], 1),
    F("risk", "Risk assessment", "caries, periodontal, root resorption, relapse and compliance risk, as the clinician stated", "R", ["CQC"]),
    F("diagnosis", "Orthodontic diagnosis & problem list", "malocclusion classification, then the problems in each plane (anteroposterior, vertical, transverse) and alignment, as the clinician stated", "R", ["GDC"]),
    F("iotn", "IOTN (DHC & AC)", "", "R", ["GDC"], 1),
    F("suitability", "Aligner suitability & complexity", "the clinician's view of whether aligners are suitable, how complex the case is, and any features that limit predictability or need specialist referral", "R", ["GDC"]),
    F("options", "Options discussed", "clear aligners (system), fixed appliances, referral to a specialist orthodontist, restorative or limited alternatives, no treatment; benefits and limitations of each", "R", ["GDC3", "CQC"]),
    F("risks", "Risks discussed", "decalcification and caries, root resorption, gingival recession, relapse, attachments and IPR, TMJ discomfort, speech, need for 22-hour wear, refinements, result may differ from the simulation", "R", ["GDC3"]),
    F("expectations", "Expectations, duration & limitations", "estimated treatment time and number of aligners, review appointments, what aligners can and cannot achieve, the simulation is a guide not a guarantee", "R", ["GDC3"]),
    F("retention", "Retention", "need for long-term retention, fixed and/or removable retainers, wear regime, replacement and cost", "R", ["GDC3", "GDC"]),
    F("fees", "Fees & what's included", "total fee, what it includes (refinements, retainers, reviews, whitening), payment terms", "C", ["GDC3", "CQC"]),
    F("consent", "Consent", "consent to records today; time to reflect; written consent before treatment starts; the patient's questions and understanding", "R", ["GDC3", "CQC"]),
    F("ohi", "Oral hygiene & preventive advice", "fluoride toothpaste, diet, cleaning teeth before aligners go back in, aligner care", "R", ["CQC"]),
    F("plan", "Plan & next steps", "dental or periodontal treatment needed first, scan and simulation review, consent, start date", "R", ["CQC"]),
  ]},
  { id: "ortho_review", group: "Orthodontics", name: "Orthodontic review / adjustment", end: ["materials", "xrays", "poi", "prevention", "referral", "deviation", "team", "next"], fields: [
    F("appliance", "Appliance & stage", "fixed/aligner, current stage or aligner number", "R", ["GDC"]),
    F("progress", "Progress & compliance", "wear, elastics, attendance", "R", ["GDC"]),
    F("adjustment", "Adjustments made", "archwires, elastics, IPR, attachments", "R", ["GDC"], 1),
    F("oh", "Oral hygiene & breakages", "", "R", ["GDC"]),
  ]},

  // ---------- Paediatrics ----------
  { id: "paeds", group: "Paediatrics", name: "Child appointment", end: ["la", "materials", "xrays", "rx", "poi", "referral", "deviation", "team", "next"], fields: [
    F("accompanied", "Accompanied by & parental responsibility", "who attended and who gave consent", "R", ["GDC3"]),
    F("behaviour", "Behaviour & management", "", "G", ["GDC"]),
    F("caries", "Caries risk", "", "R", ["CQC"]),
    F("examfindings", "Examination findings", "", "R", ["CQC"]),
    F("prevention_child", "Fluoride & preventive care", "fluoride varnish applied, fissure sealants, toothpaste strength advised", "R", ["CQC"]),
    F("treatment", "Treatment provided", "", "C", ["CQC"]),
    F("safeguarding", "Safeguarding concerns", "only if the clinician raised them", "C", ["CQC"]),
  ]},

  // ---------- Sedation ----------
  { id: "sedation", group: "Sedation", name: "Conscious sedation", fields: [
    F("asa", "ASA grade & pre-sedation assessment", "", "R", ["GDC"]),
    F("escort", "Escort & pre-op instructions confirmed", "escort present, eating/drinking, transport home", "R", ["GDC"]),
    F("baseline", "Baseline observations", "BP, pulse, SpO2", "R", ["GDC"], 1),
    F("drugs", "Sedation drug, batch, doses & times", "", "R", ["CQC", "GDC"], 1),
    F("monitoring", "Monitoring during procedure", "", "R", ["GDC"], 1),
    F("sedteam", "Sedation team present", "", "R", ["GDC"]),
    F("procedure", "Dental procedure performed", "", "R", ["CQC"]),
    F("recovery", "Recovery & discharge", "discharge criteria met, discharged to escort, time, written instructions", "R", ["GDC"]),
  ]},

  // ---------- Cosmetic ----------
  { id: "whitening", group: "Cosmetic", name: "Tooth whitening", fields: [
    F("age", "Patient is 18 or over", "", "R", ["GDC"]),
    F("shade", "Shade before & target", "", "R", ["GDC"]),
    F("product", "Product & peroxide concentration", "", "R", ["CQC", "GDC"], 1),
    F("trays", "Trays & first cycle", "", "C", ["GDC"]),
    F("sensitivity", "Sensitivity & usage advice", "", "R", ["GDC"]),
  ]},
  // Cosmetic consultation (bonding, veneers, whitening, aligner finishing): built from comparing a drafted
  // consultation with another scribe's note of the same appointment, so the history, findings and plan read clinically.
  { id: "cosmetic_consult", group: "Cosmetic", name: "Cosmetic consultation", recall: false, end: ["xrays", "materials", "prevention", "referral"], fields: [
    F("hpc", "History of presenting complaint", "how long; any treatment so far and its stage (e.g. aligner number); expected versus actual timescale; how the patient feels about it and the impact (e.g. feels teeth look worse, motivation waning)", "R", ["CQC"]),
    F("goals", "Patient's goals & expectations", "what the patient wants to change and why, in their own words where useful; any deadline or event", "R", ["GDC"]),
    F("dentalhx", "Dental history", "previous orthodontic or cosmetic treatment and the clinicians involved (by name and role); regular hygiene visits and how often; bruxism", "G", ["CQC"]),
    F("photos", "Clinical photographs & records", "\"Clinical photographs collected and added to patient file.\" only if taken; scans, smile design or mock-up if done", "C", ["CQC"]),
    F("smile", "Smile & facial assessment", "lip line, tooth display, midlines, buccal corridors, gingival display, symmetry, as said", "G", ["GDC"]),
    F("io", "Soft tissues & periodontal health", "soft tissues, oral cancer screen, gingival health and biotype, BPE", "R", ["CQC"]),
    F("teeth", "Teeth", "shade, shape (e.g. triangular or tapered), proportions, black triangles, spacing, tooth wear, mamelons and existing restorations, one tooth or area per line; then pertinent negatives the clinician said (e.g. canines not excessively pointed, teeth otherwise healthy)", "R", ["CQC"]),
    F("occlusion", "Occlusion & parafunction", "", "G", ["CQC"]),
    F("diagnosis", "Diagnosis", "each condition the clinician named, one per line, by tooth or area (e.g. black triangles lower anterior teeth; tooth wear incisal edges upper central incisors); the cause only as the clinician explained it", "R", ["CQC"]),
    F("plan", "Treatment plan", "the agreed sequence, one item per line, in the order it will be done (e.g. whitening first, then composite bonding, then retainers); each optional item starting \"Optional:\"; fees as stated", "R", ["CQC"]),
    F("next", "Next steps & follow-up", "appointments, with whom and when; written plan and estimate to be sent", "R", ["CQC"]),
  ]},
  { id: "toxin", group: "Facial aesthetics", name: "Toxin consult & treatment", core: false, fields: [
    F("concern", "Presenting concern & goals", "", "R"), F("history", "Medical history & screening", "medications, allergies, pregnancy, neuromuscular conditions, previous treatments", "R"),
    F("assessment", "Facial assessment", "at rest and on animation", "R"), F("discussion", "Options, risks & alternatives discussed", "", "R"),
    F("consent", "Consent & time to reflect", "", "R"), F("photos", "Photographs", "", "R"),
    F("product", "Product, batch & reconstitution", "", "R", null, 1), F("treatment", "Areas & units", "", "R", null, 1),
    F("outcome", "Immediate outcome", "", "G"), F("aftercare", "Aftercare given", "", "R"), F("review", "Review plan", "", "R"),
  ]},
  { id: "filler", group: "Facial aesthetics", name: "Dermal filler", core: false, fields: [
    F("concern", "Presenting concern & goals", "", "R"), F("history", "Medical history & screening", "", "R"),
    F("assessment", "Facial assessment", "", "R"), F("discussion", "Options, risks & alternatives discussed", "incl. vascular occlusion", "R"),
    F("consent", "Consent & time to reflect", "", "R"), F("photos", "Photographs", "", "R"),
    F("product", "Product, batch & expiry", "", "R", null, 1), F("treatment", "Areas, volumes & technique", "", "R", null, 1),
    F("safety", "Safety checks", "skin colour/capillary refill, hyaluronidase on site", "R"), F("aftercare", "Aftercare given", "", "R"), F("review", "Review plan", "", "R"),
  ]},
];

// The recall examination as it was before the examination layout: used to show notes drafted with it.
window.EXAM_RECALL_V1 = { id: "exam_recall", group: "General & preventive", name: "Recall examination", legacy: true, end: EXAM_END, fields: [
    F("social", "Social history update", "smoking, alcohol, diet", "G", ["CQC"]),
    F("eo", "Extra-oral examination", "", "R", ["CQC"]),
    F("io", "Soft tissues & oral cancer screen", "Record the oral cancer screening outcome separately if stated.", "R", ["CQC"]),
    F("bpe", "Periodontal screening (BPE)", "", "R", ["CQC"], 1),
    F("charting", "Hard tissues & charting", "teeth: caries, restorations, fractures, wear; changes since last visit, one tooth per line", "R", ["CQC"], 1),
    F("risk", "Risk assessment", "caries, periodontal disease, tooth surface loss and oral cancer: low, medium or high for each, as the clinician stated", "R", ["CQC"]),
    F("diagnosis", "Diagnosis", "only what the clinician stated", "R", ["CQC"]),
    F("treatment", "Treatment provided today", "e.g. scale and polish, fluoride varnish", "C", ["CQC"]),
    F("plan", "Treatment plan", "itemised, NHS and private separated, costs", "C", ["CQC"]),
  ]};

// UK record headings. Built-in templates are printed under these, in this order: "C/O: …" on one line.
window.NOTE_HEADS = [
  ["CO", "C/O"], ["MH", "MH"], ["DH", "DH"], ["SH", "SH"], ["EO", "E/O"], ["IO", "I/O"], ["BPE", "BPE"],
  ["XR", "Radiographs"], ["RISK", "Risk"], ["DX", "Diagnosis"], ["OPT", "Treatment options"], ["CONSENT", "Consent"], ["TX", "Treatment"], ["POI", "POI"], ["PLAN", "Treatment plan"], ["RECALL", "Recall"],
];
const HEAD_OF = {
  CO: "attendance referrer injury hpc orthogoals goals pain concern concerns accompanied commneeds", MH: "mh oncology devhx history asa age baseline orthomh", DH: "dentalhx toothhx", SH: "social smoking riskf habits diet mobility",
  EO: "eo systemic assessment skeletal smile tmjfunc",
  IO: "io lesion dentition charting teeth wear prostheses traumaexam occlusion exam findings tests examfindings incisor arches buccal crossbite appliance progress par oh records photos shade siteassess integration",
  BPE: "bpe recession periostatus scores chart", XR: "xrays ceph planning", RISK: "risk caries implantrisk", DX: "investigations differential results stability wearcause diagnosis pulpdx indication iotn suitability",
  OPT: "options graftplan discussion risks prognosis expectations retention fees info", CONSENT: "capacity bestinterests graftconsent consent escort",
  TX: "tooth site checklist preop stage type treatment details la isolation magnification removal access gpremoval obstacles wl prep irrigation medicament obturation coronal procedure retainers splint impressions jawreg tryin temp lab cementation flap defect debride boneremoval technique completion socket osteotomy rootend retrofill specimen implant position torque graft membrane donor closure haemostasis provisional components screwtorque screwaccess checks adjustment wires therapy prevention_child product trays drugs monitoring sedteam safety outcome complications materials rx behaviour deviation team",
  POI: "poi safetynet aftercare care maintenance passport sensitivity ohi prevention recovery",
  PLAN: "plan definitive healing mdt adjustments next referral report followup reeval spc review safeguarding other", RECALL: "recall",
};
const FIELD_HEAD = {};
Object.entries(HEAD_OF).forEach(([h, ids]) => ids.split(" ").forEach((id, i) => { FIELD_HEAD[id] = [h, i]; }));
// Where the same field id means something different in one template.
const HEAD_OVERRIDE = { "hygiene:access": "DH", "general:discussion": "CO", "general:outcome": "PLAN", "indirect:shade": "TX", "toxin:history": "MH", "filler:history": "MH" };
// Short names used when a heading holds more than one section ("I/O: soft tissues healthy. Charting: …").
// "" marks the main section of a heading, printed without a sub-name.
window.FIELD_SHORT = {
  hpc: "History of presenting complaint", goals: "Goals & expectations", teeth: "Teeth",
  attendance: "", mh: "", risk: "", recall: "", dentalhx: "", social: "", eo: "", io: "Soft tissues", bpe: "", xrays: "", diagnosis: "", options: "", consent: "", treatment: "", poi: "", plan: "",
  discussion: "", concern: "", history: "", chart: "", exam: "",
  pain: "Pain history", concerns: "Concerns", accompanied: "Accompanied by", age: "Age 18+", asa: "ASA", baseline: "Baseline obs",
  smoking: "Smoking", riskf: "Risk factors", systemic: "Swelling/systemic signs", assessment: "Facial assessment", skeletal: "Skeletal",
  charting: "Hard tissues", occlusion: "Occlusion", findings: "Findings", tests: "Special tests", examfindings: "Findings", incisor: "Incisors, OJ & OB",
  arches: "Crowding & spacing", buccal: "Molar & canine relationships", crossbite: "Crossbites", orthogoals: "Goals & expectations", orthomh: "Ortho-relevant", habits: "Habits", smile: "Profile & smile", tmjfunc: "TMJ function", dentition: "Dentition", recession: "Recession & biotype", suitability: "Aligner suitability", expectations: "Expectations & duration", fees: "Fees", appliance: "Appliance", progress: "Progress", oh: "OH", records: "Records",
  photos: "Photos", shade: "Shade", periostatus: "Perio status", scores: "Plaque & bleeding", planning: "Planning", pulpdx: "Pulpal/periapical",
  indication: "Indication", caries: "Caries", iotn: "IOTN", risks: "Risks", prognosis: "Prognosis", retention: "Retention",
  info: "Advice given", escort: "Escort", tooth: "Tooth", site: "Site", stage: "Stage", type: "Type", details: "Details", la: "LA", isolation: "Isolation",
  access: "Access", wl: "WL", prep: "Prep", irrigation: "Irrigation", medicament: "Medicament", obturation: "Obturation", coronal: "Coronal seal",
  procedure: "Procedure", impressions: "Impressions/scan", temp: "Provisional", lab: "Lab", cementation: "Cementation", technique: "Technique",
  completion: "Completion", haemostasis: "Haemostasis", implant: "Implant", torque: "Torque", graft: "Graft", closure: "Closure", components: "Components",
  screwtorque: "Screw torque", checks: "Checks", adjustment: "Adjustments", therapy: "Therapy", prevention_child: "Prevention", product: "Product",
  trays: "Trays", drugs: "Sedation drugs", monitoring: "Monitoring", sedteam: "Sedation team", safety: "Safety checks", outcome: "Outcome",
  materials: "Materials", rx: "Rx", behaviour: "Behaviour", deviation: "Deviation from protocol", team: "Team", safetynet: "Safety-net",
  aftercare: "Aftercare", care: "Denture care", maintenance: "Maintenance", sensitivity: "Sensitivity", ohi: "OHI", prevention: "Prevention",
  recovery: "Recovery & discharge",
  referrer: "Referred by", toothhx: "Tooth history", siteassess: "Implant site", integration: "Integration", implantrisk: "Implant risk", graftconsent: "Graft origin",
  checklist: "Safety checks", preop: "Pre-op", magnification: "Magnification", removal: "Restoration removed", gpremoval: "Root filling removal", obstacles: "Obstacles",
  socket: "Socket", flap: "Flap", osteotomy: "Osteotomy", position: "Position", membrane: "Membrane", screwaccess: "Screw access", provisional: "Immediate provisional",
  injury: "Injury", commneeds: "Communication needs", oncology: "Cancer & radiotherapy", devhx: "Developmental history", diet: "Diet", mobility: "Mobility & access",
  lesion: "Lesion", wear: "Tooth wear", prostheses: "Existing prostheses", traumaexam: "Injured teeth", par: "Outcome", ceph: "Ceph",
  investigations: "Investigations", differential: "Differential", results: "Results", stability: "Stability", wearcause: "Likely causes",
  capacity: "Capacity", bestinterests: "Best interests", splint: "Splint", jawreg: "Jaw registration", tryin: "Try-in", defect: "Defect",
  boneremoval: "Bone removal", rootend: "Root-end resection", retrofill: "Root-end filling", specimen: "Specimen", retainers: "Retainers", debride: "Debridement", donor: "Donor site", wires: "Archwires",
  mdt: "Oncology/MDT", adjustments: "Reasonable adjustments", followup: "Follow-up", spc: "Supportive care", complications: "Complications",
  passport: "Implant record", definitive: "Definitive restoration", healing: "Healing", report: "Report to referrer", graftplan: "Grafting", next: "Next appointment", referral: "Referral", reeval: "Re-evaluation", review: "Review", safeguarding: "Safeguarding", other: "Other",
};
const HEAD_ORDER = Object.fromEntries(NOTE_HEADS.map(([k], i) => [k, i]));
const HEAD_LABEL = Object.fromEntries(NOTE_HEADS);
window.RECALL_FIELD = F("recall", "Recall interval (NICE CG19)", "3, 6, 9 or 12 months under 18; 3, 6, 9, 12, 15, 18, 21 or 24 months for adults; with the patient's agreement", "R", ["NICE"]);
function withHeads(t, list) {
  if (t.layout) return list; // the examination layout prints its own sections
  if (!((window.TEMPLATES || []).includes(t) || t.legacy)) return list; // practice and personal templates keep their own layout
  if (!t.freeform && t.recall !== false && !list.some((f) => f.id === "recall")) list = [...list, RECALL_FIELD]; // the General note has no set sections
  return list.map((f, pos) => {
    const k = HEAD_OVERRIDE[t.id + ":" + f.id] || (FIELD_HEAD[f.id] || [])[0];
    if (!k) return { f: { ...f }, g: 99, r: pos, pos };
    const rank = HEAD_OVERRIDE[t.id + ":" + f.id] ? -1 : FIELD_HEAD[f.id][1];
    return { f: { ...f, head: HEAD_LABEL[k], headKey: k, short: FIELD_SHORT[f.id] }, g: HEAD_ORDER[k], r: rank, pos };
  }).sort((a, b) => a.g - b.g || a.r - b.r || a.pos - b.pos).map((x) => x.f);
}

// Compose the full field list for a template.
window.templateFields = function (t) {
  if (t.core === false) return withHeads(t, t.fields);
  const endIds = t.end || CORE_END.map((f) => f.id);
  const own = new Set(t.fields.map((f) => f.id));
  const consent = t.consent === false ? [] : CORE_CONSENT;
  return withHeads(t, [
    ...CORE_START.filter((f) => !own.has(f.id) && !(t.skipStart || []).includes(f.id)),
    ...t.fields,
    ...consent.filter((f) => !own.has(f.id)),
    ...CORE_END.filter((f) => endIds.includes(f.id) && !own.has(f.id)),
  ]);
};

window.EXAMPLES = {
  exam_recall: {
    transcript: `Sarah Thompson, date of birth 14/03/1986, attending for her six-month check, no complaints. Medical history checked, no changes, still on no medication, no allergies. Non-smoker, drinks socially.

Extra-oral: no abnormalities, TMJ fine, lymph nodes not palpable. Intra-oral soft tissues healthy, oral cancer screen clear.

BPE 1 1 1, 1 2 1. Calculus lower anteriors.

Hard tissue: 36 MO amalgam sound, 46 occlusal composite sound. Early distal caries on 25 seen on bitewings.

Two bitewings taken, justified for caries detection, previously high caries risk. Grade A. Report: distal 25 enamel lesion, no other caries, bone levels normal.

Risk assessment: caries high, given her history, periodontal low, tooth surface loss low, oral cancer low.

Diagnosis: early enamel caries 25 distal, gingivitis lower anteriors.

Discussed options for 25: monitor with fluoride varnish and improved interdental cleaning, or a small filling. Sarah prefers to monitor and agreed to the plan. Scale and polish today. Fluoride varnish applied. OHI given, interdental brushes. Recall six months.`,
  },
  endo: {
    transcript: `UR6 root canal, second visit. Medical history checked, no changes. Discussed procedure again, patient happy to proceed, verbal consent.

2.2 ml articaine 4% with 1 in 100,000 adrenaline, buccal and palatal infiltration, batch A2391, expiry 05 2028.

Rubber dam placed, clamp on 16. Removed temporary and Ledermix. Four canals: MB1, MB2, DB and P. Working lengths confirmed with apex locator: MB1 20.5, MB2 20, DB 20 to the MB cusp, P 21.5 to the palatal cusp. Prepared with WaveOne Gold Primary in all canals, palatal to Medium. Irrigated with 3% sodium hypochlorite with ultrasonic activation, final rinse 17% EDTA. Dried with paper points, obturated warm vertical with gutta percha and AH Plus. Coronal seal Cavit then GIC.

Post-op periapical taken to check obturation, shows obturation to length in all canals, grade A.

Patient advised may be tender for a few days, ibuprofen as needed. Advised crown needed to protect the tooth. Next visit core and crown prep in two weeks. Nurse Jade present.`,
  },
  exo: {
    transcript: `LL8 extraction. Partially erupted, recurrent pericoronitis, three episodes this year. Medical history updated, no changes, no anticoagulants. OPG from last visit reviewed, roots close to the canal.

Discussed options: extraction, keep and manage episodes, or referral to oral surgery. Risks discussed: pain, swelling, bleeding, dry socket, infection, and temporary or permanent numbness of lip, chin or tongue. Patient chose extraction here, signed consent form.

LA: 2.2 ml lidocaine 2% with 1 in 80,000 adrenaline IANB, plus 1.1 ml articaine buccal infiltration. Batch L7731, expiry 11/2027.

Buccal flap raised, bone removed buccally with round bur under saline, tooth sectioned, delivered in two pieces, roots complete. Socket irrigated, two 4-0 Vicryl Rapide sutures. Haemostasis achieved. Nurse Jade present.

Verbal and written post-op instructions: bite on gauze, no rinsing for 24 hours, no smoking, soft diet, ibuprofen and paracetamol as needed. Sutures will dissolve. Review in one week if any problems.`,
  },
};

window.EXAMPLE_NOTE = {
  template: "exam_recall",
  fields: {
    attendance: "Routine 6-month recall. No complaints.",
    mh: "Checked: no changes. No medications. NKDA.",
    social: "Non-smoker. Alcohol: social.",
    eo: "NAD. TMJ: no abnormality. Lymph nodes not palpable.",
    io: "Soft tissues healthy. Oral cancer screen: clear.",
    bpe: "111/121. Calculus lower anteriors.",
    charting: "36 MO amalgam: sound.\n46 O composite: sound.",
    risk: "Caries: high (previous history). Perio: low. TSL: low. Oral cancer: low.",
    diagnosis: "25 D: early enamel caries (BW). Gingivitis lower anteriors.",
    treatment: "Scale and polish. Fluoride varnish applied.",
    plan: "25 D: monitor with fluoride varnish and improved interdental cleaning",
    options: "25 D: monitor with fluoride varnish and interdental cleaning, or small restoration.",
    consent: "Sarah prefers to monitor; agreed to plan.",
    xrays: "2 × BW. Justified for caries detection, previously high caries risk.\nReport: 25 D enamel lesion. No other caries. Bone levels normal.\nGrade: A.",
    prevention: "OHI: interdental brushes.",
    recall: "6 months (NICE CG19). Patient agreed.",
  },
  flags: [
    "Reason for the 6-month recall interval not stated.",
  ],
};

window.EXAMPLE_SUMMARY = {
  title: "",
  sections: [
    { heading: "", paragraphs: [
      "Thank you for coming in to see me for your check-up. I wanted to put everything we talked about in writing so you can take your time thinking it over.",
      "First of all, your gums and soft tissues (your tongue, lips, cheeks and the floor of your mouth) looked healthy, the oral cancer screening was clear, and your existing fillings are in good condition.",
    ] },
    { heading: "What I found", paragraphs: [
      "The bitewing X-rays showed early decay between two of your upper left premolars (the teeth just behind the canine). It is only in the enamel (the hard outer layer of the tooth), so it has not reached the dentine (the softer layer underneath). There was also some mild gingivitis (inflammation of the gums) and a little calculus (hardened plaque, also called tartar) behind your lower front teeth.",
    ] },
    { heading: "What we did today", paragraphs: [
      "We cleaned and polished your teeth and painted a fluoride varnish onto them, which helps to strengthen the outer layer of the teeth.",
    ] },
    { heading: "Your options", paragraphs: [
      "We discussed two ways to approach the early decay, and either is a perfectly reasonable choice.",
      "Option 1, keeping a close eye on it. We would strengthen the tooth with fluoride and more thorough cleaning between your teeth, and check it again at your next visit. This avoids any drilling and can stop decay at this stage from getting worse. The downside is that it relies on good daily cleaning, and there is a chance it could still slowly progress.",
      "Option 2, a small filling. This removes the decay straight away, but it does mean treating the tooth now, and any filling will need looking after and eventually replacing over the years.",
      "You chose to keep an eye on it, which I think is a very sensible choice at this stage.",
    ] },
    { heading: "Looking after your teeth", paragraphs: [
      "The most helpful thing you can do at home is to clean between your teeth every day with the small interdental brushes we showed you. This protects the early decay and will also help settle the gum inflammation.",
      "Your next check-up is in six months, when we will look at the early decay again.",
    ] },
    { heading: "", paragraphs: ["I hope you find the above information helpful, and do let me know if you have any further concerns or queries."] },
  ],
};

// CQC fundamental standards (Health and Social Care Act 2008 (Regulated Activities) Regulations 2014) and IR(ME)R,
// which CQC enforces in England. Every section helps evidence Regulation 17, which requires an accurate, complete
// and contemporaneous record; the others are added where the section evidences that standard too.
window.CQC_STD = {
  REG9: { short: "Reg 9", name: "Regulation 9: Person-centred care (care planned around the patient's needs and preferences)", url: "https://www.cqc.org.uk/node/1760" },
  REG11: { short: "Reg 11", name: "Regulation 11: Need for consent", url: "https://www.cqc.org.uk/node/1760" },
  REG12: { short: "Reg 12", name: "Regulation 12: Safe care and treatment (assessing risks, medicines, safe use of equipment)", url: "https://www.cqc.org.uk/node/1760" },
  REG13: { short: "Reg 13", name: "Regulation 13: Safeguarding service users from abuse and improper treatment", url: "https://www.cqc.org.uk/node/1760" },
  REG17: { short: "Reg 17", name: "Regulation 17: Good governance (an accurate, complete and contemporaneous record for each patient)", url: "https://cqc.org.uk/guidance-regulation/providers/regulations-service-providers-and-managers/health-social-care-act/regulation-17" },
  IRMER: { short: "IR(ME)R", name: "IR(ME)R 2017: justification and clinical evaluation of every exposure (enforced by CQC in England)", url: "https://www.cqc.org.uk/guidance-providers/ionising-radiation/enforcing-irmer" },
};
window.cqcFor = function (f) {
  if (!f || (f.src || []).includes("GENERAL")) return [];
  const L = `${f.id} ${f.label} ${f.hint || ""}`.toLowerCase(), out = ["REG17"];
  if (/consent|options|risks discussed|alternatives|time to reflect|fees & what|expectations, duration/.test(L)) out.push("REG11");
  if (/concern|complaint|attendance|goals|wishes|expectation|accompanied|behaviour|smoking cessation|oral hygiene instruction|\bohi\b|preventive|prevention|denture care|aftercare|maintenance advice|treatment plan|review plan|re-evaluation|next appointment/.test(L)) out.push("REG9");
  if (f.id === "age" || /medical history|\basa\b|escort|observation|monitoring|sedation drug|anaesthetic|prescription|batch|lot number|materials|product|safety|haemostasis|recovery|discharge|safety-net|different from usual|rubber dam|isolation|irrigation|referral|post-op|risk assessment|caries risk|risk factors|social history|specific risks|team present|statement of conformity|torque|implant system/.test(L)) out.push("REG12");
  if (/radiograph|x-ray|imaging|cbct/.test(L)) out.push("IRMER");
  if (/safeguard|parental responsibility/.test(L)) out.push("REG13");
  if (/safeguard/.test(L)) return ["REG17", "REG13"];
  if (/social history/.test(L)) return ["REG17", "REG12"];
  return [...new Set(out)];
};

// ================= Specialist registration =================
// The GDC specialist lists. A clinician registering as a specialist ticks the lists they are on (checked against
// the GDC specialist register before the account goes live). This decides:
//  - which specialist templates they get (each specialist template's forSpec names the lists it's for);
//  - which areas of practice are ticked to start with (groups below; they can change these in Your profile);
//  - the title on letters and consent forms ("Specialist in Endodontics"), as the GDC allows only for those on the list.
window.SPECIALTIES = {
  endodontics: { name: "Endodontics", groups: ["Endodontics"] },
  oral_surgery: { name: "Oral Surgery", groups: ["Oral surgery & implants"] },
  periodontics: { name: "Periodontics", groups: ["Periodontics"] },
  prosthodontics: { name: "Prosthodontics", groups: ["Restorative"] },
  restorative: { name: "Restorative Dentistry", groups: ["Restorative", "Endodontics", "Periodontics"] },
  orthodontics: { name: "Orthodontics", groups: ["Orthodontics"] },
  paediatric: { name: "Paediatric Dentistry", groups: ["Paediatrics"] },
  special_care: { name: "Special Care Dentistry", groups: ["Restorative", "Sedation"] },
  oral_medicine: { name: "Oral Medicine", groups: [] },
  dmfr: { name: "Dental and Maxillofacial Radiology", groups: [] },
  omfp: { name: "Oral and Maxillofacial Pathology", groups: [] },
  oral_microbiology: { name: "Oral Microbiology", groups: [] },
  dph: { name: "Dental Public Health", groups: [] },
};
// who: { role, specialties } (the profile by default, or the details typed in during sign-up).
window.mySpecialties = function (who) {
  const p = who || (typeof profile !== "undefined" ? profile : {});
  return p && p.role === "specialist" && Array.isArray(p.specialties) ? p.specialties.filter((s) => SPECIALTIES[s]) : [];
};
window.tplAvailable = function (t, who) {
  if (!t || !t.forSpec) return true;
  const mine = mySpecialties(who);
  return t.forSpec.some((s) => mine.includes(s));
};
window.specialistTitle = function (who) {
  const names = mySpecialties(who).map((s) => SPECIALTIES[s].name);
  if (!names.length) return "Specialist";
  return "Specialist in " + (names.length === 1 ? names[0] : names.slice(0, -1).join(", ") + " and " + names[names.length - 1]);
};
// Areas of practice ticked to start with for a specialist: their specialist templates and the general groups
// that match their lists. Everything else (including General & preventive) starts unticked; the General note
// and their own templates are always available.
window.specialistHidden = function (who) {
  const keep = new Set(), mine = mySpecialties(who);
  mine.forEach((s) => SPECIALTIES[s].groups.forEach((g) => keep.add(g)));
  return TEMPLATES.filter((t) => t.id !== "general" && tplAvailable(t, who) && !t.forSpec && !keep.has(t.group)).map((t) => t.id);
};
// Tick boxes for the specialist lists (sign-up and Your profile).
window.specBoxes = function (selected) {
  const on = new Set(selected || []);
  return Object.entries(SPECIALTIES).map(([k, s]) => `<label><input type="checkbox" data-spec="${k}"${on.has(k) ? " checked" : ""}>${esc(s.name)}</label>`).join("");
};
window.readSpecBoxes = function (box) { return box ? [...box.querySelectorAll("input[data-spec]:checked")].map((x) => x.dataset.spec) : []; };
