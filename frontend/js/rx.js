"use strict";
// ================= Medicines: the dental medicines finder =================
// A finder, not a dosing tool. The clinician picks a condition, a medicine, or both, and sees the medicines
// dentomic lists for it with their UK products: names, strengths and forms from the NHS dictionary of medicines
// and devices (dm+d), ready to copy or drop into the note. Nothing is diagnosed and no dose is calculated.
//
// 25 Nov 2026, rebuilt on dm+d. The old version linked out to the BNF and BNFC pages on the NICE website.
// Pharmaceutical Press requires a commercial licence from RPS even to insert hyperlinks to that content, and
// bars BNF content from AI tools and LLMs outright; the electronic medicines compendium bars commercial use,
// commercial linking and inclusion in prescribing systems. dm+d is Crown copyright under the Open Government
// Licence v3.0 and free to build on with attribution (js/dmd.js).
//
// Doses live in one place only: the practice's own prescribing notes in js/rx-notes.js, written by a
// GDC-registered clinician in their own words, each entry carrying its author and the date it was reviewed.
// Until those are written the tab says so. Nothing here takes a patient's age, weight or condition and returns
// a dose: software that works out a dose for an individual patient is likely to be a medical device, and
// dentomic deliberately is not one.
(function () {
  const $p = (id) => document.getElementById(id);
  const h = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const REVIEWED = "November 2026";
  // Condition keys are kept for the quick chips and the search; they no longer point at anyone's guidance site.
  const SDCEP = (path) => String(path);
  const SDCEP_IE = "antibiotic-prophylaxis";
  const DMD = () => (window.DMD && window.DMD.products) || {};
  const NOTES = () => (window.RX_NOTES && window.RX_NOTES.entries) || {};
  const SIGNOFF = () => (window.RX_NOTES && window.RX_NOTES.signoff) || { author: "", reviewed: "" };

  // ---------- Medicines (name, class and search words only; products come from dm+d, doses from rx-notes) ----------
  // The third argument is the old formulary slug, kept so the table below didn't have to be retyped. It is ignored.
  const D = (name, cls, _slug, aka, extra) => Object.assign({ name, cls, aka: aka || "" }, extra || {});
  const DRUGS = {
    phenoxy: D("Phenoxymethylpenicillin", "Antibiotic · penicillin", "phenoxymethylpenicillin", "penicillin v pen v penicillin", { pen: true }),
    amox: D("Amoxicillin", "Antibiotic · penicillin", "amoxicillin", "amoxil amoxycillin penicillin", { pen: true }),
    metro: D("Metronidazole", "Antibiotic", "metronidazole", "flagyl"),
    clari: D("Clarithromycin", "Antibiotic · macrolide", "clarithromycin", "klaricid macrolide erythromycin"),
    clinda: D("Clindamycin", "Antibiotic", "clindamycin", "dalacin"),
    azith: D("Azithromycin", "Antibiotic · macrolide", "azithromycin", "zithromax macrolide"),
    ibu: D("Ibuprofen", "Analgesic · NSAID", "ibuprofen", "nurofen brufen nsaid painkiller"),
    para: D("Paracetamol", "Analgesic", "paracetamol", "calpol acetaminophen painkiller"),
    diclo: D("Diclofenac sodium", "Analgesic · NSAID", "diclofenac-sodium", "voltarol nsaid diclofenac"),
    aspirin: D("Aspirin", "Analgesic · NSAID", "aspirin", "aspirin dispersible"),
    micoGel: D("Miconazole oromucosal gel", "Antifungal", "miconazole", "daktarin oral gel miconazole"),
    micoCream: D("Miconazole cream", "Antifungal", "miconazole", "daktarin cream miconazole"),
    micoHc: D("Miconazole and hydrocortisone cream", "Antifungal + corticosteroid", "hydrocortisone-with-miconazole", "daktacort miconazole hydrocortisone"),
    nyst: D("Nystatin", "Antifungal", "nystatin", "nystan"),
    fluc: D("Fluconazole", "Antifungal (systemic)", "fluconazole", "diflucan"),
    fusid: D("Sodium fusidate ointment", "Antibacterial (topical)", "fusidic-acid", "fusidic acid fucidin fusidin"),
    acic: D("Aciclovir", "Antiviral", "aciclovir", "acyclovir zovirax"),
    acicCream: D("Aciclovir cream", "Antiviral (topical)", "aciclovir", "acyclovir zovirax cold sore cream"),
    chx: D("Chlorhexidine mouthwash", "Antimicrobial mouthwash", "chlorhexidine", "corsodyl chlorhexidine gluconate"),
    h2o2: D("Hydrogen peroxide mouthwash", "Antimicrobial mouthwash", "hydrogen-peroxide", "peroxyl hydrogen peroxide"),
    benzMw: D("Benzydamine mouthwash", "Local analgesic", "benzydamine-hydrochloride", "difflam rinse"),
    benzSpray: D("Benzydamine oromucosal spray", "Local analgesic", "benzydamine-hydrochloride", "difflam spray"),
    lidoOint: D("Lidocaine ointment", "Local anaesthetic", "lidocaine-hydrochloride", "lignocaine xylocaine"),
    lidoSpray: D("Lidocaine spray", "Local anaesthetic", "lidocaine-hydrochloride", "lignocaine xylocaine"),
    hcTab: D("Hydrocortisone oromucosal tablets", "Topical corticosteroid", "hydrocortisone", "corlan hydrocortisone buccal mucoadhesive"),
    beta: D("Betamethasone soluble tablets", "Topical corticosteroid", "betamethasone", "betnesol betamethasone mouthwash"),
    clenil: D("Beclometasone inhaler (Clenil Modulite)", "Topical corticosteroid", "beclometasone-dipropionate", "clenil beclometasone beclomethasone inhaler"),
    doxy: D("Doxycycline (as a mouthwash)", "Antibiotic · tetracycline", "doxycycline", "doxycycline vibramycin tetracycline"),
    f2800: D("Sodium fluoride toothpaste 2800 ppm", "Fluoride", "sodium-fluoride", "duraphat 2800 fluoride toothpaste high fluoride"),
    f5000: D("Sodium fluoride toothpaste 5000 ppm", "Fluoride", "sodium-fluoride", "duraphat 5000 fluoride toothpaste high fluoride"),
    fMw: D("Sodium fluoride mouthwash 0.05%", "Fluoride", "sodium-fluoride", "fluoride rinse endekay fluoride mouthwash"),
    diaz: D("Diazepam", "Anxiolytic · benzodiazepine", "diazepam", "valium benzodiazepine premedication"),
  };

  // ---------- Conditions: which medicines the dental guidance lists (no doses or guidance text) ----------
  const FLUOR = ["f2800", "f5000", "fMw"], PAIN = ["ibu", "para"];
  const C = [
    { id: "abscess", cat: "Bacterial infections", name: "Dental abscess with spreading infection or systemic involvement", short: "dental abscess",
      aka: "abscess dentoalveolar dento-alveolar periapical apical periodontal abscess cellulitis facial swelling lymphadenopathy fever infection swelling",
      src: SDCEP("bacterial-infections/dental-abscess"), meds: ["phenoxy", "amox", "metro", "clari", "clinda"] },
    { id: "abscessLocal", cat: "Bacterial infections", name: "Dental abscess, localised (no spreading infection)", short: "localised dental abscess",
      aka: "abscess localised local periapical apical drainage no antibiotics",
      src: SDCEP("bacterial-infections/dental-abscess"), meds: PAIN },
    { id: "pericoronitis", cat: "Bacterial infections", name: "Pericoronitis", short: "pericoronitis",
      aka: "pericoronitis operculum wisdom tooth third molar partially erupted trismus",
      src: SDCEP("bacterial-infections/acute-periodontal-conditions"), meds: ["metro", "amox", "chx", "h2o2"] },
    { id: "nug", cat: "Bacterial infections", name: "Necrotising gingivitis or necrotising periodontitis", short: "necrotising gingivitis",
      aka: "nug anug necrotising ulcerative gingivitis trench mouth necrotizing periodontitis vincent",
      src: SDCEP("bacterial-infections/acute-periodontal-conditions"), meds: ["metro", "amox", "chx", "h2o2"] },
    { id: "sinusitis", cat: "Bacterial infections", name: "Acute sinusitis", short: "acute sinusitis",
      aka: "sinus sinusitis maxillary antrum", src: SDCEP("bacterial-infections/sinusitis"), meds: PAIN },
    { id: "pain", cat: "Pain", name: "Dental pain (odontogenic, post-operative or inflammatory)", short: "dental pain",
      aka: "pain toothache odontogenic post-operative postoperative post op inflammatory analgesia painkiller",
      src: SDCEP("odontogenic-pain"), meds: ["ibu", "para", "diclo", "aspirin"] },
    { id: "pulpitis", cat: "Pain", name: "Pulpitis", short: "pulpitis",
      aka: "pulpitis irreversible reversible toothache pulpal pain", src: SDCEP("odontogenic-pain"), meds: PAIN },
    { id: "dryso", cat: "Pain", name: "Post-extraction pain and dry socket", short: "post-extraction pain",
      aka: "dry socket alveolar osteitis post extraction extraction pain socket", src: SDCEP("odontogenic-pain"), meds: PAIN },
    { id: "candida", cat: "Fungal infections", name: "Oral candidosis (pseudomembranous or erythematous)", short: "oral candidosis",
      aka: "candida candidosis candidiasis thrush oral thrush fungal pseudomembranous erythematous",
      src: SDCEP("fungal-infections/candidosis"), meds: ["micoGel", "nyst", "fluc", "chx"] },
    { id: "denture", cat: "Fungal infections", name: "Denture stomatitis", short: "denture stomatitis",
      aka: "denture stomatitis denture sore mouth chronic atrophic candidosis candida palate",
      src: SDCEP("fungal-infections/denture-stomatitis"), meds: ["micoGel", "nyst", "fluc", "chx"] },
    { id: "angular", cat: "Fungal infections", name: "Angular cheilitis", short: "angular cheilitis",
      aka: "angular cheilitis angular stomatitis cheilitis corners of mouth",
      src: SDCEP("fungal-infections/angular-cheilitis"), meds: ["micoCream", "fusid", "micoHc"] },
    { id: "hsv", cat: "Viral infections", name: "Primary herpetic gingivostomatitis", short: "primary herpetic gingivostomatitis",
      aka: "herpes simplex hsv herpetic gingivostomatitis primary herpes viral",
      src: SDCEP("viral-infections/herpes-simplex"), meds: ["chx", "h2o2", "para", "ibu", "acic"] },
    { id: "coldsore", cat: "Viral infections", name: "Herpes labialis (cold sores)", short: "herpes labialis",
      aka: "cold sore cold sores herpes labialis lip", src: SDCEP("viral-infections/herpes-labialis-cold-sores"), meds: ["acicCream"] },
    { id: "zoster", cat: "Viral infections", name: "Herpes zoster (shingles)", short: "herpes zoster",
      aka: "shingles zoster varicella trigeminal", src: SDCEP("viral-infections/varicella-zoster-shingles"), meds: ["acic"] },
    { id: "ulcer", cat: "Ulceration and inflammation", name: "Oral ulceration and mucosal inflammation", short: "oral ulceration",
      aka: "ulcer ulcers ulceration mouth ulcer traumatic ulcer mucositis inflammation sore mouth lichen planus erosive",
      src: SDCEP("ulceration-inflammation"), meds: ["chx", "h2o2", "benzMw", "benzSpray", "lidoOint", "lidoSpray", "hcTab", "beta", "clenil"] },
    { id: "ras", cat: "Ulceration and inflammation", name: "Recurrent aphthous stomatitis", short: "recurrent aphthous stomatitis",
      aka: "aphthous aphthae ras recurrent aphthous ulcers canker sores ulcer",
      src: SDCEP("ulceration-inflammation"), meds: ["doxy", "chx", "hcTab", "beta", "clenil", "benzMw", "benzSpray"] },
    { id: "caries", cat: "Caries and dry mouth", name: "High caries risk: topical fluoride", short: "high caries risk",
      aka: "caries decay prevention fluoride toothpaste root caries high risk", src: SDCEP("dental-caries"), meds: FLUOR },
    { id: "drymouth", cat: "Caries and dry mouth", name: "Dry mouth (xerostomia): caries protection", short: "dry mouth",
      aka: "dry mouth xerostomia hyposalivation sjogren sjögren radiotherapy saliva", src: SDCEP("dry-mouth"), meds: FLUOR },
    { id: "ie", cat: "Prophylaxis", name: "Infective endocarditis prophylaxis (high-risk cardiac patients)", short: "endocarditis prophylaxis",
      aka: "endocarditis ie sbe prophylaxis cardiac heart valve prosthetic valve antibiotic cover",
      src: SDCEP_IE, srcName: "SDCEP Antibiotic Prophylaxis Against Infective Endocarditis", meds: ["amox", "clari", "azith"] },
    { id: "joint", cat: "Prophylaxis", name: "Prosthetic joint replacement", short: "prosthetic joint",
      aka: "prosthetic joint hip knee replacement orthopaedic implant prophylaxis cover",
      src: SDCEP("bacterial-infections"), meds: [] },
    { id: "anxiety", cat: "Anxiety", name: "Dental anxiety: premedication before treatment", short: "dental anxiety premedication",
      aka: "anxiety anxious phobia nervous premedication premed sedation benzodiazepine", src: SDCEP("anxiety"), meds: ["diaz"] },
  ];
  const CAT_ORDER = ["Bacterial infections", "Pain", "Fungal infections", "Viral infections", "Ulceration and inflammation", "Caries and dry mouth", "Prophylaxis", "Anxiety"];
  const condById = (id) => C.find((c) => c.id === id) || null;
  const DRUG_IDS = Object.keys(DRUGS);
  const listedFor = (drugId) => C.filter((c) => c.meds.includes(drugId));

  // ---------- State ----------
  const st = { cond: null, drug: null, pen: false };

  // ---------- Search ----------
  const norm = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9%]+/g, " ").trim();
  function score(q, name, aka) {
    if (!q) return 1;
    const n = norm(name), hay = n + " " + norm(aka || "");
    const words = q.split(" ").filter(Boolean);
    if (!words.every((w) => hay.includes(w))) return 0;
    if (n.startsWith(q)) return 4;
    if (n.split(" ").some((w) => w.startsWith(words[0]))) return 3;
    return 2;
  }
  const mark = (text, q) => {
    if (!q) return h(text);
    const i = norm(text).indexOf(q.split(" ")[0]);
    return i < 0 || text.length !== norm(text).length ? h(text) : h(text.slice(0, i)) + "<mark>" + h(text.slice(i, i + q.split(" ")[0].length)) + "</mark>" + h(text.slice(i + q.split(" ")[0].length));
  };
  function condItems(q) {
    return C.map((c) => ({ c, s: score(q, c.name, c.aka + " " + c.cat) })).filter((x) => x.s).sort((a, b) => (q ? b.s - a.s : 0) || CAT_ORDER.indexOf(a.c.cat) - CAT_ORDER.indexOf(b.c.cat))
      .map(({ c }) => ({ id: c.id, label: c.name, sub: q ? c.cat : "", group: q ? "Matches" : c.cat }));
  }
  function drugItems(q) {
    const cond = condById(st.cond);
    const inCond = cond ? new Set(cond.meds) : null;
    return DRUG_IDS.map((id) => ({ id, d: DRUGS[id], s: score(q, DRUGS[id].name, DRUGS[id].aka + " " + DRUGS[id].cls) })).filter((x) => x.s)
      .sort((a, b) => (inCond ? (inCond.has(b.id) ? 1 : 0) - (inCond.has(a.id) ? 1 : 0) : 0) || (q ? b.s - a.s : 0) || a.d.name.localeCompare(b.d.name))
      .map(({ id, d }) => ({ id, label: d.name, sub: d.cls, group: inCond ? (inCond.has(id) ? `Listed for ${cond.short}` : "Other medicines") : "All medicines" }));
  }

  function combo(input, list, getItems, onPick, noneText) {
    let items = [], idx = -1;
    const close = () => { list.hidden = true; input.setAttribute("aria-expanded", "false"); idx = -1; };
    function draw() {
      const q = norm(input.value);
      items = getItems(input.dataset.id ? "" : q);
      let html = "", g = null;
      items.forEach((it, i) => {
        if (it.group !== g) { g = it.group; html += `<li class="grp" role="presentation">${h(g)}</li>`; }
        html += `<li class="opt" role="option" id="${list.id}-${i}" data-i="${i}" aria-selected="${i === idx}">${mark(it.label, input.dataset.id ? "" : q)}${it.sub ? `<small>${h(it.sub)}</small>` : ""}</li>`;
      });
      list.innerHTML = html || `<li class="none">${noneText ? noneText(h(input.value)) : `Nothing matches "${h(input.value)}". Try another word, such as abscess, thrush or ulcer.`}</li>`;
      list.hidden = false; input.setAttribute("aria-expanded", "true");
      input.setAttribute("aria-activedescendant", idx >= 0 ? `${list.id}-${idx}` : "");
    }
    function pick(i) { const it = items[i]; if (!it) return; input.value = it.pickLabel || it.label; input.dataset.id = it.id; close(); onPick(it.id); }
    input.addEventListener("input", () => { if (input.dataset.id) { input.dataset.id = ""; onPick(null); } idx = -1; draw(); });
    input.addEventListener("focus", () => { if (!input.dataset.id) draw(); });
    input.addEventListener("click", () => { if (list.hidden) draw(); });
    input.addEventListener("blur", () => setTimeout(close, 120));
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault(); if (list.hidden) draw();
        idx = Math.max(0, Math.min(items.length - 1, idx + (e.key === "ArrowDown" ? 1 : -1))); draw();
        const el = $p(`${list.id}-${idx}`); if (el) el.scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter") { if (!list.hidden && items.length) { e.preventDefault(); pick(idx >= 0 ? idx : 0); } }
      else if (e.key === "Escape") { if (!list.hidden) { e.preventDefault(); close(); } }
    });
    list.addEventListener("mousedown", (e) => { e.preventDefault(); const li = e.target.closest(".opt"); if (li) pick(+li.dataset.i); });
    return { set(id, label) { input.value = label || ""; input.dataset.id = id || ""; close(); }, close };
  }

  // ---------- Rendering ----------
  const ext = (href, text, cls) => `<a class="${cls || "rx-link"}" href="${h(href)}" target="_blank" rel="noopener noreferrer">${h(text)}<span class="rx-ext" aria-hidden="true">↗</span><span class="sr-only"> (opens in a new tab)</span></a>`;
  // dm+d products for a medicine: description, form, and the dm+d code once the TRUD feed is in place.
  function products(id) {
    const list = DMD()[id] || [];
    if (!list.length) return `<div class="rx-nodmd hint">No dm+d products listed yet for this medicine.</div>`;
    return `<ul class="rx-prods">${list.map((p) => `<li>
      <div class="rx-pd"><span class="rx-pdesc">${h(p.desc)}</span>${p.form ? `<span class="rx-pform">${h(p.form)}</span>` : ""}${p.code ? `<span class="rx-pcode" title="dm+d code">${h(p.code)}</span>` : ""}</div>
      <div class="rx-pb"><button type="button" class="btn tiny" data-copy="${h(p.desc)}">Copy</button><button type="button" class="btn tiny" data-insert="${h(p.desc)}">Into note</button></div>
    </li>`).join("")}</ul>`;
  }
  // The practice's own prescribing note, if one has been written for this medicine.
  function ownNote(id) {
    const n = NOTES()[id];
    if (!n) return `<div class="rx-note empty"><b>No dentomic prescribing note yet.</b> <span class="hint">Your own prescribing notes appear here once written. Take the dose, cautions and interactions from your usual formulary.</span></div>`;
    const row = (label, v) => v ? `<div class="rx-nr"><span>${h(label)}</span><div>${h(v)}</div></div>` : "";
    return `<div class="rx-note">
      ${row("Adults", n.adult)}${row("Children", n.child)}
      ${Array.isArray(n.cautions) && n.cautions.length ? `<div class="rx-nr"><span>Check first</span><ul>${n.cautions.map((c) => `<li>${h(c)}</li>`).join("")}</ul></div>` : ""}
      ${row("Notes", n.notes)}
      <div class="rx-nby hint">${h(n.author || SIGNOFF().author || "dentomic")}${n.reviewed ? ` · reviewed ${h(n.reviewed)}` : ""}. Check it against your usual formulary before prescribing.</div>
    </div>`;
  }
  function card(id) {
    const d = DRUGS[id];
    return `<article class="rx-card rx-mini${st.pen && d.pen ? " pen" : ""}">
      <div class="rx-ch"><div><h4>${h(d.name)}</h4><div class="rx-prod">${h(d.cls)}</div></div></div>
      ${products(id)}
    </article>`;
  }
  function render() {
    const out = $p("rxOut"), cond = condById(st.cond), drug = st.drug && DRUGS[st.drug];
    $p("rxQuick").hidden = !!(cond || drug);
    if (!cond && !drug) {
      out.innerHTML = `<div class="rx-empty"><p><b>Choose a condition, a medicine, or both.</b></p><p class="hint">dentomic lists the medicines it holds for the condition, with their UK products from dm+d to copy into the note. You choose the condition: nothing is diagnosed, and no dose is worked out for a patient.</p></div>`;
      return;
    }
    let html = "";
    if (cond) {
      html += `<section class="rx-cond"><div class="rx-ct"><span class="rx-tag">${h(cond.cat)}</span><h3>${h(cond.name)}</h3></div></section>`;
      if (!cond.meds.length) {
        html += `<div class="rx-flag info">dentomic holds no medicines for this. Check your usual formulary and the current dental prescribing guidance.</div>`;
      } else {
        if (drug && !cond.meds.includes(st.drug)) html += `<div class="rx-flag warn"><b>${h(drug.name)}</b> isn't one of the medicines dentomic lists for ${h(cond.short)}. The ones it does list are below.</div>`;
        const shown = drug && cond.meds.includes(st.drug) ? [st.drug] : cond.meds;
        const hidden = st.pen && !drug ? shown.filter((id) => DRUGS[id].pen) : [];
        const vis = shown.filter((id) => !hidden.includes(id));
        html += `<div class="rx-sub"><h3>Medicines</h3>${hidden.length ? `<span class="hint">${hidden.length} penicillin ${hidden.length === 1 ? "medicine" : "medicines"} hidden for penicillin allergy</span>` : ""}</div>`;
        html += vis.length ? `<div class="rx-grid">${vis.map(card).join("")}</div>` : `<div class="rx-flag warn">Every medicine listed here is a penicillin. Check your usual formulary for alternatives.</div>`;
        if (drug && cond.meds.includes(st.drug) && cond.meds.length > 1) {
          html += `<div class="rx-others"><span class="hint">Other medicines for ${h(cond.short)}:</span> ${cond.meds.filter((id) => id !== st.drug).map((id) => `<button type="button" class="chip" data-pickdrug="${id}">${h(DRUGS[id].name)}</button>`).join("")}</div>`;
        }
      }
    } else {
      const conds = listedFor(st.drug);
      html += `<section class="rx-cond${st.pen && drug.pen ? " pen" : ""}"><div class="rx-ct"><span class="rx-tag">${h(drug.cls)}</span><h3>${h(drug.name)}</h3></div>
        ${st.pen && drug.pen ? `<div class="rx-flag warn"><b>Penicillin allergy ticked.</b> This is a penicillin.</div>` : ""}
        ${products(st.drug)}
        ${ownNote(st.drug)}
        <p class="hint">dentomic lists this for ${conds.length} ${conds.length === 1 ? "condition" : "conditions"}:</p>
        <div class="rx-others">${conds.map((c) => `<button type="button" class="chip" data-pickcond="${c.id}">${h(c.name)}</button>`).join("")}</div></section>`;
    }
    out.innerHTML = html;
  }

  // ---------- Wiring ----------
  const condCombo = combo($p("rxCond"), $p("rxCondList"), condItems, (id) => { st.cond = id; render(); });
  const drugCombo = combo($p("rxDrug"), $p("rxDrugList"), drugItems, (id) => { st.drug = id; render(); },
    (v) => `"${h(v)}" isn't one of the medicines dentomic holds. Check your usual formulary.`);
  $p("rxPen").addEventListener("change", () => { st.pen = $p("rxPen").checked; render(); });
  function pickCond(id) { const c = condById(id); st.cond = c ? id : null; condCombo.set(c ? id : "", c ? c.name : ""); render(); }
  function pickDrug(id) { const d = DRUGS[id]; st.drug = d ? id : null; drugCombo.set(d ? id : "", d ? d.name : ""); render(); }
  $p("rxQuick").addEventListener("click", (e) => { const b = e.target.closest("[data-pickcond]"); if (b) pickCond(b.dataset.pickcond); });
  $p("rxOut").addEventListener("click", (e) => {
    const pc = e.target.closest("[data-pickcond]"); if (pc) { pickCond(pc.dataset.pickcond); return; }
    const pd = e.target.closest("[data-pickdrug]"); if (pd) { pickDrug(pd.dataset.pickdrug); return; }
    const cp = e.target.closest("[data-copy]");
    if (cp) {
      navigator.clipboard.writeText(cp.dataset.copy).then(() => {
        const t = cp.textContent; cp.textContent = "Copied"; setTimeout(() => { cp.textContent = t; }, 1200);
      }, () => {});
      return;
    }
    const ins = e.target.closest("[data-insert]");
    if (ins && typeof window.rxInsert === "function") rxInsert(ins.dataset.insert);
  });
  document.querySelectorAll("[data-rxclear]").forEach((b) => b.addEventListener("click", () => {
    const which = b.dataset.rxclear;
    if (which === "cond") pickCond(null); else if (which === "drug") pickDrug(null);
    $p(which === "cond" ? "rxCond" : "rxDrug").focus();
  }));
  function reset() { st.pen = false; $p("rxPen").checked = false; pickCond(null); pickDrug(null); }
  $p("rxReset").addEventListener("click", reset);
  // A new or reopened appointment starts the form afresh, so one patient's allergy setting is never carried to the next.
  const ssNew = $p("ssNew"); if (ssNew) ssNew.addEventListener("click", reset);
  const saved = $p("savedList"); if (saved) saved.addEventListener("click", (e) => { if (e.target.closest('[data-act="open"]')) reset(); });
  $p("rxQuick").innerHTML = `<span class="hint">Common:</span>` + ["abscess", "pericoronitis", "pain", "candida", "ulcer", "coldsore", "ie"].map((id) => `<button type="button" class="chip" data-pickcond="${id}">${h(condById(id).short.replace(/^./, (c) => c.toUpperCase()))}</button>`).join("");
  // #rxReviewed went when the footer was rewritten on 25 Nov 2026 (the review date is in #rxSignoff now).
  // Unguarded, this threw and killed the rest of this file: no rxInsert, no licence line, no reset handler.
  const rv = $p("rxReviewed"); if (rv) rv.textContent = REVIEWED;
  render();
  window.rxReset = reset;
  // The product description, dropped at the end of the note (the #noteDoc textarea) for the clinician to finish.
  window.rxInsert = function (desc) {
    const line = `Prescribed: ${desc} — `;
    const el = $p("noteDoc");
    if (!el) { // no note drafted yet: the clinician gets the line on the clipboard instead
      navigator.clipboard.writeText(line).then(() => {
        if (typeof setStatus === "function") setStatus("status", "Copied. Draft the note first and it can go straight in.");
      }, () => {});
      return;
    }
    el.value = (el.value.replace(/\s*$/, "") ? el.value.replace(/\s*$/, "") + "\n" : "") + line;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    if (typeof showTab === "function") showTab("note");
    el.focus();
    try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) {}
  };
  const lic = $p("rxLicence");
  if (lic) lic.textContent = (window.DMD && window.DMD.licence) || "";
  const so = $p("rxSignoff");
  if (so) {
    const S = SIGNOFF();
    so.textContent = S.author
      ? `Prescribing notes written by ${S.author}${S.reviewed ? `, last reviewed ${S.reviewed}` : ""}.`
      : "The dentomic prescribing notes are awaiting their clinical author and sign-off. Until then this tab finds medicines and products only, with no doses.";
  }
  window.__rx = { C, DRUGS, st };
})();
