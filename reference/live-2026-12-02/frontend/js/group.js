// ================= Group gold-standard templates (corporate management, test account) =================
// Shown in the Templates window when the corporate view is on. One shared template per appointment type means
// every clinician's note has the same headings, so the group note analysis compares like with like and
// "Rate my consultation" scores every consultation against the same clinical coverage. The templates use the
// same format as My templates (consultation, or treatment with standard lines), so a clinician account can
// use them as they are. Corporate accounts still never see clinicians' notes.
(function () {
  if (!window.DENTOMIC_CORPORATE) return; // corporate management switched off (js/features.js)
  const $g = (id) => document.getElementById(id);
  const escG = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const L = (text, always = true) => ({ text, always });
  // Each heading: how it's filled, its standard lines (treatment templates), and the standard behind it, as in the
  // Dentomic templates: tier (R required, C if done, G good practice), source and CQC fundamental standard(s).
  const sec = (heading, instruction, lines, tier, src, cqc) => ({ heading, instruction: instruction || "", lines: lines || [], tier, src, cqc });

  const GROUP = [
    {
      id: "g_rs_exam1", name: "Riverside exam template 1", kind: "Examination", treatment: false,
      blurb: "New patient and recall examinations, covering everything CQC dental mythbuster 8 expects in a dental care record: updated medical history, risk assessment, examination, radiographs with justification, report and grade, diagnosis, options and consent, preventive advice and a costed plan.",
      instructions: "Group gold-standard examination note. Record only what was said. One fact per line, in short professional sentences, no waffle or lay terms. Leave out any heading that wasn't covered. Never repeat a fact under two headings, except that the diagnosis and treatment plan may restate findings in summary.",
      sections: [
        sec("Clinician and team", "Clinician and team members present, by role and name as said, e.g. \"Dental nurse: [name]\".", [], "G", ["GROUP"], ["REG17"]),
        sec("Reason for attendance", "Why the patient attended in a few words, e.g. \"New patient examination\" or \"Routine examination\". Complaints go under Complaints, not here.", [], "R", ["CQC"], ["REG17", "REG9"]),
        sec("Complaints and pain history", "Each complaint on its own line in clinical terms. For pain: tooth or site, onset, duration, character, triggers, relieving factors and any analgesia taken, as said. \"No complaints.\" if the patient said they have none.", [], "R", ["CQC"], ["REG17", "REG9"]),
        sec("Medical history", "\"Medical history checked and updated.\" then any conditions, medications, allergies (\"no known allergies\" in full, never NKA), pregnancy, or changes, as said.", [], "R", ["CQC"], ["REG17", "REG12"]),
        sec("Social history", "Smoking (amount), vaping, alcohol (units per week) and diet or sugar intake, as said.", [], "G", ["CQC"], ["REG17", "REG12"]),
        sec("Dental history", "Previous care, attendance pattern, oral hygiene routine and any bad experiences, as said.", [], "R", ["CQC"], ["REG17"]),
        sec("Dental anxiety", "Always filled: \"Dental anxiety: low.\" unless the transcript describes anxiety or bad experiences, then the level it suggests and anything that helps the patient, as said.", [], "R", ["GROUP"], ["REG17", "REG9"]),
        sec("Digital records", "\"Digital scan done as part of examination.\" (or \"as part of new patient records.\") only if a scan was taken, and \"Clinical photographs collected and added to patient file.\" only if clinical photographs were taken. Scanner images are not clinical photographs.", [], "C", ["CQC"], ["REG17"]),
        sec("Extra-oral examination", "TMJ, muscles of mastication, lymph nodes, skin and lips, as examined. \"Nothing abnormal noted.\" if examined with no abnormality reported.", [], "R", ["CQC"], ["REG17"]),
        sec("Soft tissues and oral cancer screen", window.DN_SOFT_TISSUE_RULE + " Soft tissues only: teeth go under Hard tissues.", [], "R", ["CQC"], ["REG17", "REG12"]),
        sec("Periodontal screening (BPE)", "Six sextant scores as upper right, upper anterior, upper left / lower right, lower anterior, lower left with no spaces, e.g. \"222/232\". Keep * for furcation and X for an excluded sextant. Bleeding, calculus or pocket depth charting as a new sentence.", [], "R", ["CQC"], ["REG17"]),
        sec("Hard tissues and caries screening", "One tooth per line: caries, existing and defective restorations, crowns, root canal fillings, fractures, wear, mobility and prostheses, as said. Write \"root canal filling\", never \"root restoration\". Add the caries screening method if said (visual, tactile, radiographic, transillumination).", [], "R", ["CQC"], ["REG17"]),
        sec("Occlusion", "Occlusion, guidance, interferences and signs of parafunction, only if examined.", [], "G", ["CQC"], ["REG17"]),
        sec("Radiographs", "Everything about radiographs, wherever it came up: views and number taken, justification, then \"Report:\" with findings by tooth, then \"Grade:\" with the quality grade. If none taken, the reason if said (e.g. \"Not indicated; previous bitewings 2025.\").", [], "C", ["CQC"], ["REG17", "IRMER"]),
        sec("Risk assessment", "Caries, periodontal disease, tooth surface loss and oral cancer, each low, medium or high as the clinician stated. Tooth surface loss reads \"low\" unless the transcript suggests medium or high (optionally attrition, erosion, abfraction).", [], "R", ["CQC"], ["REG17", "REG12"]),
        sec("Diagnosis", "Each diagnosis the clinician stated, one per line, starting with the tooth or area. Never add one that wasn't said.", [], "R", ["CQC"], ["REG17"]),
        sec("Options, risks and benefits", "For each proposed treatment: the options discussed including no treatment, with the benefits and risks of each and costs if given, as said.", [], "R", ["GDC3", "CQC"], ["REG17", "REG11"]),
        sec("Consent", "\"Verbal consent obtained.\" and \"Written treatment plan given for proposed treatment.\" only when said, and written consent where it was taken (e.g. sedation).", [], "R", ["GDC3", "CQC"], ["REG17", "REG11"]),
        sec("Preventive advice", "Oral hygiene instruction, diet, fluoride, smoking and alcohol advice given in line with Delivering Better Oral Health, as said.", [], "R", ["CQC"], ["REG17", "REG9"]),
        sec("Treatment provided today", "Procedures carried out today only, e.g. \"Scale and polish.\" Radiographs, photographs and scans are not treatment.", [], "C", ["GDC"], ["REG17"]),
        sec("Local anaesthetic", "Drug, route (infiltration or block, and site) and volume, as said. Batch and expiry only if said; never flag them.", [], "C", ["CQC"], ["REG17", "REG12"]),
        sec("Materials and products", "Products supplied or administered, with manufacturer and batch number if said. Fluoride varnish and local anaesthetic batch details are never flagged.", [], "C", ["CQC"], ["REG17", "REG12"]),
        sec("Prescriptions", "Drug, dose, frequency, duration and the justification for it, as said.", [], "C", ["CQC"], ["REG17", "REG12"]),
        sec("Post-operative instructions", "Instructions and safety-netting given after any treatment today, as said.", [], "C", ["CQC"], ["REG17", "REG12"]),
        sec("Treatment plan", "One item per line, in the order planned, under \"Preventive care:\", \"Restorative care:\", \"Surgical care:\" and \"Referral needs:\" as applicable. Each item starts with the tooth where there is one, says what it is for, and carries its cost if given, with NHS and private treatment kept separate. Generic names, never brands.", [], "R", ["CQC"], ["REG17", "REG9"]),
        sec("Recall", "Recall interval as the clinician stated it, written \"Recall examination in N months (in accordance with NICE guidelines).\" If none was stated, leave empty and flag it.", [], "R", ["NICE"], ["REG17"]),
      ],
    },
    {
      id: "g_rs_cosmetic", name: "Riverside Cosmetic consultation", kind: "Consultation", treatment: false,
      blurb: "Cosmetic and smile consultations. Records the patient's goals in their own words, a structured smile assessment, every option discussed with its risks and costs, and time to consider before consent.",
      instructions: "Group gold-standard cosmetic consultation note. Record only what was said. One fact per line, professional terms, no waffle. Leave out any heading that wasn't covered. Generic names for treatments (clear aligners, not brand names).",
      sections: [
        sec("Clinician and team", "Clinician and team members present, by role and name as said.", [], "G", ["GROUP"], ["REG17"]),
        sec("Reason for attendance", "\"Cosmetic consultation\" and the treatment the patient enquired about, as said.", [], "R", ["CQC"], ["REG17", "REG9"]),
        sec("Patient's concerns and goals", "What the patient wants to change and why, in their own words where useful: colour, shape, spacing, alignment, symmetry. Any deadline or event, and what they like about their smile now.", [], "R", ["CQC"], ["REG17", "REG9"]),
        sec("Medical history", "\"Medical history checked and updated.\" then any conditions, medications, allergies (\"no known allergies\" in full) or changes, as said.", [], "R", ["CQC"], ["REG17", "REG12"]),
        sec("Dental and social history", "Previous cosmetic or orthodontic treatment, retainer wear, clenching or grinding (write bruxism), smoking, and staining habits such as tea, coffee or red wine, as said.", [], "R", ["CQC"], ["REG17", "REG12"]),
        sec("Dental anxiety", "Always filled: \"Dental anxiety: low.\" unless the transcript describes anxiety or bad experiences, then the level it suggests and anything that helps the patient, as said.", [], "R", ["GROUP"], ["REG17", "REG9"]),
        sec("Digital records", "\"Digital scan done as part of cosmetic records.\" only if a scan was taken; \"Clinical photographs collected and added to patient file.\" only if clinical photographs were taken; smile design or mock-up only if done.", [], "C", ["CQC"], ["REG17"]),
        sec("Smile assessment", "Facial and smile findings as said: lip line at rest and smiling, tooth display, smile line, midlines, buccal corridors, gingival display and symmetry.", [], "R", ["GROUP"], ["REG17"]),
        sec("Soft tissues and periodontal health", window.DN_SOFT_TISSUE_RULE + " Record stated gingival health and biotype and BPE; teeth go under Teeth.", [], "R", ["CQC"], ["REG17", "REG12"]),
        sec("Teeth", "Shade (with the shade guide if said), shape, proportions, alignment, spacing, wear and existing restorations, one tooth or area per line.", [], "R", ["CQC"], ["REG17"]),
        sec("Occlusion and parafunction", "Occlusion, guidance and signs of bruxism or wear, as examined.", [], "R", ["CQC"], ["REG17"]),
        sec("Radiographs", "Views, justification, \"Report:\" with findings and \"Grade:\", only if radiographs were taken or reviewed.", [], "C", ["CQC"], ["REG17", "IRMER"]),
        sec("Risk assessment", "Caries, periodontal disease, tooth surface loss and oral cancer risk as the clinician stated, and any risk to the cosmetic result (e.g. bruxism).", [], "R", ["CQC"], ["REG17", "REG12"]),
        sec("Diagnosis", "Each finding or diagnosis the clinician stated, one per line. Never add one that wasn't said.", [], "R", ["CQC"], ["REG17"]),
        sec("Options discussed", "One option per line, including no treatment, each with the benefits, risks, longevity, maintenance, number of visits and cost as discussed (e.g. whitening, clear aligners, composite bonding, veneers, crowns). Record any risk specific to this patient, such as bruxism and the need for a night guard.", [], "R", ["GDC3", "CQC"], ["REG17", "REG11"]),
        sec("Expectations and questions", "The patient's questions with the answers given, and what was said about realistic outcomes, limitations and the possible need for further treatment.", [], "R", ["GDC3"], ["REG17", "REG11", "REG9"]),
        sec("Patient's preference", "The option the patient prefers or chose, or that they wish to think about it, as said.", [], "R", ["GDC3"], ["REG17", "REG9"]),
        sec("Consent", "\"Written treatment plan and estimate to be sent.\" and \"Patient given time to consider before treatment.\" only when said. No treatment today unless the transcript says otherwise.", [], "R", ["GDC3", "CQC"], ["REG17", "REG11"]),
        sec("Preventive advice", "Oral hygiene, diet, whitening sensitivity or maintenance advice given, as said.", [], "C", ["CQC"], ["REG17", "REG9"]),
        sec("Next steps", "What happens next, e.g. records appointment, whitening trays, review, or referral, as said.", [], "R", ["CQC"], ["REG17", "REG9"]),
      ],
    },
    {
      id: "g_rs_crownprep", name: "Riverside crown preparation appointment", kind: "Treatment", treatment: true,
      blurb: "Treatment template: the standard procedure goes in every note, and clinicians dictate only what's unique, e.g. \"UR6 emax crown prep, root treated, articaine 2.2ml buccal, Densign lab, shade A2\".",
      instructions: "Group gold-standard crown preparation note, filled from a brief dictation of what is unique to the patient. Standard lines go in every note. Short one-line entries, one per line, no added commentary.",
      sections: [
        sec("Appointment", "", [L("Crown preparation.")], "G", ["GROUP"], ["REG17"]),
        sec("Clinician and team", "Clinician and dental nurse, by role and name, if said.", [], "G", ["GROUP"], ["REG17"]),
        sec("Medical history", "If a change to the medical history is dictated, write it instead of the standard line.", [L("Medical history checked and updated; no changes reported.")], "R", ["CQC"], ["REG17", "REG12"]),
        sec("Complaints", "If the patient reported a complaint, write it instead of the standard line.", [L("No complaints.")], "R", ["CQC"], ["REG17", "REG9"]),
        sec("Dental anxiety", "Only if the clinician mentions anxiety: the level and anything that helped, as said.", [], "C", ["GROUP"], ["REG17", "REG9"]),
        sec("Tooth", "The tooth, crown material and vitality as dictated on one line, e.g. \"UR6 - lithium disilicate (e.max) crown, root treated\". Vitality is vital, or root treated if the clinician says root treated, RCT, root filled or non-vital. If the tooth or vitality isn't said, leave it off and flag it.", [], "R", ["GDC"], ["REG17"]),
        sec("Reason for crown", "Only if the clinician gives a reason (e.g. heavily restored, cusp fracture, following RCT). Leave empty if not said; never infer one.", [], "C", ["GDC"], ["REG17"]),
        sec("Radiographs", "If the clinician dictates a radiograph finding, write theirs instead of the standard line.", [L("Periapical radiograph reviewed; no apical pathology noted.")], "C", ["CQC"], ["REG17", "IRMER"]),
        sec("Benefits", "", [L("Cuspal coverage, reduced likelihood of fracture, improved longevity compared with a direct restoration, improved aesthetics.")], "R", ["GDC3"], ["REG17", "REG11"]),
        sec("Risks", "If the tooth is root treated, replace \"Loss of vitality\" with \"Failure of root canal treatment\". If vitality wasn't dictated, leave both out.", [L("Loss of vitality, post-operative sensitivity, changes to bite and occlusal adjustment, debond or fracture of the crown, restorative cycle of the tooth and potential for extraction in future.")], "R", ["GDC3"], ["REG17", "REG11"]),
        sec("Consent", "", [L("Options, including no treatment, discussed at treatment planning."), L("Written consent from signed treatment plan."), L("Verbal consent to proceed today.")], "R", ["GDC3", "CQC"], ["REG17", "REG11"]),
        sec("Local anaesthetic", "Agent, adrenaline concentration, volume and site exactly as dictated, e.g. \"Articaine 1:100,000, 2.2ml, buccal infiltration\" (\"buccal\" or \"palatal\" alone means infiltration; IANB or IDB is an inferior alveolar nerve block). \"No local anaesthetic.\" only if said. Never add a batch or expiry. If nothing about it is dictated, leave empty and flag it.", [], "R", ["CQC"], ["REG17", "REG12"]),
        sec("Procedure", "", [L("Pre-operative putty index taken."), L("Rubber dam used.", false), L("Tooth prepared for crown."), L("Retraction cord placed.", false), L("Intra-oral scan completed.")], "R", ["CQC"], ["REG17", "REG12"]),
        sec("Lab and shade", "The dental lab and the shade as dictated, e.g. \"Lab: Densign. Shade: A2 (Vita classical).\" Add \"Shade photograph sent to lab.\" only if said. If the lab or shade isn't said, leave it off and flag it.", [], "R", ["GDC"], ["REG17"]),
        sec("Temporisation", "If a different temporary material or cement is dictated, write that instead.", [L("Temporary crown made from the putty index (bis-acryl) and cemented with temporary cement."), L("Occlusion checked."), L("Cleaning instructions given.")], "R", ["CQC"], ["REG17", "REG12"]),
        sec("Post-operative instructions", "", [L("Advised care when eating on the temporary crown until the definitive crown is fitted."), L("Warned of risk of post-operative sensitivity; to reattend if significant discomfort or the temporary crown debonds.")], "R", ["CQC"], ["REG17", "REG12"]),
        sec("Next visit", "If the clinician dictates a different interval, use theirs instead of the standard line.", [L("Crown fit appointment in approximately 2 weeks.")], "R", ["CQC"], ["REG17", "REG9"]),
      ],
    },
  ].map((t) => ({ ...t, sections: t.sections.map((x, i) => ({ id: "h_" + t.id.slice(5) + i, ...x })) }));
  window.GROUP_TEMPLATES = GROUP;

  // ---------- Dental groups a clinician can belong to ----------
  // Chosen at registration (or later in Your profile) with the joining code the group gives its clinicians, so
  // nobody can join a group's figures uninvited. Live version: the group's admin invites by email instead, and the
  // code is checked on the server. Test data: one group.
  const GROUPS = [{ id: "riverside", name: "Riverside Dental Group", code: "RIVERSIDE", templates: GROUP }];
  window.DENTAL_GROUPS = GROUPS;
  window.groupOf = (id) => GROUPS.find((g) => g.id === id) || null;
  window.groupCodeOk = (id, code) => { const g = groupOf(id); return !!g && String(code || "").replace(/\s+/g, "").toUpperCase() === g.code; };
  window.fillGroupSelect = (selId, val) => {
    const el = $g(selId); if (!el) return;
    el.innerHTML = `<option value="">Not part of a dental group</option>` + GROUPS.map((g) => `<option value="${g.id}">${escG(g.name)}</option>`).join("");
    el.value = val || "";
  };
  if ($g("prGroup")) {
    $g("prGroup").addEventListener("change", () => {
      const want = $g("prGroup").value, cur = typeof profile !== "undefined" ? profile.group : "";
      $g("prGroupCodeWrap").hidden = !want || want === cur; setStatus("prGroupStatus", "");
    });
    fillGroupSelect("prGroup", typeof profile !== "undefined" ? profile.group : "");
  }

  // ---------- Render ----------
  let open = null;
  const SRC_NAME = (k) => k === "GROUP" ? ["Group standard", "Set by the group for consistent records across its practices"] : [SRC_SHORT[k] || k, (SOURCES[k] || {}).name || k];
  function detail(t) {
    const lines = (x) => x.lines.length ? `<ul class="gt-lines">${x.lines.map((l) => `<li><span class="gt-when ${l.always ? "a" : "s"}">${l.always ? "Every note" : "Only if said"}</span>${escG(l.text)}</li>`).join("")}</ul>` : "";
    return `<div class="legend"><span><span class="tier R">Required</span> every time</span><span><span class="tier C">If done</span> record when it happened</span><span><span class="tier G">Good practice</span> recommended</span></div>
    <div class="scroll"><table class="ctable gt-table"><thead><tr><th>Section</th><th>What to record</th><th>Tier</th><th>Source</th><th>CQC standard</th></tr></thead><tbody>${t.sections.map((x) => `<tr>
      <td class="gt-h">${escG(x.heading)}</td>
      <td class="what">${x.instruction ? escG(x.instruction) : ""}${lines(x)}</td>
      <td><span class="tier ${x.tier}">${escG(TIERS[x.tier].label)}</span></td>
      <td>${x.src.map((k) => { const [s, n] = SRC_NAME(k); return `<span class="src" title="${escG(n)}">${escG(s)}</span>`; }).join("")}</td>
      <td>${x.cqc.map((k) => `<span class="src cqc" title="${escG(CQC_STD[k].name)}">${escG(CQC_STD[k].short)}</span>`).join("")}</td>
    </tr>`).join("")}</tbody></table></div>
    <div class="hint">Sources: GDC Standards for the Dental Team (standard 4.1 records; principle 3 consent), CQC dental mythbuster 8 (dental care records), NICE CG19 (recall), and the CQC fundamental standards (Regulations 9, 11, 12 and 17) and IR(ME)R 2017. Hover a tag for its full name.</div>`;
  }
  function render() {
    $g("gtList").innerHTML = GROUP.map((t) => `<div class="gt-card" data-id="${t.id}">
      <div class="gt-top">
        <div><div class="gt-name">${escG(t.name)} <span class="mytag">${escG(t.kind)}</span></div>
          <div class="hint">${escG(t.blurb)}</div>
          <div class="gt-meta">${t.sections.length} headings · ${t.sections.filter((x) => x.tier === "R").length} required · Gold standard · Shared with all 30 clinicians across 5 practices (test data)</div></div>
        <div class="tools"><button type="button" class="btn small" data-gt="view" aria-expanded="${open === t.id}">${open === t.id ? "Hide template" : "View template"}</button></div>
      </div>
      ${open === t.id ? detail(t) : ""}
    </div>`).join("");
  }
  $g("gtList").addEventListener("click", (e) => {
    const b = e.target.closest("[data-gt]"); if (!b) return;
    const t = GROUP.find((x) => x.id === b.closest(".gt-card").dataset.id); if (!t) return;
    if (b.dataset.gt === "view") { open = open === t.id ? null : t.id; render(); return; }
  });
  window.renderGroupTemplates = render;
  window.groupTemplateDetail = detail;
  if (typeof renderMine === "function") { renderMine(); renderTplSelect(); }
  render();
})();
