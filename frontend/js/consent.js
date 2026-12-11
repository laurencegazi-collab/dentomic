// ================= Consent forms =================
// "Associated consent forms" reads the treatment plan, matches each item to a consent form and lays the
// forms out on the practice letterhead, ready for the patient to sign on a tablet, or to print or save as PDF.
// Each form is personalised for the patient in two steps:
//  1. Teeth (no AI): teeth are named in plain English ("Upper molar extraction", "Upper right first molar"),
//     and library points tagged for other teeth are left out (no nerve-damage risk for an upper tooth).
//  2. The appointment (AI): the transcript and note are read for this patient's risk factors, findings on
//     the tooth that change the accepted risks (e.g. root-filled and broken down → harder to remove, root
//     tips more likely to break), and the alternatives considered. Only points that bear on the form being
//     signed are added. Every added point carries the words it rests on, checked
//     against the transcript; a point that can't be checked goes to "To check" rather than onto the form.
//     Standard points that clearly don't apply (with a quote that shows it) are left out, never [key] ones.
// The clinician reviews everything in the panel above each form; nothing in that panel prints.
// No patient details are filled in or sent anywhere: the name, date of birth and signatures are completed
// at signing. The library can be edited: an edited standard form is saved as the clinician's own version.
(function () {
  const TH = window.ConsentTeeth;
  let items = [];            // forms for this appointment (see cleanItem)
  let mine = [];             // the clinician's own forms: [{id, baseId?, title, keywords, la, what, benefits[], common[], rare[], alternatives[]}]
  let editing = null, persAbort = null, persBusy = false;
  const uidOf = () => "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const lines = (v) => String(v || "").split(/\n+/).map((x) => x.replace(/^\s*(?:[-–•*·]|\d+[.)])\s*/, "").trim()).filter(Boolean);
  const str = (v, n) => (typeof v === "string" ? v.trim().slice(0, n || 600) : "");

  // ---------- the library: standard forms, with the clinician's own versions on top
  function cleanMine(list) {
    return (Array.isArray(list) ? list : []).filter((m) => m && typeof m.id === "string" && typeof m.title === "string").slice(0, 60).map((m) => ({
      id: m.id.slice(0, 24), baseId: typeof m.baseId === "string" ? m.baseId.slice(0, 24) : "", title: m.title.slice(0, 100), keywords: String(m.keywords || "").slice(0, 300), la: !!m.la,
      what: String(m.what || "").slice(0, 2000), ...Object.fromEntries(["benefits", "common", "rare", "alternatives"].map((k) => [k, (Array.isArray(m[k]) ? m[k] : []).map((x) => String(x).slice(0, 600)).filter(Boolean).slice(0, 25)])),
    }));
  }
  try { mine = cleanMine(JSON.parse(localStorage.getItem("dn_myconsent") || "[]")); } catch (e) { mine = []; }
  window.consentMine = () => mine;
  function persist() { try { localStorage.setItem("dn_myconsent", JSON.stringify(mine)); } catch (e) {} if (typeof saveSettings === "function") saveSettings(); }
  window.consentApplySettings = (data) => {
    if (!data || !Array.isArray(data.myConsent)) return;
    const next = cleanMine(data.myConsent); if (JSON.stringify(next) === JSON.stringify(mine)) return;
    mine = next; try { localStorage.setItem("dn_myconsent", JSON.stringify(mine)); } catch (e) {}
    renderAll();
  };
  const kwRe = (kw) => { const ws = String(kw || "").split(/[,;\n]+/).map((x) => x.trim()).filter((x) => x.length > 1); return ws.length ? new RegExp(`\\b(?:${ws.map((w) => escRe(w).replace(/\s+/g, "\\s+")).join("|")})\\b`, "i") : null; };
  function forms() {
    const out = CONSENT_LIBRARY.map((f) => { const o = mine.find((m) => m.baseId === f.id); return o ? { ...o, id: f.id, ownId: o.id, std: f, custom: true, match: f.match, kw: kwRe(o.keywords) } : { ...f, std: f, custom: false }; });
    mine.filter((m) => !m.baseId || !CONSENT_LIBRARY.some((f) => f.id === m.baseId)).forEach((m) => out.push({ ...m, ownId: m.id, custom: true, match: null, kw: kwRe(m.keywords) }));
    return out;
  }
  const formById = (id) => forms().find((f) => f.id === id);

  // ---------- reading the treatment plan
  // The treatment plan section of the note as it stands (drafted or edited): one item per line.
  function planLines() {
    if (!note) return [];
    const out = []; let on = false;
    const isHead = (l) => NOTE_HEADS.some(([, h]) => new RegExp(`^\\s*${escRe(h)}\\s*:`, "i").test(l));
    noteBody().split("\n").forEach((l) => {
      const head = l.match(/^\s*(?:Treatment plan|Tx plan|Plan|Agreed actions|Agreed plan)\s*:\s*(.*)$/i);
      if (head) { on = true; if (head[1].trim()) out.push(head[1].trim()); return; }
      if (!on) return;
      if (!l.trim() || isHead(l)) { on = false; return; }
      out.push(l.replace(/^\s*[-–•*]\s*/, "").trim());
    });
    return out.filter(Boolean);
  }
  // Every form a plan line needs ("16: RCT then crown" needs both), most specific first.
  const OUTRANKS = { surgexo: ["exo"], implant: ["crown", "restoration"], bridge: ["crown", "restoration"], denture: ["restoration"], veneers: ["restoration", "bonding", "wear"], wear: ["restoration", "bonding"], bonding: ["restoration"], crown: ["restoration"], rct: ["restoration"] };
  // Forms that cover the whole mouth: one form whichever teeth a line mentions.
  const WHOLE_MOUTH = new Set(["whitening", "perio", "aligners", "splint"]);
  const regFor = (id, line) => (WHOLE_MOUTH.has(id) ? "" : TH.region(TH.parse(line)));
  // "Composite bonding about 2 weeks after whitening": the timing clause names another treatment, not this one.
  const coreOf = (line) => { const c = line.replace(/\s*\b(?:after|following|before|once|until|prior to)\b[^,;.]*$/i, "").trim(); return c.length >= 6 ? c : line; };
  // Composite to worn front teeth with no decay is tooth-wear treatment, not a filling.
  const wearNote = () => /\btooth wear\b|\bworn\b|\berosion\b|\battrition\b|\babrasion\b|\babfraction\b/i.test(noteBody());
  function matchAll(rawLine) {
    const line = coreOf(rawLine);
    if (/\b(?:declined|refused|not (?:wanted|proceeding|to proceed))\b/i.test(line)) return [];
    const fs = forms(); let ids = [];
    CONSENT_MATCH_ORDER.forEach((id) => {
      const f = fs.find((x) => x.id === id); if (!f) return;
      if (!((f.match && f.match.test(line)) || (f.kw && f.kw.test(line)))) return;
      if (id === "surgexo" && !/\b(?:xlas?|extract\w*|exo|removal|third molars?|wisdom|impacted|coronectomy|sectioned)\b/i.test(line)) return;
      ids.push(id === "exo" && /\b(?:[UL][LR]8|[1-4]8)\b/.test(line) ? "surgexo" : id); // wisdom teeth: the surgical form
    });
    fs.filter((f) => !f.match && f.kw && f.kw.test(line)).forEach((f) => ids.push(f.id));
    if (ids.includes("restoration") && !ids.includes("wear") && !ids.includes("bonding") && !/\b(?:caries|decay\w*|carious|cavit\w*)\b/i.test(line)) {
      const teeth = TH.parse(line);
      if (teeth.length && teeth.every((t) => t.type === "incisor" || t.type === "canine" || t.group === "front") && wearNote()) ids.push("wear");
    }
    ids = [...new Set(ids)];
    return ids.filter((id) => !ids.some((o) => (OUTRANKS[o] || []).includes(id)));
  }
  const areaOf = (line) => { const m = line.match(/^\s*([^:]{1,40}):/); return m && /\b(?:[UL][LR][1-8A-E]|[1-8][1-8]|upper|lower|UR|UL|LR|LL|anteriors?|posteriors?|full mouth|arch|quadrant|sextant)\b/i.test(m[1]) ? m[1].trim() : ""; };
  const feeOf = (line) => { const m = line.match(/£\s?\d[\d,]*(?:\.\d{2})?/); return m ? m[0].replace(/\s/g, "") : ""; };
  const layArea = (teeth, raw) => (teeth.length ? teeth.map(TH.fullName).join(", ") : raw ? TH.cap(TH.layCodes(raw)) : "");
  function fromPlan() {
    // One form per treatment and part of the mouth: an upper and a lower wisdom tooth get separate forms,
    // because their risks differ; two upper front teeth for bonding share one.
    const keyOf = (formId, plan) => `${formId}|${regFor(formId, plan)}`;
    const keep = Object.fromEntries(items.map((x) => [keyOf(x.formId, x.plan), x]));
    const by = new Map();
    planLines().forEach((line) => {
      const ids = matchAll(line);
      ids.forEach((id) => {
        const key = `${id}|${regFor(id, line)}`;
        const g = by.get(key) || { id, areas: [], lines: [], fees: [] };
        const a = areaOf(line); if (a && !g.areas.includes(a)) g.areas.push(a);
        g.lines.push(line.replace(/\s*£\s?\d[\d,]*(?:\.\d{2})?/, "").replace(/[\s,;(-]+$/, ""));
        const fee = feeOf(line); if (fee && ids.length === 1) g.fees.push(fee); // a fee shared by two treatments isn't split
        by.set(key, g);
      });
    });
    const used = new Set();
    items = [...by.entries()].map(([key, g]) => {
      const plan = g.lines.join("\n"), teeth = TH.parse(plan);
      let uid = (keep[key] || {}).uid; if (!uid || used.has(uid)) uid = uidOf(); used.add(uid);
      return cleanItem({ uid, formId: g.id, plan, area: layArea(teeth, g.areas.join(", ")), treatment: g.lines.map(TH.layLine).join("\n"), fee: g.fees.length === 1 ? g.fees[0] : g.fees.join(" + ") });
    });
    return items.length;
  }
  window.consentCount = () => (note ? new Set(planLines().flatMap((l) => matchAll(l).map((id) => `${id}|${regFor(id, l)}`))).size : 0);

  // ---------- one appointment's form: stored shape
  const CLEAN_PT = (x) => ({ t: str(x && x.t, 600), q: str(x && x.q, 300), on: x && x.on !== false, src: x && x.src === "you" ? "you" : "ai" });
  function cleanItem(x) {
    return {
      uid: String(x.uid || uidOf()).slice(0, 24), formId: String(x.formId || "").slice(0, 24), area: str(x.area, 300), treatment: String(x.treatment || "").slice(0, 1200), fee: str(x.fee, 60),
      plan: String(x.plan || "").slice(0, 1200), title: str(x.title, 140), what: String(x.what || "").slice(0, 2000),
      sp: (Array.isArray(x.sp) ? x.sp : []).map(CLEAN_PT).filter((p) => p.t || p.src === "you").slice(0, 20),
      alt: (Array.isArray(x.alt) ? x.alt : []).map(CLEAN_PT).filter((p) => p.t).slice(0, 10),
      drop: (Array.isArray(x.drop) ? x.drop : []).filter((d) => d && typeof d.id === "string").map((d) => ({ id: d.id.slice(0, 8), r: str(d.r, 300), q: str(d.q, 300) })).slice(0, 30),
      back: (Array.isArray(x.back) ? x.back : []).filter((b) => typeof b === "string").map((b) => b.slice(0, 8)).slice(0, 40),
      chk: (Array.isArray(x.chk) ? x.chk : []).filter((c) => c && (c.t || c.a)).map((c) => ({ t: str(c.t, 400), a: str(c.a, 600), q: str(c.q, 300), st: ["open", "added", "dismissed"].includes(c.st) ? c.st : "open" })).slice(0, 12),
      ex: (Array.isArray(x.ex) ? x.ex : []).filter((p) => p && p.t).map((p) => ({ t: str(p.t, 600), sec: ["benefits", "common", "rare"].includes(p.sec) ? p.sec : "rare", on: p.on !== false })).slice(0, 6),
      ready: x.ready && typeof x.ready.at === "string" && typeof x.ready.h === "string" ? { at: x.ready.at.slice(0, 40), h: x.ready.h.slice(0, 16) } : null,
      pers: str(x.pers, 40),
      sourceChanged: x.sourceChanged === true,
      why: (Array.isArray(x.why) ? x.why : []).map((w) => str(w, 120)).filter(Boolean).slice(0, 6),
    };
  }
  const teethOf = (it) => { const a = TH.parse(it.area, { area: true }); return a.length ? a : TH.parse(it.plan || it.treatment); };
  const factsOf = (it) => ({ rootTreated: TH.ROOT_TREATED.test(it.plan || "") });
  const NOUNS = {
    exo: ["extraction", "extraction", "of"], surgexo: ["extraction", "extraction", "of"], restoration: ["filling", "fillings", "in"], rct: ["root canal treatment", "root canal treatment", "of"],
    crown: ["crown", "crowns", "on"], bridge: ["bridge", "bridge", "involving"], veneers: ["veneer", "veneers", "on"], bonding: ["composite bonding", "composite bonding", "on"], wear: ["composite build-up", "composite build-ups", "on"],
    implant: ["implant", "implants", "to replace"], denture: ["denture", "dentures", "for"],
  };
  function titleOf(it, f) {
    if (it.title) return it.title;
    const base = f.std ? f.std.id : f.id, n = NOUNS[base];
    if (!n) return f.title;
    let [noun, plural, prep] = n;
    if (base === "crown" && /\bonlay/i.test(it.plan) && !/\bcrown/i.test(it.plan)) [noun, plural] = ["onlay", "onlays"];
    if (base === "crown" && /\binlay/i.test(it.plan) && !/\b(?:crown|onlay)/i.test(it.plan)) [noun, plural] = ["inlay", "inlays"];
    if (base === "surgexo" && /\bsurg/i.test(it.plan)) [noun, plural] = ["surgical extraction", "surgical extraction"];
    return TH.title(teethOf(it), noun, plural, prep) || f.title;
  }

  // The points this patient's form shows, and those left out with the reason.
  function pointsOf(it) {
    const f = formById(it.formId); if (!f) return null;
    const teeth = teethOf(it), facts = factsOf(it), LA = f.la ? CONSENT_LA : { common: [], rare: [] };
    const raw = {
      benefits: (f.benefits || []).map((x, i) => ["b" + i, x]),
      common: [...(f.common || []).map((x, i) => ["c" + i, x]), ...LA.common.map((x, i) => ["lc" + i, x])],
      rare: [...(f.rare || []).map((x, i) => ["r" + i, x]), ...LA.rare.map((x, i) => ["lr" + i, x])],
      alternatives: (f.alternatives || []).map((x, i) => ["a" + i, x]),
    };
    const back = new Set(it.back), ai = new Map(it.drop.map((d) => [d.id, d]));
    const out = { benefits: [], common: [], rare: [], alternatives: [] }, left = [];
    Object.entries(raw).forEach(([sec, list]) => list.forEach(([id, s]) => {
      const { tags, text, key } = TH.readTags(s);
      const why = TH.check(tags, teeth, facts);
      if (why && !back.has(id)) { left.push({ id, sec, text, reason: why, by: "tooth" }); return; }
      const d = ai.get(id);
      if (d && !key && !back.has(id)) { left.push({ id, sec, text, reason: d.r, quote: d.q, by: "ai" }); return; }
      out[sec].push({ id, key, text: teeth.length ? text : TH.label(tags) + text });
    }));
    // Standard points the AI added for this tooth that weren't discussed: they sit with the general points.
    it.ex.forEach((p, i) => { if (p.on && p.t) out[p.sec].push({ id: "x" + i, key: false, ai: true, text: p.t }); });
    const sp = it.sp.filter((p) => p.on && p.t), alt = it.alt.filter((p) => p.on && p.t);
    return { f, teeth, out, left, title: titleOf(it, f), what: it.what || f.what, sp, alt, disc: sp.length + alt.length > 0 };
  }
  const SEC_NAMES = { benefits: "Benefit", common: "Common risk", rare: "Less common or rare risk", alternatives: "Alternative" };
  // The form keeps what was discussed apart from what the patient is told about in writing only, and the
  // declarations claim no more than that: discussed points were explained; everything else was read.
  const DISC_H = "Discussed with you at your appointment";
  const otherHead = (P) => (P.disc ? "Other benefits and risks to be aware of" : "Benefits and risks to be aware of");
  const otherIntro = (P) => (P.disc
    ? "These apply to this treatment in general. Not all of them may have been discussed at your appointment, so please ask about anything you are unsure of before you sign."
    : "These apply to this treatment in general. Please ask about anything you are unsure of before you sign.");
  const OTHER_SUBS = [["benefits", "Benefits"], ["common", "Common risks and side effects"], ["rare", "Less common and rare risks"], ["alternatives", "Other options, including no treatment"]];
  const CLIN = "I have explained the proposed treatment and the points discussed with the patient, given them the chance to ask about anything on this form, and answered their questions.";
  const DECL = (P) => [
    "The proposed treatment has been explained to me.",
    ...(P.disc ? [`The points under "${DISC_H}" were explained to me.`] : []),
    "I have read this whole form, or had it read to me, including the benefits and risks I am asked to be aware of.",
    "I have had the chance to ask questions about anything on this form and I am satisfied with the answers.",
    "I understand that no guarantee can be given about the outcome, and that further treatment may be needed.",
    "I understand the estimated cost of the treatment.",
    "I understand that I can change my mind and withdraw my consent at any time.",
  ];

  // ---------- version: a fingerprint of everything the patient reads, taken when the clinician marks it ready
  function fingerprint(it) {
    const P = pointsOf(it); if (!P) return "";
    const body = JSON.stringify([P.title, it.area, it.fee, it.treatment, P.what, P.sp.map((p) => p.t), P.alt.map((p) => p.t), OTHER_SUBS.map(([k]) => P.out[k].map((x) => x.text))]);
    let h = 0x811c9dc5; for (let i = 0; i < body.length; i++) { h ^= body.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(36).toUpperCase().padStart(7, "0").slice(-7);
  }
  // "ready": marked and unchanged; "changed": edited after it was marked; "draft": never marked.
  const readyState = (it) => (it.sourceChanged ? "source_changed" : !it.ready || it.chk.some(c => c.st === "open") ? "draft" : it.ready.h === fingerprint(it) ? "ready" : "changed");
  const fmtStamp = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }); };
  const versionLine = (it) => (readyState(it) === "ready" ? `Form version ${fmtStamp(it.ready.at)} · ref ${it.ready.h}` : "Draft: not yet checked and marked ready to sign by the clinician");
  function readyTools(it) {
    const st = readyState(it);
    if (st === "ready") return `<span class="pill ok" title="Checked by you. Any edit means marking it ready again and reissuing it.">Ready to sign · ref ${esc(it.ready.h)}</span><button type="button" class="btn link" data-cf="unready">Undo</button>`;
    if (it.chk.some(c => c.st === "open")) return `<span class="pill warn">Review the outstanding checks before marking ready</span>`;
    if (st === "source_changed") return `<span class="pill warn">Consultation changed · rebuild from the current plan</span>`;
    if (st === "changed") return `<span class="pill warn" title="Edited after version ${esc(it.ready.h)} was marked ready. If that version went out, reissue this one for signing.">Changed since ready</span><button type="button" class="btn small" data-cf="ready">Mark ready again</button>`;
    return `<button type="button" class="btn small" data-cf="ready" title="Check every point first. Marking it ready stamps a version reference on the form.">Mark ready to sign</button>`;
  }

  // ---------- one form, on the letterhead
  function reviewHtml(it, P) {
    if (!it.pers && !P.left.length && !it.sp.length && !it.ex.length) return "";
    const q = (s) => (s ? `<span class="cfr-q">“${esc(s)}”</span>` : "");
    const sp = it.sp.map((p, i) => ({ p, i })).filter(({ p }) => p.t || p.src === "you");
    const open = it.chk.map((c, i) => ({ c, i })).filter(({ c }) => c.st === "open");
    const tooth = P.left.filter((x) => x.by === "tooth"), ai = P.left.filter((x) => x.by === "ai");
    const alt = it.alt.map((p, i) => ({ p, i })), ex = it.ex.map((p, i) => ({ p, i }));
    return `<div class="cf-noprint cf-review">
      <div class="cfr-head"><b>${it.pers ? "Personalised for this patient" : "Fitted to the teeth in the plan"}</b><span class="hint">Check each point before the patient signs. Nothing in this panel prints.</span></div>
      ${sp.length ? `<div class="cfr-g"><h5>Discussed at the appointment (${sp.filter(({ p }) => p.on).length})</h5><ul>${sp.map(({ p, i }) => `<li class="${p.on ? "" : "off"}"><span>${esc(p.t || "(your new point)")}${p.src === "you" ? `<span class="cfr-why">Added by you as discussed.</span>` : ""}${q(p.q)}</span><button type="button" class="btn link" data-cf="sp" data-i="${i}">${p.on ? "Remove" : "Put back"}</button></li>`).join("")}</ul></div>` : ""}
      ${ex.length ? `<div class="cfr-g"><h5>Standard points added for this tooth, not discussed (${ex.filter(({ p }) => p.on).length})</h5><ul>${ex.map(({ p, i }) => `<li class="${p.on ? "" : "off"}"><span>${esc(p.t)}<span class="cfr-why">${esc(SEC_NAMES[p.sec])}. Shown under "${esc(otherHead(P))}", not as discussed.</span></span><button type="button" class="btn link" data-cf="ex" data-i="${i}">${p.on ? "Remove" : "Put back"}</button></li>`).join("")}</ul></div>` : ""}
      ${alt.length ? `<div class="cfr-g"><h5>Alternatives discussed (${alt.filter(({ p }) => p.on).length})</h5><ul>${alt.map(({ p, i }) => `<li class="${p.on ? "" : "off"}"><span>${esc(p.t)}${q(p.q)}</span><button type="button" class="btn link" data-cf="alt" data-i="${i}">${p.on ? "Remove" : "Put back"}</button></li>`).join("")}</ul></div>` : ""}
      ${open.length ? `<div class="cfr-g warn"><h5>To check (${open.length})</h5><ul>${open.map(({ c, i }) => `<li><span>${esc(c.t)}${c.a ? `<span class="cfr-add">Would add: ${esc(c.a)}</span>` : ""}${q(c.q)}</span><span class="tools">${c.a ? `<button type="button" class="btn link" data-cf="chk-add" data-i="${i}">Add to form</button>` : ""}<button type="button" class="btn link" data-cf="chk-no" data-i="${i}">Dismiss</button></span></li>`).join("")}</ul></div>` : ""}
      ${ai.length ? `<div class="cfr-g"><h5>Standard points left out for this patient (${ai.length})</h5><ul>${ai.map((x) => `<li><span>${esc(x.text)}<span class="cfr-why">${esc(SEC_NAMES[x.sec])}. ${esc(x.reason)}</span>${q(x.quote)}</span><button type="button" class="btn link" data-cf="back" data-id="${esc(x.id)}">Put back</button></li>`).join("")}</ul></div>` : ""}
      ${tooth.length ? `<details class="cfr-g"><summary><h5>Left out for ${esc(P.teeth.map((t) => TH.groupName(t, false)).filter((v, i, a) => a.indexOf(v) === i).join(" and ") || "these teeth")} (${tooth.length})</h5></summary><ul>${tooth.map((x) => `<li><span>${esc(x.text)}<span class="cfr-why">${esc(x.reason)}.</span></span><button type="button" class="btn link" data-cf="back" data-id="${esc(x.id)}">Put back</button></li>`).join("")}</ul></details>` : ""}
      <div class="tools"><button type="button" class="btn small" data-cf="sp-new">Add a point</button>${it.back.length ? `<button type="button" class="btn link" data-cf="unback">Leave out again the ${it.back.length} put back</button>` : ""}</div>
    </div>`;
  }
  // Above each form: what makes it personal for this patient, at a glance (for the clinician; doesn't print).
  function personalHtml(it, P) {
    if (!it.pers) return `<div class="cf-noprint cf-why std"><b>Standard form</b><span>Fitted to the teeth in the plan${P.left.some((x) => x.by === "tooth") ? `, with ${P.left.filter((x) => x.by === "tooth").length} points left out that don't apply to ${esc(P.teeth.map((t) => TH.groupName(t, false)).filter((v, i, a) => a.indexOf(v) === i).join(" and ") || "these teeth")}` : ""}. Personalise it to add this patient's own discussion.</span></div>`;
    const on = it.sp.filter((p) => p.on && p.t), alt = it.alt.filter((p) => p.on && p.t), out = P.left.filter((x) => x.by === "ai"), open = it.chk.filter((c) => c.st === "open");
    const short = (t) => { const w = t.split(/\s+/); return w.length > 12 ? w.slice(0, 12).join(" ") + "…" : t; };
    const why = it.why && it.why.length ? it.why : on.slice(0, 4).map((p) => short(p.t));
    const teeth = P.teeth.map((t) => TH.groupName(t, false)).filter((v, i, a) => a.indexOf(v) === i).join(", ");
    const facts = [teeth && `Tooth or area: ${teeth}`, on.length && `${on.length} ${on.length === 1 ? "point" : "points"} from the appointment`, alt.length && `${alt.length} ${alt.length === 1 ? "alternative" : "alternatives"} discussed`, out.length && `${out.length} standard ${out.length === 1 ? "point" : "points"} left out`, open.length && `${open.length} to check`].filter(Boolean);
    return `<div class="cf-noprint cf-why"><b>What makes this form personal</b>
      ${why.length ? `<ul>${why.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : `<span>Nothing in the appointment changes the standard wording for this form.</span>`}
      ${facts.length ? `<div class="cf-why-facts">${facts.map((f) => `<span>${esc(f)}</span>`).join("")}</div>` : ""}</div>`;
  }
  function formHtml(it) {
    const P = pointsOf(it); if (!P) return "";
    const list = (arr) => `<ul>${arr.map((x) => `<li>${esc(x.text)}</li>`).join("")}</ul>`;
    return `<article class="cform" data-uid="${esc(it.uid)}">
      <div class="cf-noprint cf-tools"><span class="pill ${P.f.custom ? "ok" : "info"}">${P.f.custom ? "Your version" : "Standard form"}</span>${it.pers ? `<span class="pill ok">Personalised</span>` : ""}<span class="cf-ready">${readyTools(it)}</span><button type="button" class="btn link" data-cf="edit" data-id="${esc(P.f.id)}">Edit the library form</button><button type="button" class="btn link" data-cf="remove">Remove from this appointment</button><button type="button" class="btn small cf-printone" data-cf="print" title="Print only this consent form">Print this form</button></div>
      ${personalHtml(it, P)}
      ${reviewHtml(it, P)}
      ${hasLetterhead() ? `<div class="lhd ${profile.logoPos}">${profile.logo ? `<img src="${profile.logo}" alt="Practice logo">` : ""}${profile.letterAddress || profile.letterHeader ? `<div class="laddr">${esc(profile.letterAddress)}${profile.letterHeader ? `<div class="lhline">${esc(profile.letterHeader)}</div>` : ""}</div>` : ""}</div>` : profile.practice ? `<div class="cf-practice">${esc(profile.practice)}</div>` : `<div class="cf-practice cf-noprint hint" style="font:400 13px var(--font-body)">Add your practice letterhead in Your profile and it appears here.</div>`}
      <h3 class="cf-title">Consent for treatment: <span contenteditable="true" spellcheck="true" data-k="title" title="Click to edit">${esc(P.title)}</span></h3>
      <div class="cf-grid">
        <div class="cf-blank"><span>Patient name</span><i></i></div><div class="cf-blank"><span>Date of birth</span><i></i></div>
        <label class="cf-field"><span>Tooth or area</span><input type="text" data-k="area" value="${esc(it.area)}" placeholder="e.g. Upper right first molar"></label>
        <label class="cf-field"><span>Estimated fee</span><input type="text" data-k="fee" value="${esc(it.fee)}" placeholder="£"></label>
        <label class="cf-field wide"><span>Proposed treatment</span><textarea data-k="treatment" rows="1">${esc(it.treatment)}</textarea></label>
      </div>
      <section><h4>What the treatment involves</h4><p contenteditable="true" spellcheck="true" data-k="what">${esc(P.what)}</p></section>
      ${P.disc || it.sp.some((p) => p.src === "you" && p.on) ? `<section class="cf-mine"><h4>${DISC_H}</h4><ul>${it.sp.map((p, i) => (p.on && (p.t || p.src === "you") ? `<li contenteditable="true" spellcheck="true" data-sp="${i}">${esc(p.t)}</li>` : "")).join("")}${P.alt.map((p) => `<li>${esc(p.t)}</li>`).join("")}</ul></section>` : ""}
      <section class="cf-other"><h4>${otherHead(P)}</h4><p class="cf-intro">${otherIntro(P)}</p>
        ${OTHER_SUBS.filter(([k]) => P.out[k].length).map(([k, h]) => `<h5 class="cf-sub">${h}</h5>${list(P.out[k])}`).join("")}
      </section>
      <section class="cf-decl"><h4>Patient's agreement</h4>
        <ul class="cf-ticks">${DECL(P).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
        <p><strong>I agree to the treatment described above.</strong></p>
        <div class="cf-sign"><div><i></i><span>Patient (or parent or guardian) signature</span></div><div><i></i><span>Date</span></div></div>
      </section>
      <section class="cf-decl"><h4>Clinician's statement</h4>
        <p>${CLIN}</p>
        <div class="cf-sign three"><div><b>${esc(profile.name || "")}${profile.gdc ? ` <small>GDC ${esc(profile.gdc)}</small>` : ""}</b><i></i><span>Clinician</span></div><div><i></i><span>Signature</span></div><div><i></i><span>Date</span></div></div>
      </section>
      <p class="cf-ver ${readyState(it) === "ready" ? "" : "draft"}">${esc(versionLine(it))}</p>
      ${profile.letterFooter ? `<div class="lfoot">${esc(profile.letterFooter)}</div>` : ""}
    </article>`;
  }

  // ---------- the tab
  function renderAll() { renderDocs(); renderLib(); refreshButton(); }
  function renderDocs() {
    const plan = note ? planLines() : [];
    const info = $("cfPlanInfo");
    if (!note) info.innerHTML = `<div class="hint">Draft a note with a treatment plan, then press <b>Associated consent forms</b> under the note. Or add any form below.</div>`;
    else if (!plan.length) info.innerHTML = `<div class="hint">This note has no treatment plan yet. Add one to the note, or add a form below.</div>`;
    else {
      const ids = new Set(items.map((x) => x.formId));
      info.innerHTML = `<div class="cf-plan">${plan.map((l) => { const m = matchAll(l); return `<div class="cf-pl"><span class="cf-pl-t">${esc(l)}</span><span class="tools">${m.length ? m.map((id) => { const f = formById(id); return f ? `<span class="pill ${ids.has(id) ? "ok" : "info"}">${esc(f.title)}${ids.has(id) ? "" : " (removed)"}</span>` : ""; }).join("") : `<span class="hint">No consent form</span>`}</span></div>`; }).join("")}</div>`;
    }
    $("cfAdd").innerHTML = `<option value="">Add a form…</option>` + forms().sort((a, b) => a.title.localeCompare(b.title)).map((f) => `<option value="${esc(f.id)}">${esc(f.title)}${f.custom ? " (your version)" : ""}</option>`).join("");
    $("cfDocs").innerHTML = items.length ? items.map(formHtml).join("") : `<div class="empty">No consent forms yet.</div>`;
    $("cfDocs").querySelectorAll("textarea").forEach(autoGrow);
    ["cfPdf", "cfPrint", "cfCopy"].forEach((id) => { $(id).disabled = !items.length || items.some(it => it.sourceChanged); });
    $("cfPdf").hidden = !downloads;
    $("cfPersonalise").hidden = !sample;
    $("cfPersonalise").disabled = !items.length || !note || persBusy || items.some(it => it.sourceChanged);
    $("cfPersonalise").textContent = items.some((x) => x.pers) ? "Personalise again" : "Personalise from the appointment";
    $("cfCount").textContent = items.length ? `${items.length} ${items.length === 1 ? "form" : "forms"}` : "";
  }
  function refreshButton() {
    // The number of forms the plan needs, on the Consent forms tab.
    const b = $("tab-consent"); if (!b) return;
    const n = note ? window.consentCount() : 0;
    b.innerHTML = `Consent forms${n ? ` <span class="badge cf-badge">${n}</span>` : ""}`;
  }
  window.consentRefreshButton = refreshButton;
  let consentSource = null;
  function snapshotConsentSource() {
    return {note, transcript:$("transcript").value.trim(), record:noteBody()};
  }
  function checkConsentSource() {
    if (!note || workspaceDeleting || !items.length) return false;
    const source = snapshotConsentSource();
    if (!consentSource || consentSource.note !== note) consentSource = source;
    if (source.transcript !== consentSource.transcript || source.record !== consentSource.record) {
      if (persAbort) persAbort.abort();
      if (items.some(it => !it.sourceChanged)) {
        items = items.map(it => ({...it, ready:null, sourceChanged:true}));
        saveItems();
        renderDocs();
        setStatus("cfStatus", "The consultation changed. Rebuild from the current treatment plan before using these consent forms.", true);
      }
    }
    return !items.some(it => it.sourceChanged);
  }
  window.consentCheckSource = checkConsentSource;
  function saveItems() { if (note) { if (!consentSource || consentSource.note !== note) consentSource = snapshotConsentSource(); note.consent = items.map(cleanItem); if (typeof scheduleSave === "function") scheduleSave(); } }
  window.consentLoad = (list) => { if (persAbort) persAbort.abort(); consentSource = null; items = Array.isArray(list) ? list.filter((x) => x && typeof x.formId === "string").map(cleanItem) : []; renderAll(); };

  // ---------- personalising from the appointment (AI)
  function buildPrompt(transcript, noteText) {
    const fs = items.map((it) => {
      const P = pointsOf(it); if (!P) return "";
      const pts = Object.entries(P.out).flatMap(([sec, arr]) => arr.map((p) => `${p.id} ${SEC_NAMES[sec]}${p.key ? " [keep]" : ""}: ${p.text}`));
      const base = P.f.std ? P.f.std.id : P.f.id;
      const factors = (window.CONSENT_FACTORS || []).filter((x) => !x.forms.length || x.forms.includes(base));
      return `[form ${it.uid}] ${P.title}
Plan lines: ${it.plan.replace(/\n/g, " | ") || "(added by hand)"}
Tooth or area: ${it.area || "not stated"}
What it involves: ${P.what}
Standard points already on the form:
${pts.join("\n")}
Patient factors and clinical findings to look for, with the accepted risks they bring (suggested wording):
${factors.map((x) => `- ${x.factor}: "${x.text}"`).join("\n") || "- none listed"}`;
    }).filter(Boolean).join("\n\n");
    return `You are personalising UK dental consent forms for one patient from their appointment. A registered clinician reviews every form before the patient signs it on a tablet in the surgery. The forms must reflect this patient's own discussion and stay relevant to them.

Appointment transcript (names and contact details removed):
"""
${transcript || "(no transcript; use the clinical note)"}
"""

Clinical note:
"""
${noteText}
"""

Consent forms for this appointment. Each lists the standard points already chosen for the teeth involved, with ids:

${fs}

Return JSON only:
{"forms":[{"uid":"...","why":["..."],"treatment":"...","what":"...","specific":[{"text":"...","quote":"..."}],"standard":[{"text":"...","sec":"benefit|common|rare"}],"alternatives":[{"text":"...","quote":"..."}],"drop":[{"id":"r4","point":"first words of that point","reason":"...","quote":"..."}],"check":[{"text":"...","add":"...","quote":"..."}]}]}

Rules:
1. Use only what was said in the transcript or written in the note. Never invent findings, risk factors, medical history, teeth, materials, fees, numbers of visits, percentages or advice. The exceptions are the accepted risks that follow from a recorded finding (rule 5) and "standard" (rule 5b).
2. Write for the patient: plain UK English, second person ("you", "your tooth"), short sentences, calm and factual. Name teeth in words ("your upper right first molar", "your lower wisdom tooth"), never with notation such as UR6, 16 or LL8. No abbreviations such as XLA, RCT, LA, IDB, IPR, OHI or BPE.
3. "treatment": one or two sentences saying exactly what is planned for this patient, e.g. "Removal of your upper right first molar under local anaesthetic." Include the material, the number of teeth, sedation or anaesthetic, and staging only if said. No fee.
4. "what": rewrite "What it involves" only when the appointment adds detail about how this patient's treatment will be done (e.g. the tooth may need dividing; a scan first; whitening before bonding; an estimated number of aligners). Keep the useful standard detail. Otherwise "".
5. "specific": only points that change the risks, benefits, difficulty or likely outcome of THIS treatment on THIS tooth or area, for this patient. Leave out anything that doesn't bear on the form being signed: general discussion, other treatments in the plan, oral hygiene or diet advice, history or findings for other teeth. It is fine to return none. Include:
   - clinical findings on the tooth or area being treated that change the accepted risks, with the common accepted risks that finding brings, explained plainly. For example a broken-down, root-filled tooth for extraction: "Your tooth is root filled and broken down, so it may be more difficult to remove, the root tips are more likely to break, and a surgical approach may be needed." Use the list above where it fits, and also spot findings like these that aren't listed (e.g. a heavily restored tooth for a crown, a lone-standing tooth, deep decay under an existing filling), as long as the risk you add is a widely accepted consequence of that finding for this procedure;
   - each risk factor stated for this patient and what it means for this treatment (use the suggested wording above where it fits, adapted to the patient);
   - anything said about how difficult, likely to succeed or long-lasting this treatment is for them, or about extra visits, refinements or referral for it;
   - advice that is part of this treatment (a night guard, retainers, stopping smoking before an implant, the aftercare agreed);
   - the patient's own concerns or questions about this treatment's risks, outcome or alternatives, and the answers given.
   Each needs "quote": the exact words from the transcript or note it rests on (for a finding, the words recording the finding), copied word for word (5 to 25 words). Don't repeat a standard point unless the patient's situation changes it: then write the personalised version here and drop the standard one.
5b. "standard": accepted risks and benefits of this exact treatment on this exact tooth or area that belong on the form even though they weren't discussed (the patient reads the whole form), when the standard points above don't already cover them. Name anatomy precisely, with a plain explanation: "inferior dental nerve damage, causing numbness of the lower lip and chin" and "lingual nerve damage" for lower back teeth, "an opening into the maxillary sinus (an oroantral communication)" for upper back teeth, never just "nerve damage" or "the sinus". Only for the tooth and treatment planned (an inferior dental nerve point never goes on an upper tooth). Usually 0 to 3; no quote needed. Give "sec": "benefit", "common" or "rare". These are shown to the patient as general points to be aware of, never as discussed, so don't word them as if they were discussed ("we discussed", "as I explained"). Don't repeat a standard point already listed.
6. "alternatives": alternatives actually discussed for this patient, with what was said about them, e.g. "We discussed a bridge. You preferred not to have the neighbouring teeth prepared." Each with "quote". If a discussed alternative covers a standard one, drop the standard one (rule 7).
7. "drop": standard points that clearly don't apply to this patient, each with its id, "point" (the first eight words of that point, copied), a short reason and the quote that shows it, e.g. a point about bone or cancer medicines when the patient said they take no medicines; a benefit about orthodontic extraction when the extraction is for pain; a point about whitening first when the patient has had whitening. Never drop a point marked [keep], or one just because it is rare or unlikely. When in doubt, keep it.
8. "check": for the clinician, not the patient: a possible risk factor that was hinted at but not stated (e.g. the patient wakes with a sore jaw but grinding isn't recorded), or a stated factor you are unsure applies. "text" is the question to the clinician (clinical wording is fine), "add" is the patient-facing point to add if they agree, and "quote" the words it rests on.
9. Never include names, dates of birth, contact details or placeholders such as [NAME_1].
10. Return every form uid given, even when nothing changes.
11. "why": for the clinician, 2 to 5 short phrases (at most 10 words each, clinical wording is fine) naming what about this patient makes the form personal: their risk factors, findings on the tooth or area, preferences, alternatives considered, and standard points left out. For example "Root filled and broken down: harder extraction", "On apixaban: extra haemostasis advised", "Declined IPR at start of aligners", "Whitening first so bonding is shade-matched". Only what is on this form. An empty list if nothing about the patient changes it.`;
  }
  const TOK = /\[(?:NAME|DOB|PHONE|ID|POSTCODE|EMAIL)_\d+\]/g;
  const tidy = (s, n) => TH.layCodes(str(s, n || 600)).replace(TOK, "").replace(/\s+([,.;:])/g, "$1").replace(/,\s*,/g, ",").replace(/\(\s*\)/g, "").replace(/\s{2,}/g, " ").trim();
  async function personalise(quiet) {
    if (!sample || !items.length || !note || !checkConsentSource()) return false;
    if ($("transcript").value.trim().split(/\s+/).filter(Boolean).length < 4) {
      if (!quiet) setStatus("cfStatus", "A consultation transcript is needed to verify discussion points. Review or complete the standard draft manually.", true);
      return false;
    }
    // The plan must include personalised forms and have some of this month's fair-use allowance left (js/plans.js).
    if (window.planAllows && !planAllows("consentPers")) { if (!quiet && window.planGate) planGate("consentPers"); return false; }

    if (quiet && persBusy) return false;
    if (persAbort) persAbort.abort();
    const ctrl = persAbort = new AbortController(); persBusy = true; renderDocs();
    setStatus("cfStatus", spin("Personalising the forms from the appointment…"), false, true);
    try {
      const sourceNote = note, sourceBody = noteBody(), sourceTranscript = $("transcript").value.trim();
      const sourceForms = JSON.stringify(items);
      const tr = redact(sourceTranscript).text, nt = redact(sourceBody).text;
      const said = normQ(tr);
      const out = await askJSON(buildPrompt(tr, nt), useModel("consent", { signal: ctrl.signal }));
      if (ctrl !== persAbort || ctrl.signal.aborted) return false;
      if (note !== sourceNote || noteBody() !== sourceBody || $("transcript").value.trim() !== sourceTranscript
          || JSON.stringify(items) !== sourceForms) {
        setStatus("cfStatus", "The appointment or forms changed. Run personalisation again to use the current draft.", true);
        return false;
      }
      if (!out || out.__repaired || !Array.isArray(out.forms)) throw new Error("consent_invalid_output");
      const assertsAgreement = /\b(?:consented|agreed|accepted|consent (?:was|has been) (?:given|obtained)|wishes? to proceed)\b/i;
      const got = new Map((Array.isArray(out && out.forms) ? out.forms : []).filter((x) => x && typeof x.uid === "string").map((x) => [x.uid, x]));
      let added = 0, left = 0, toCheck = 0, general = 0;
      items = items.map((it) => {
        const r = got.get(it.uid); if (!r) return it;
        const P = pointsOf(it), keyIds = new Set(Object.values(P ? P.out : {}).flat().filter((p) => p.key).map((p) => p.id)), shown = new Set(Object.values(P ? P.out : {}).flat().map((p) => p.id));
        const ok = (q) => { const s = str(q, 300); const words = normQ(s); return words.split(" ").length >= 4 && (" " + said + " ").includes(" " + words + " ") ? s : ""; };
        const sp = [], alt = [], chk = [];
        (Array.isArray(r.specific) ? r.specific : []).forEach((p) => { const t = tidy(p && p.text); if (!t) return; const q = ok(p.quote); if (q && !assertsAgreement.test(t)) sp.push({ t, q, on: true, src: "ai" }); else chk.push({ t: "Not found word for word in the appointment. Add it only if it was discussed.", a: t, q: "", st: "open" }); });
        const ex = [];
        (Array.isArray(r.standard) ? r.standard : []).slice(0, 4).forEach((p) => { const t = tidy(p && p.text); if (t && !sp.some((x) => x.t === t)) chk.push({ t: "General information suggested by AI. Verify before adding.", a: t, q: "", st: "open" }); });
        (Array.isArray(r.alternatives) ? r.alternatives : []).forEach((p) => { const t = tidy(p && p.text); if (!t) return; const q = ok(p.quote); if (q && !assertsAgreement.test(t)) alt.push({ t, q, on: true, src: "ai" }); else chk.push({ t: "Alternative needs confirmation against the consultation.", a: t, q: "", st: "open" }); });
        const textOf = new Map(Object.values(P ? P.out : {}).flat().map((p) => [p.id, p.text]));
        const sameP = (id, words) => { const a = normQ(textOf.get(id) || "").split(" ").filter((w) => w.length > 3), b = new Set(normQ(words || "").split(" ").filter((w) => w.length > 3)); return a.length && b.size && a.slice(0, 12).filter((w) => b.has(w)).length >= Math.min(3, b.size); };
        const drop = (Array.isArray(r.drop) ? r.drop : []).filter((d) => d && shown.has(d.id) && !keyIds.has(d.id) && sameP(d.id, d.point)).map((d) => ({ id: d.id, r: tidy(d.reason, 300) || "Doesn't apply to this patient", q: ok(d.quote) })).filter((d) => d.q);
        (Array.isArray(r.check) ? r.check : []).forEach((c) => { const t = tidy(c && c.text, 400), a = tidy(c && c.add); if (t || a) chk.push({ t: t || "Check this point", a, q: ok(c && c.quote), st: "open" }); });
        added += sp.length + alt.length; left += drop.length; toCheck += chk.length; general += ex.length;
        const yours = it.sp.filter((p) => p.src === "you" && p.t);
        return cleanItem({ ...it, why: [], sp: [...sp, ...yours], alt, ex, drop, back: [], chk, pers: new Date().toISOString() });
      });
      if (!items.some(item => got.has(item.uid))) {
        setStatus("cfStatus", "More information or manual review is needed. Standard drafts remain available.", true);
        return false;
      }
      saveItems(); renderAll();
      if (window.planUsed) planUsed("consents"); // counts against the plan's monthly personalised-form allowance
      const bits = [added && `${added} ${added === 1 ? "point" : "points"} added from the discussion`, general && `${general} standard ${general === 1 ? "point" : "points"} added as not discussed`, left && `${left} standard ${left === 1 ? "point" : "points"} left out`, toCheck && `${toCheck} to check`].filter(Boolean);
      setStatus("cfStatus", bits.length ? `Personalised: ${bits.join(", ")}. Check each form, then mark it ready to sign.` : "Personalised. Nothing in the appointment changes the standard wording. Check each form, then mark it ready to sign.");
      return true;
    } catch (e) {
      if (ctrl.signal.aborted) return false;
      const [msg] = aiErrorMessage(e, ctrl.signal);
      setStatus("cfStatus", `${msg} The forms are fitted to the teeth in the plan but not yet personalised.`, true);
      if (e && e.code === "not_granted") { sample = null; }
      return false;
    } finally {
      if (ctrl === persAbort) { persAbort = null; persBusy = false; renderDocs(); }
    }
  }

  const autoConsentInputs = new WeakMap();
  window.consentAfterDraft = async () => {
    const session = note, source = $("transcript").value.trim();
    if (!session || session.isExample || session.demo || workspaceDeleting || source.length < 40 || !sample || persBusy) return;
    if (window.planAllows && !planAllows("consentPers")) return;
    if (source.length > 40000) {
      setStatus("cfStatus", "The consultation is too long for automatic personalisation. Review the notes and prepare forms manually.", true);
      return;
    }
    if (autoConsentInputs.get(session) === source || items.length) return;
    autoConsentInputs.set(session, source);
    if (!fromPlan()) {
      setStatus("cfStatus", "No matching consent form was found in the treatment plan. Add a form if needed.");
      return;
    }
    saveItems();
    renderAll();
    await personalise(true);
  };

  function build(msgNone) {
    consentSource = note ? snapshotConsentSource() : null;
    const n = fromPlan(); saveItems(); renderAll();
    if (!n) { setStatus("cfStatus", msgNone); return; }
    setStatus("cfStatus", `${n} ${n === 1 ? "form matches" : "forms match"} the treatment plan.`);
    if (sample && (!window.planAllows || planAllows("consentPers"))) personalise();
  }
  $("cfRefresh").addEventListener("click", () => build("Nothing in the treatment plan matched a consent form."));
  $("cfPersonalise").addEventListener("click", () => personalise());
  $("cfAdd").addEventListener("change", () => {
    const id = $("cfAdd").value; if (!id) return;
    items.push(cleanItem({ uid: uidOf(), formId: id })); saveItems(); renderDocs();
    const el = $("cfDocs").lastElementChild; if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  const itemOf = (el) => { const card = el.closest(".cform"); return card ? items.find((x) => x.uid === card.dataset.uid) : null; };
  $("cfDocs").addEventListener("input", (e) => {
    const el = e.target, it = itemOf(el); if (!it) return;
    if (el.dataset.sp != null) { const p = it.sp[+el.dataset.sp]; if (p) p.t = el.textContent.replace(/\s+/g, " ").trim().slice(0, 600); saveItems(); syncReady(el, it); return; }
    const k = el.dataset.k; if (!k) return;
    it[k] = el.isContentEditable ? el.textContent.replace(/\s+/g, " ").trim() : el.value;
    if (el.tagName === "TEXTAREA") autoGrow(el);
    saveItems(); syncReady(el, it);
  });
  function syncReady(el, it) {
    const card = el.closest(".cform"); if (!card) return;
    const r = card.querySelector(".cf-ready"), v = card.querySelector(".cf-ver");
    if (r) r.innerHTML = readyTools(it);
    if (v) { v.textContent = versionLine(it); v.classList.toggle("draft", readyState(it) !== "ready"); }
  }
  // Keep Enter from adding line breaks inside one-line editable text
  $("cfDocs").addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.isContentEditable && e.target.dataset.k === "title") { e.preventDefault(); e.target.blur(); } });
  $("cfDocs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-cf]"); if (!b) return;
    const it = itemOf(b); if (!it) return;
    const i = +b.dataset.i, act = b.dataset.cf;
    if (act === "remove") items = items.filter((x) => x.uid !== it.uid);
    else if (act === "edit") { openEditor(b.dataset.id); return; }
    else if (act === "print") { printForms(it.uid); return; }
    else if (act === "sp" && it.sp[i]) it.sp[i].on = !it.sp[i].on;
    else if (act === "alt" && it.alt[i]) it.alt[i].on = !it.alt[i].on;
    else if (act === "ex" && it.ex[i]) it.ex[i].on = !it.ex[i].on;
    else if (act === "ready") { if (!checkConsentSource() || it.chk.some(c => c.st === "open")) return; it.ready = { at: new Date().toISOString(), h: fingerprint(it) }; setStatus("cfStatus", `Marked ready to sign: version ref ${it.ready.h}. Any later edit will ask you to mark it again and reissue it.`); }
    else if (act === "unready") it.ready = null;
    else if (act === "back") { if (!it.back.includes(b.dataset.id)) it.back.push(b.dataset.id); }
    else if (act === "unback") it.back = [];
    else if (act === "chk-add" && it.chk[i]) { it.sp.push({ t: it.chk[i].a, q: it.chk[i].q, on: true, src: "you" }); it.chk[i].st = "added"; }
    else if (act === "chk-no" && it.chk[i]) it.chk[i].st = "dismissed";
    else if (act === "sp-new") {
      it.sp.push({ t: "", q: "", on: true, src: "you" }); saveItems(); renderDocs();
      const card = $("cfDocs").querySelector(`.cform[data-uid="${it.uid}"]`), li = card && card.querySelector(`[data-sp="${it.sp.length - 1}"]`);
      if (li) { li.focus(); li.scrollIntoView({ behavior: "smooth", block: "center" }); }
      return;
    } else return;
    saveItems(); renderDocs();
  });

  // ---------- output: copy, print, PDF
  function formText(it) {
    const P = pointsOf(it); if (!P) return "";
    const T = (a) => a.map((x) => x.text);
    const sec = (h, arr) => (arr.length ? [`${h.toUpperCase()}`, ...arr.map((x) => `- ${x}`), ""] : []);
    return [
      ...(hasLetterhead() ? [profile.letterAddress, profile.letterHeader, ""] : [profile.practice || "", ""]).filter((x, i, a) => x || (i && a[i - 1])),
      `CONSENT FOR TREATMENT: ${P.title.toUpperCase()}`, "",
      "Patient name: ______________________   Date of birth: ____________",
      `Tooth or area: ${it.area || "____________"}   Estimated fee: ${it.fee || "£________"}`,
      `Proposed treatment: ${it.treatment.replace(/\n+/g, "; ") || "______________________"}`, "",
      "WHAT THE TREATMENT INVOLVES", P.what, "",
      ...sec(DISC_H, [...P.sp.map((p) => p.t), ...P.alt.map((p) => p.t)]),
      otherHead(P).toUpperCase(), otherIntro(P), "",
      ...OTHER_SUBS.flatMap(([k, h]) => (P.out[k].length ? [h + ":", ...T(P.out[k]).map((x) => `- ${x}`), ""] : [])),
      "PATIENT'S AGREEMENT", ...DECL(P).map((x) => `- ${x}`),
      "I agree to the treatment described above.", "",
      "Patient (or parent or guardian) signature: ______________________   Date: ____________", "",
      "CLINICIAN'S STATEMENT",
      CLIN,
      `Clinician: ${profile.name || "______________________"}${profile.gdc ? ` (GDC ${profile.gdc})` : ""}   Signature: ______________________   Date: ____________`,
      "", versionLine(it),
      ...(profile.letterFooter ? ["", profile.letterFooter] : []),
    ].join("\n");
  }
  $("cfCopy").addEventListener("click", () => checkConsentSource() && copyText(plainChars(items.map(formText).join("\n\n\n")), "cfStatus", "cfFallback", "Copied as plain text, ready to paste into your practice system's consent template." + draftNote()));
  // Print all forms, or just one (uid). Only the chosen form(s) reach the printer; the review panels never print.
  function printForms(uid) {
    if (!checkConsentSource()) return;
    const B = document.body, card = uid ? $("cfDocs").querySelector(`.cform[data-uid="${uid}"]`) : null;
    if (uid && !card) return;
    B.classList.add("printing-consent"); if (card) { B.classList.add("printing-one"); card.classList.add("cf-sel"); }
    const done = () => { B.classList.remove("printing-consent", "printing-one"); if (card) card.classList.remove("cf-sel"); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    try { window.print(); } catch (e) { done(); setStatus("cfStatus", "Printing isn't available in this view. Use Download PDF instead.", true); }
    setTimeout(done, 1500);
  }
  // Forms go to the patient only once checked: printing or saving a draft still works, but says so.
  const draftNote = () => { const n = items.filter((x) => readyState(x) !== "ready").length; return n ? ` ${n} ${n === 1 ? "form isn't" : "forms aren't"} marked ready to sign yet, so ${n === 1 ? "it shows" : "they show"} "Draft".` : ""; };
  $("cfPrint").addEventListener("click", () => { printForms(null); const d = draftNote(); if (d) setStatus("cfStatus", d.trim(), true); });
  $("cfPdf").addEventListener("click", async () => {
    if (!items.length || !downloads || !checkConsentSource()) return;
    const sourceNote = note, sourceForms = JSON.stringify(items);
    setStatus("cfStatus", spin("Making the PDF…"), false, true);
    try {
      const JsPDF = await loadJsPdf();
      const doc = new JsPDF({ unit: "mm", format: "a4" });
      const M = 18, W = 210 - 2 * M, H = 297, BRAND = [11, 47, 102], MUTED = [86, 103, 127], INK = [29, 31, 42];
      let y = M;
      doc.setFontSize(8); const foot = profile.letterFooter ? doc.splitTextToSize(pdfSafe(profile.letterFooter), W) : null;
      const bottom = H - M - (foot ? foot.length * 3.6 + 6 : 6);
      const font = (size, style, color) => { doc.setFont("helvetica", style || "normal"); doc.setFontSize(size); doc.setTextColor(...(color || INK)); };
      const ensure = (h) => { if (y + h > bottom) { doc.addPage(); y = M; } };
      const para = (text, size, style, color, gap, indent) => {
        font(size, style, color); const ls = doc.splitTextToSize(pdfSafe(text), W - (indent || 0));
        ls.forEach((l) => { ensure(size * 0.45); doc.text(l, M + (indent || 0), y); y += size * 0.45; }); y += gap == null ? 2 : gap;
      };
      const bullets = (arr) => arr.forEach((x) => { font(10); const ls = doc.splitTextToSize(pdfSafe(x), W - 5); ensure(ls.length * 4.5); doc.text("•", M + 1, y); ls.forEach((l) => { doc.text(l, M + 5, y); y += 4.5; }); y += 0.8; });
      const head = (t) => { ensure(14); y += 1.5; para(t, 11.5, "bold", BRAND, 1.2); };
      const blank = (label, x, w, yy) => { doc.setDrawColor(150, 160, 175); doc.line(x, yy, x + w, yy); font(8.5, "normal", MUTED); doc.text(label, x, yy + 3.8); };
      let logo = null;
      if (profile.logo) logo = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = profile.logo; });
      const letterhead = () => {
        if (!hasLetterhead()) { para(profile.practice || "", 12, "bold", BRAND, 4); return; }
        const pos = profile.logoPos, top = y; let lw = 0, lh = 0;
        if (logo) { const r = logo.naturalHeight / logo.naturalWidth; lw = 46; lh = lw * r; if (lh > 22) { lh = 22; lw = lh / r; } }
        const addr = profile.letterAddress ? profile.letterAddress.split("\n").map((l) => l.trim()).filter(Boolean) : [];
        font(8.5, "normal", MUTED); const hdr = profile.letterHeader ? doc.splitTextToSize(pdfSafe(profile.letterHeader), pos === "center" ? W : W - lw - 8) : [];
        const fmt = profile.logo && profile.logo.includes("image/png") ? "PNG" : "JPEG";
        if (pos === "center") {
          if (lw) doc.addImage(profile.logo, fmt, M + (W - lw) / 2, top, lw, lh);
          let ty = top + (lw ? lh + 5 : 3);
          font(9, "normal", [61, 77, 99]); addr.forEach((l) => { doc.text(pdfSafe(l), M + W / 2, ty, { align: "center" }); ty += 4; });
          font(8.5, "normal", MUTED); hdr.forEach((l) => { doc.text(l, M + W / 2, ty, { align: "center" }); ty += 4; });
          y = ty;
        } else {
          if (lw) doc.addImage(profile.logo, fmt, pos === "left" ? M : M + W - lw, top, lw, lh);
          let ty = top + 3; const right = pos === "left", tx = right ? M + W : M, opt = right ? { align: "right" } : {};
          font(9, "normal", [61, 77, 99]); addr.forEach((l) => { doc.text(pdfSafe(l), tx, ty, opt); ty += 4; });
          font(8.5, "normal", MUTED); hdr.forEach((l) => { doc.text(l, tx, ty, opt); ty += 4; });
          y = Math.max(top + lh, ty - 4 + 2) + 2;
        }
        doc.setDrawColor(214, 222, 233); doc.line(M, y + 1, M + W, y + 1); y += 7;
      };
      items.forEach((it, n) => {
        const P = pointsOf(it); if (!P) return;
        const T = (a) => a.map((x) => x.text);
        if (n) { doc.addPage(); y = M; }
        letterhead();
        para(`Consent for treatment: ${P.title}`, 15, "bold", BRAND, 4);
        ensure(30);
        blank("Patient name", M, W * 0.62, y + 6); blank("Date of birth", M + W * 0.68, W * 0.32, y + 6); y += 17;
        font(10, "bold"); doc.text("Tooth or area:", M, y); font(10); doc.text(doc.splitTextToSize(pdfSafe(it.area || "______________"), W * 0.55 - 30)[0], M + 27, y);
        font(10, "bold"); doc.text("Estimated fee:", M + W * 0.55, y); font(10); doc.text(pdfSafe(it.fee || "£__________"), M + W * 0.55 + 27, y); y += 6;
        font(10, "bold"); doc.text("Proposed treatment:", M, y); y += 4.8;
        para(it.treatment.replace(/\n+/g, "; ") || "________________________________________________", 10, "normal", INK, 3);
        head("What the treatment involves"); para(P.what, 10, "normal", INK, 2);
        if (P.disc) { head(DISC_H); bullets([...P.sp.map((p) => p.t), ...P.alt.map((p) => p.t)]); }
        head(otherHead(P)); para(otherIntro(P), 9.5, "italic", MUTED, 2);
        OTHER_SUBS.forEach(([k, h]) => { if (!P.out[k].length) return; ensure(10); para(h, 10.5, "bold", INK, 1); bullets(T(P.out[k])); });
        ensure(62); head("Patient's agreement");
        bullets(DECL(P));
        para("I agree to the treatment described above.", 10, "bold", INK, 9);
        blank("Patient (or parent or guardian) signature", M, W * 0.62, y); blank("Date", M + W * 0.68, W * 0.32, y); y += 11;
        ensure(30); head("Clinician's statement");
        para(CLIN, 10, "normal", INK, 9);
        if (profile.name) { font(10); doc.text(pdfSafe(profile.name + (profile.gdc ? ` (GDC ${profile.gdc})` : "")), M, y - 1.5); }
        blank("Clinician", M, W * 0.36, y); blank("Signature", M + W * 0.4, W * 0.34, y); blank("Date", M + W * 0.78, W * 0.22, y); y += 10;
        para(versionLine(it), 8.5, readyState(it) === "ready" ? "normal" : "bold", readyState(it) === "ready" ? MUTED : [161, 92, 0], 2);
      });
      const pages = doc.getNumberOfPages();
      for (let i = 1; i <= pages; i++) {
        doc.setPage(i); font(8, "normal", MUTED);
        if (foot) { const fy = H - 9 - (foot.length - 1) * 3.6; doc.setDrawColor(214, 222, 233); doc.line(M, fy - 4.5, M + W, fy - 4.5); foot.forEach((l, k) => doc.text(l, M + W / 2, fy + k * 3.6, { align: "center" })); }
        doc.text(`Page ${i} of ${pages}`, M + W, H - 4, { align: "right" });
      }
      if (note !== sourceNote || !checkConsentSource() || sourceForms !== JSON.stringify(items)) return;
      await downloads.save({ filename: `consent-forms-${$("aDate").value || "today"}.pdf`, data: doc.output("blob") });
      setStatus("cfStatus", "PDF saved." + draftNote(), !!draftNote());
    } catch (e) {
      const code = e && e.code; console.error("consent pdf", e);
      setStatus("cfStatus", code === "declined" ? "Download cancelled." : "Couldn't make the PDF. Try Print, or Copy text.", code !== "declined");
    }
  });

  // ---------- the library and editor
  function renderLib() {
    const fs = forms().sort((a, b) => a.title.localeCompare(b.title));
    $("cfLibCount").textContent = `${fs.length} forms${mine.length ? ` · ${mine.length} yours` : ""}`;
    $("cfLib").innerHTML = fs.map((f) => `<div class="mytpl"><div><div class="st">${esc(f.title)} ${f.custom ? `<span class="pill ok" style="font-size:11px">Your version</span>` : ""}</div><div class="sm">${esc((f.benefits || []).length + (f.common || []).length + (f.rare || []).length)} points · ${esc(f.la ? "includes local anaesthetic risks" : "no local anaesthetic")}</div></div>
      <div class="tools"><button type="button" class="btn small" data-lib="add" data-id="${esc(f.id)}">Add to appointment</button><button type="button" class="btn small" data-lib="edit" data-id="${esc(f.id)}">Edit</button></div></div>`).join("");
  }
  $("cfLib").addEventListener("click", (e) => {
    const b = e.target.closest("[data-lib]"); if (!b) return;
    if (b.dataset.lib === "edit") openEditor(b.dataset.id);
    if (b.dataset.lib === "add") { if (!items.some((x) => x.formId === b.dataset.id)) { items.push(cleanItem({ uid: uidOf(), formId: b.dataset.id })); saveItems(); } renderDocs(); $("cfDocs").scrollIntoView({ behavior: "smooth", block: "start" }); }
  });
  function openEditor(id) {
    const f = id ? formById(id) : null;
    editing = f ? { id: f.id, ownId: f.ownId || null, baseId: f.std ? f.std.id : (f.baseId || ""), std: !!f.std } : { id: null, ownId: null, baseId: "", std: false };
    const src = f || { title: "", keywords: "", la: true, what: "", benefits: [], common: [], rare: [], alternatives: [] };
    $("cfeTitle").value = src.title; $("cfeKeywords").value = src.keywords || ""; $("cfeLa").checked = !!src.la; $("cfeWhat").value = src.what;
    ["benefits", "common", "rare", "alternatives"].forEach((k) => { $("cfe_" + k).value = (src[k] || []).join("\n"); });
    $("cfEditorTitle").textContent = f ? `Edit: ${f.title}` : "New consent form";
    $("cfeDelete").hidden = !(f && f.ownId); $("cfeDelete").textContent = f && f.std ? "Go back to the standard form" : "Delete form";
    $("cfeKwHint").textContent = f && f.std ? "Treatment plan items are matched to this form automatically. Add extra words here if your plans use other names." : "Words or phrases, separated by commas, that link a treatment plan item to this form, e.g. \"apicectomy, root-end surgery\".";
    setStatus("cfeStatus", "");
    $("cfLibBox").open = true; $("cfEditor").hidden = false; $("cfEditor").scrollIntoView({ behavior: "smooth", block: "start" }); $("cfeTitle").focus({ preventScroll: true });
    document.querySelectorAll("#cfEditor textarea").forEach(autoGrow);
  }
  $("cfNew").addEventListener("click", () => openEditor(null));
  $("cfeCancel").addEventListener("click", () => { editing = null; $("cfEditor").hidden = true; });
  $("cfEditor").addEventListener("input", (e) => { if (e.target.tagName === "TEXTAREA") autoGrow(e.target); });
  $("cfeSave").addEventListener("click", () => {
    if (!editing) return;
    const title = $("cfeTitle").value.trim();
    if (!title) { setStatus("cfeStatus", "Give the form a title.", true); return; }
    const rec = { id: editing.ownId || ("m" + uidOf()), baseId: editing.std ? editing.id : "", title, keywords: $("cfeKeywords").value.trim(), la: $("cfeLa").checked, what: $("cfeWhat").value.trim(),
      benefits: lines($("cfe_benefits").value), common: lines($("cfe_common").value), rare: lines($("cfe_rare").value), alternatives: lines($("cfe_alternatives").value) };
    mine = cleanMine([...mine.filter((m) => m.id !== rec.id), rec]);
    persist(); editing = null; $("cfEditor").hidden = true; renderAll();
    setStatus("cfStatus", `Saved "${title}" as your version. It is used for every appointment from now on.`);
  });
  $("cfeDelete").addEventListener("click", () => {
    if (!editing || !editing.ownId) return;
    const b = $("cfeDelete");
    if (b.dataset.confirm !== "1") { b.dataset.confirm = "1"; const t = b.textContent; b.textContent = "Press again to confirm"; setTimeout(() => { b.dataset.confirm = ""; b.textContent = t; }, 4000); return; }
    b.dataset.confirm = "";
    const wasStd = editing.std, id = editing.id;
    mine = mine.filter((m) => m.id !== editing.ownId); persist();
    if (!wasStd) { items = items.filter((x) => x.formId !== id); saveItems(); }
    editing = null; $("cfEditor").hidden = true; renderAll();
    setStatus("cfStatus", wasStd ? "Back to the standard form." : "Form deleted.");
  });

  $("tab-consent").addEventListener("click", () => { if (!items.length && note && !note.isExample) { build("Nothing in the treatment plan needs a consent form. Add one below if needed."); return; } renderAll(); });
  window.consentRender = renderAll;
  window.__consentTest = { buildPrompt, pointsOf, cleanItem, titleOf, fingerprint, readyState, formText, get items() { return items; }, set items(v) { items = v; } };
  renderAll();
})();
