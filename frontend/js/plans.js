// ================= Plans: Free, Premium and Elite, plus Hygiene and group pricing =================
// 25 Nov 2026: Premium carries fair-use limits (150 recording hours, 80 letters, 40 personalised consent forms
// a month) because an uncapped heavy user costs £28 a month to run against £49. The recording allowances are
// enforced here but no longer printed on the plan cards: they are set out in the fair use policy (clause 7 of
// the terms), which every clinician accepts at sign-up. Letter and consent-form allowances stay on the cards. Elite has no monthly limits and
// takes the features that cost the most to run or feel the most premium: the fastest notes, the second check on
// every note, photos in letters, automatic Rate my consultation, the monthly coaching report, and translation.
// "Your questions answered" in letters was removed altogether on 25 Nov 2026.
// Essential (£29) removed. The ladder is Free -> Premium (£49) -> Elite (£89), with Hygiene (£25)
// in its own section for hygienists and therapists. Anyone whose saved plan was "economy" (Essential) is read
// as Premium. Annual billing (12 months for the price of 10) is now the cheaper route that Essential used to be.
// Free is metered in recording hours, not consultations, because dental appointments vary from 10 to 60 minutes.
// 25 Nov 2026: the allowance is one hour a DAY, not a month. A private associate records 27-33 hours a month on
// examinations and consultations alone, so a 10-hour month covered about a third of them and then left the
// clinician with nothing for three weeks, which is how a free user goes dormant and churns. An hour a day keeps
// the habit, is felt every day (which is when £49 for unlimited makes sense), and costs at most about £3 a month
// per free user at roughly 14p a recording hour.
// Free includes clinical notes and nothing else, with two tastes of Premium: a week of Premium when the account
// is created, and one 24-hour Premium unlock a month after that. There is no separate free trial any more;
// "try dentomic for free" is the free plan itself.
// Therapists are shown both the Hygiene plan and the dentist plans, and are pointed to Premium when they carry
// out restorative and paediatric treatment (consent forms and prescribing are Premium).
// One table says what each plan includes. Features outside the plan are shown with a small plan label and,
// when pressed, explain which plans include them. Monthly allowances (consultations, letters) are counted
// here in the browser for the trial site; on the AWS version the server counts them and sends the plan in
// GET /account ({ plan: "premium", ... }), which takes priority over anything stored on this device.
// The test account (test profile) can switch plan from Account to try each one.
(function () {
  const INF = Infinity;
  // Transcription (21 Nov 2026): every plan uses Speechmatics Batch Melia 1 in chunks sent while recording
  // (js/transcribe.js, aws/). Plans with "live" (Premium, Elite) cut a chunk every 8-20 seconds, so the transcript
  // is ready a few seconds after Stop; Free and Hygiene cut every 5 minutes, so the last part is transcribed after
  // Stop. Same price per minute: about 3.4p per 20-minute consultation at list price ($0.129 an hour), against
  // 11.5p for real-time. Perio voice charting is the only thing that uses real-time, and the live stream starts
  // and stops with the charting mode rather than running for the whole appointment: that is worth about £3.70 a
  // month per hygienist. "Unlimited" means a server-side fair-use limit of about 600 consultations a month.
  // mins = the monthly recording allowance in minutes; minsDay = the daily one (INF where unlimited).
  const PLANS = {
    free: {
      name: "Free", price: 0, mins: INF, minsDay: 60, consults: INF, letters: 0,
      blurb: "AI clinical notes, free for ever, for your examinations and consultations.",
      feats: [],
      list: ["AI clinical notes for every appointment type", "Enough recording every day for your examinations and consultations", "Copy notes straight into your practice software", "Unlock everything in Premium for 24 hours, once a month", "Notes kept for up to 2 days"],
    },
    hygienist: {
      name: "Hygiene", price: 25, mins: 4800, consults: INF, letters: 0, hyg: true,
      blurb: "Made for hygienists and therapists: notes, perio charting and classification.",
      feats: ["perio", "perioVoice"],
      list: ["AI clinical notes, with the hygiene and perio templates", "Perio chart, with voice charting", "Perio diagnosis and BSP classification", "Copy notes straight into your practice software"],
    },
    premium: {
      name: "Premium", price: 49, mins: 9000, consults: INF, letters: 80, consents: 40, popular: true,
      blurb: "Everything a busy associate needs for a full book.",
      feats: ["analyse", "letters", "perio", "perioVoice", "consent", "consentPers", "rx", "rate", "myTemplates", "prioritise", "live"],
      list: ["Recording and notes for a full book, under our fair use policy", "Fast notes: a few seconds after Stop", "80 patient letters a month", "Analyse note, with the GDC and CQC criteria", "Standard and personalised consent forms, 40 personalised a month", "Perio chart and voice charting", "Medicines finder", "Rate my consultation, whenever you ask for it", "Prioritise my treatment plan", "Your own templates"],
    },
    elite: {
      name: "Elite", price: 89, mins: INF, consults: INF, letters: INF, consents: INF,
      blurb: "The fastest notes, the best letters, and your month reviewed for CPD.",
      feats: ["analyse", "letters", "photos", "perio", "perioVoice", "consent", "consentPers", "rx", "rate", "rateAuto", "myTemplates", "translate", "best", "style", "prioritise", "live", "fastest", "coach", "noteCheck"],
      list: ["Everything in Premium, with no monthly limits", "Fastest notes: the transcript keeps up with you, so the note is drafted the moment you press Stop", "Every note checked a second time before you see it", "Photos in patient letters, captioned for the patient", "Rate my consultation on every consultation, automatically", "A monthly coaching report you can keep as CPD evidence", "Learns your writing style from your edits, so notes come out the way you write", "Our highest-quality letters, written and checked twice", "Letters and consent forms in the patient's language"],
    },
  };
  const ORDER = ["free", "hygienist", "premium", "elite"]; // every plan, cheapest first (for gating)
  const DENT = ["free", "premium", "elite"], HYG_PLANS = ["hygienist"];
  const HYG_ROLES = ["hygienist"], THER_ROLES = ["therapist", "hyg_ther"], THER_PLANS = ["premium"];
  const GONE = { economy: "premium" }; // Essential was removed on 25 Nov 2026
  const isHygRole = () => typeof profile !== "undefined" && profile && HYG_ROLES.includes(profile.role);
  const isTherRole = () => typeof profile !== "undefined" && profile && THER_ROLES.includes(profile.role);
  // The plans a clinician is shown: hygienists and therapists see the Hygiene plan as well as the dentist plans.
  const forRole = () => (isHygRole() || isTherRole() ? [...HYG_PLANS, ...DENT] : DENT);
  const ANNUAL_MONTHS = 10; // annual billing: 12 months for the price of 10
  const annual = (P) => P.price * ANNUAL_MONTHS;
  // Dental groups: Premium for every clinician at a per-clinician rate by group size, plus the corporate
  // dashboard (group templates, clinician audit, reports). Indicative until pricing is confirmed.
  const GROUP_TIERS = [[10, 24, 44], [25, 49, 41], [50, Infinity, 39]], GROUP_DASHBOARD = 199;
  window.DENTOMIC_PLAN_ORDER = { dentists: DENT, hygiene: HYG_PLANS, therapy: THER_PLANS, annualMonths: ANNUAL_MONTHS, groupTiers: GROUP_TIERS, groupDashboard: GROUP_DASHBOARD };
  const FEAT_NAMES = {
    analyse: "Analyse note", letters: "Patient letters", photos: "Photos in patient letters",
    rateAuto: "Rate my consultation on every consultation", coach: "The monthly coaching report", noteCheck: "The second check on every note",
    fastest: "The fastest notes", rx: "The medicines finder",
    perio: "The perio chart", perioVoice: "Perio voice charting", consent: "Consent forms", consentPers: "Personalised consent forms",
    rate: "Rate my consultation", myTemplates: "Your own templates", translate: "Letters and consent forms in the patient's language", style: "Learning your writing style", prioritise: "Prioritise my treatment plan", live: "Fast transcription (notes seconds after Stop)",
  };
  window.DENTOMIC_PLANS = PLANS;

  // ---------- which plan is this clinician on?
  const isTest = () => !!(window.isTestProfile && isTestProfile());
  const live = (id) => (GONE[id] && PLANS[GONE[id]] ? GONE[id] : PLANS[id] ? id : "");
  function planId() {
    const server = typeof acctView !== "undefined" && acctView && !acctView.preview ? live(acctView.plan) : "";
    if (server) return server;
    const p = typeof profile !== "undefined" && profile ? live(profile.plan) : "";
    return p || "elite"; // the trial site has run as the full version until now
  }
  const plan = () => PLANS[planId()];
  // ---------- the two tastes of Premium on Free: a week at sign-up, then one 24-hour unlock a month.
  const WEEK_MS = 7 * 86400000, UNLOCK_MS = 86400000;
  const getNum = (k) => { try { return +localStorage.getItem(k) || 0; } catch (e) { return 0; } };
  const setNum = (k, v) => { try { localStorage.setItem(k, String(v)); } catch (e) {} };
  function tasteStart() { let t = getNum("dn_premium_week"); if (!t) { t = Date.now(); setNum("dn_premium_week", t); } return t; }
  const tasteLeft = () => Math.max(0, tasteStart() + WEEK_MS - Date.now());
  const unlockAt = () => getNum("dn_unlock_at");
  const unlockLeft = () => Math.max(0, unlockAt() + UNLOCK_MS - Date.now());
  const unlockMonth = () => { try { return localStorage.getItem("dn_unlock_month") || ""; } catch (e) { return ""; } };
  const unlockAvailable = () => unlockMonth() !== monthKey();
  // Free accounts get Premium's features while a taste is running. Paid plans are unaffected.
  const boosted = () => planId() === "free" && (tasteLeft() > 0 || unlockLeft() > 0);
  window.planBoosted = boosted;
  const can = (f) => plan().feats.includes(f) || (boosted() && PLANS.premium.feats.includes(f));
  const plansWith = (f) => forRole().filter((id) => PLANS[id].feats.includes(f)).map((id) => PLANS[id].name);
  window.planId = planId; window.planCan = can;
  // Elite: Opus writes and reviews the patient letter. Everything else keeps the models set in app.js.
  window.planModel = () => null; // server chooses model

  // ---------- monthly allowances (the server counts these on the live site)
  const monthKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
  const dayKey = () => { const d = new Date(); return `${monthKey()}-${String(d.getDate()).padStart(2, "0")}`; };
  function usage() {
    let u = null; try { u = JSON.parse(localStorage.getItem("dn_usage") || "null"); } catch (e) {}
    if (!u || u.month !== monthKey()) u = { month: monthKey(), consults: 0, letters: 0, consents: 0, mins: 0, day: dayKey(), dayMins: 0 };
    if (typeof u.mins !== "number") u.mins = 0;
    if (typeof u.consents !== "number") u.consents = 0;
    if (u.day !== dayKey()) { u.day = dayKey(); u.dayMins = 0; }   // the daily hour starts again each morning
    if (typeof u.dayMins !== "number") u.dayMins = 0;
    return u;
  }
  const saveUsage = (u) => { try { localStorage.setItem("dn_usage", JSON.stringify(u)); } catch (e) {} };
  const resetDay = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() + 1, 1).toLocaleDateString("en-GB", { day: "numeric", month: "long" }); };
  // How long this appointment was. The recorder knows (js/app.js recElapsed); a pasted transcript is estimated
  // at 130 words a minute, so typed-up appointments still count against an hours allowance.
  function lastMinutes() {
    const ms = typeof recElapsed === "function" ? recElapsed() : 0;
    if (ms > 1000) return Math.max(1, Math.round(ms / 60000));
    const t = $("transcript"); const w = t && t.value ? t.value.trim().split(/\s+/).length : 0;
    return w ? Math.max(1, Math.round(w / 130)) : 0;
  }
  window.planUsed = (kind) => {
    const u = usage(); u[kind] = (u[kind] || 0) + 1;
    if (kind === "consults") { const m = lastMinutes(); u.mins = (u.mins || 0) + m; u.dayMins = (u.dayMins || 0) + m; }
    saveUsage(u); renderUsage();
  };
  const fmtHrs = (m) => { const h = Math.floor(m / 60), r = Math.round(m % 60); return h ? `${h} h${r ? ` ${r} min` : ""}` : `${r} min`; };

  // planAllows: the same question as planGate, with no window shown. For code that asks quietly first.
  window.planAllows = function (what) {
    const P = plan(), u = usage();
    if (!can(what)) return false;
    if (what === "letters" && u.letters >= P.letters) return false;
    if (what === "consentPers" && typeof P.consents === "number" && (u.consents || 0) >= P.consents) return false;
    return true;
  };

  // planGate: true when the plan allows it now; otherwise explains and returns false.
  window.planGate = function (what) {
    const P = plan(), u = usage();
    if (what === "consults") {
      if (boosted()) return true; // a Premium week or a 24-hour unlock is running
      const cap = typeof P.mins === "number" ? P.mins : INF, capDay = typeof P.minsDay === "number" ? P.minsDay : INF;
      if (u.dayMins < capDay && u.mins < cap && u.consults < P.consults) return true;
      if (u.dayMins >= capDay) explain(`You've used today's ${fmtHrs(capDay)} of recording on the ${P.name} plan.`,
        `Your next hour starts tomorrow morning. Premium records as much as you like at £49 a clinician a month + VAT, or £490 a year, and you can unlock everything in Premium for 24 hours once a month.`);
      else if (u.mins >= cap) explain(`You've used all ${fmtHrs(cap)} of recording on the ${P.name} plan this month.`,
        `Your allowance starts again on ${resetDay()}. Premium is unlimited (fair use).`);
      else explain(`You've used all ${P.consults} consultations on the ${P.name} plan this month.`, `Your allowance starts again on ${resetDay()}. Upgrade to keep drafting notes now.`);
      return false;
    }
    if (!can(what)) { explainFeat(what); return false; }
    if (what === "letters" && u.letters >= P.letters) {
      explain(`You've written all ${P.letters} patient letters on the ${P.name} plan this month.`, `More letters on ${resetDay()}. Elite has no monthly limit.`);
      return false;
    }
    if (what === "consentPers" && typeof P.consents === "number" && (u.consents || 0) >= P.consents) {
      explain(`You've personalised all ${P.consents} consent forms on the ${P.name} plan this month.`, `More on ${resetDay()}. Standard consent forms carry on as normal, and Elite has no monthly limit.`);
      return false;
    }
    return true;
  };

  // ---------- the "not on your plan" window
  const dlg = document.createElement("div");
  dlg.className = "overlay"; dlg.id = "planOverlay"; dlg.hidden = true;
  dlg.innerHTML = `<div class="dlg pl-dlg" role="dialog" aria-modal="true" aria-labelledby="plTitle">
    <h3 id="plTitle"></h3><div class="hint" id="plText"></div>
    <div class="actions"><button type="button" class="btn primary" id="plSee">See plans</button><button type="button" class="btn" id="plClose">Close</button></div></div>`;
  document.body.appendChild(dlg);
  function explain(title, text) {
    $("plTitle").textContent = title; $("plText").textContent = text;
    $("plSee").textContent = isTest() ? "Switch plan (test account)" : "See plans";
    dlg.hidden = false; $("plSee").focus();
  }
  function explainFeat(f) {
    const on = plansWith(f);
    explain(`${FEAT_NAMES[f] || "This feature"} ${/s$/.test(FEAT_NAMES[f] || "") && !/^The /.test(FEAT_NAMES[f] || "") ? "aren't" : "isn't"} on the ${plan().name} plan`,
      `Included in ${on.length > 1 ? on.slice(0, -1).join(", ") + " and " + on[on.length - 1] : on[0]}.`);
  }
  $("plClose").addEventListener("click", () => { dlg.hidden = true; });
  $("plSee").addEventListener("click", () => { dlg.hidden = true; if (typeof openAccount === "function") openAccount(); });
  dlg.addEventListener("keydown", (e) => { if (e.key === "Escape") dlg.hidden = true; });
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.hidden = true; });

  // ---------- locking what the plan doesn't include
  const GATES = [
    ["#tab-summary, #toSummary, #genSummary", "letters"],
    ["#checkNote", "analyse"],
    ["#rateNote, #rateHead", "rate"],
    ["#tpPrioritise, #tpRun, #tab-tp", "prioritise"],
    ["#tab-perio", "perio"],
    ["#pcLiveStart", "perioVoice"],
    ["#tab-rx", "rx"],
    ["#tab-consent, #toConsent, #cfNew", "consent"],
    ["#cfPersonalise", "consentPers"],
    ["#drop", "photos"],
    ["#trUpdate", "translate"],
    ['#tplOverlay [data-seg="mine"], #tplOverlay [data-seg="sops"]', "myTemplates"],
  ];
  const minPlan = (f) => { const id = forRole().slice().sort((a, b) => PLANS[a].price - PLANS[b].price).find((x) => PLANS[x].feats.includes(f)); return id ? PLANS[id].name : ""; };
  const TAB_FEAT = { summary: "letters", perio: "perio", tp: "prioritise", rx: "rx", consent: "consent" };
  const RET_MAX = { free: 2 }; // days a plan may keep saved notes for
  function applyRetention() {
    const cap = RET_MAX[planId()];
    ["retention", "prRetention"].forEach((id) => {
      const sel = $(id); if (!sel) return;
      let changed = false;
      Array.from(sel.options).forEach((o) => { const off = !!cap && +o.value > cap; o.disabled = off; o.hidden = off; if (off && sel.value === o.value) changed = true; });
      sel.title = cap ? `Free keeps notes for up to ${cap} days. Premium and Elite keep them for up to 7.` : "";
      if (changed) { sel.value = String(cap); sel.dispatchEvent(new Event("change", { bubbles: true })); if (typeof saveSettings === "function") saveSettings(); }
    });
  }
  function applyPlan() {
    applyRetention();
    GATES.forEach(([sel, f]) => document.querySelectorAll(sel).forEach((el) => {
      const off = !can(f);
      el.classList.toggle("plan-locked", off);
      if (off) { el.dataset.planFeat = f; el.dataset.planNeed = minPlan(f); el.setAttribute("aria-description", `Not on your plan. Included from ${minPlan(f)}.`); }
      else { delete el.dataset.planFeat; delete el.dataset.planNeed; el.removeAttribute("aria-description"); }
    }));
    // Letter options that use more AI
    const lang = $("sLang"); if (lang) { if (!can("translate") && lang.value !== "en") { lang.value = "en"; lang.dispatchEvent(new Event("change")); } lang.disabled = !can("translate"); lang.title = can("translate") ? "" : "Letters and consent forms in the patient's language are on Elite."; }
    // Leave a tab the plan no longer includes.
    const cur = document.querySelector('.tab[aria-selected="true"]');
    if (cur) { const name = cur.id.replace("tab-", ""); if (TAB_FEAT[name] && !can(TAB_FEAT[name]) && typeof showTab === "function") showTab("note"); }
    const corpOn = document.querySelector('#userSwitch [data-view="corp"][aria-pressed="true"]');
    document.body.dataset.plan = planId();
    if (!corpOn && typeof renderAccountChrome === "function" && typeof acctView !== "undefined" && acctView) renderAccountChrome();
    renderUsage();
    if (window.styleRender) styleRender();
  }
  window.applyPlan = applyPlan;
  // Pressing anything locked explains instead (capture phase, so the feature's own handler never runs).
  ["click", "drop"].forEach((ev) => document.addEventListener(ev, (e) => {
    const el = e.target.closest && e.target.closest(".plan-locked");
    if (!el) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (ev === "click") explainFeat(el.dataset.planFeat);
  }, true));
  document.addEventListener("dragover", (e) => { if (e.target.closest && e.target.closest(".plan-locked")) e.preventDefault(); }, true);

  // Tabs reached another way (arrow keys, opening a saved session) fall back to the note.
  if (typeof window.showTab === "function") {
    const show = window.showTab;
    window.showTab = function (name) { if (TAB_FEAT[name] && !can(TAB_FEAT[name])) return show("note"); return show.apply(this, arguments); };
  }
  // AI work that starts by itself only runs when the plan includes it.
  const guard = (fn, f) => { if (typeof window[fn] !== "function") return; const orig = window[fn]; window[fn] = function () { return can(f) ? orig.apply(this, arguments) : undefined; }; };
  guard("rateAuto", "rateAuto"); guard("perioAfterDraft", "perio"); guard("translateLetter", "translate");

  // ---------- Account: the plans, this month's use, and the test account's plan switch
  const card = document.querySelector("#accountOverlay .accard");
  const box = document.createElement("div");
  box.id = "acPlans"; box.className = "acplans";
  card.parentNode.insertBefore(box, card.nextSibling);
  function renderUsage() {
    const el = $("acUsage"); if (!el) return;
    const P = plan(), u = usage(), cap = typeof P.mins === "number" ? P.mins : INF, capDay = typeof P.minsDay === "number" ? P.minsDay : INF;
    const bar = (used, of) => `<div class="ap-bar"><span style="width:${Math.min(100, Math.round((used / of) * 100))}%"></span></div>`;
    const month = `<div class="hint">${fmtHrs(u.mins)} recorded this month, over ${u.consults} ${u.consults === 1 ? "appointment" : "appointments"}.</div>`;
    const hrs = capDay !== INF
      ? `<div><b>${fmtHrs(u.dayMins)}</b> of ${fmtHrs(capDay)} recorded today</div>${bar(u.dayMins, capDay)}${month}`
      : cap === INF
        ? `<div><b>${fmtHrs(u.mins)}</b> recorded this month, over ${u.consults} ${u.consults === 1 ? "appointment" : "appointments"} (unlimited, fair use)</div>`
        : `<div><b>${fmtHrs(u.mins)}</b> of ${fmtHrs(cap)} recorded this month, over ${u.consults} ${u.consults === 1 ? "appointment" : "appointments"}</div>${bar(u.mins, cap)}`;
    const letters = (P.letters === INF ? `<div><b>${u.letters}</b> patient letters (unlimited)</div>` : P.letters ? `<div><b>${u.letters}</b> of ${P.letters} patient letters</div>` : "")
      + (can("consentPers") ? (P.consents === INF ? `<div><b>${u.consents}</b> personalised consent forms (unlimited)</div>` : typeof P.consents === "number" ? `<div><b>${u.consents}</b> of ${P.consents} personalised consent forms</div>` : "") : "");
    let taste = "";
    if (planId() === "free") {
      const tl = tasteLeft(), ul = unlockLeft();
      if (tl > 0) taste = `<div class="ap-taste"><b>Your Premium week is running.</b> Everything in Premium is unlocked for another ${Math.ceil(tl / 86400000)} ${Math.ceil(tl / 86400000) === 1 ? "day" : "days"}, with no daily hour to watch.</div>`;
      else if (ul > 0) taste = `<div class="ap-taste"><b>Premium unlocked.</b> Everything in Premium is yours for another ${Math.max(1, Math.round(ul / 3600000))} ${Math.max(1, Math.round(ul / 3600000)) === 1 ? "hour" : "hours"}, with no daily hour to watch.</div>`;
      else if (unlockAvailable()) taste = `<div class="ap-taste"><b>One Premium unlock a month.</b> Letters, consent forms, Analyse note, Rate my consultation and the perio chart, free for 24 hours.
        <button type="button" class="btn small primary" id="apUnlock">Unlock Premium for 24 hours</button></div>`;
      else taste = `<div class="ap-taste">You've used this month's Premium unlock. The next one is ready on ${esc(resetDay())}.</div>`;
    }
    el.innerHTML = hrs + letters + `<div class="hint">Allowances start again on ${esc(resetDay())}.</div>` + taste;
  }
  let billing = "month";
  const perMonth = (P) => (annual(P) / 12).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const priceHtml = (P) => !P.price ? `£0<span>/month, for ever</span>`
    : billing === "year" ? `£${annual(P).toLocaleString("en-GB")}<span>/year + VAT</span><em class="ap-save">2 months free: £${perMonth(P)} a month</em>`
    : `£${P.price}<span>/month + VAT</span><em class="ap-save">or £${annual(P).toLocaleString("en-GB")} a year: 2 months free, £${perMonth(P)} a month</em>`;
  function cardHtml(id, cur, test) {
    const P = PLANS[id], on = id === cur, rec = isTherRole() && THER_PLANS.includes(id);
    return `<div class="ap-card${on ? " on" : ""}${P.popular || rec ? " pop" : ""}">
      <div class="ap-top"><span class="ap-name">${esc(P.name)}</span>${on ? `<span class="ap-cur">Your plan</span>` : rec ? `<span class="ap-tag">For therapists</span>` : P.popular ? `<span class="ap-tag">Most popular</span>` : ""}</div>
      <div class="ap-price">${priceHtml(P)}</div>
      <div class="ap-blurb">${esc(P.blurb)}</div>
      <ul>${P.list.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
      ${on ? "" : test ? `<button type="button" class="btn small${P.popular ? " primary" : ""}" data-plan-pick="${id}">Switch to ${esc(P.name)}</button>` : `<button type="button" class="btn small" disabled title="Payments open on the live site">Choose ${esc(P.name)}</button>`}
    </div>`;
  }
  function renderPlans() {
    const cur = planId(), test = isTest(), serverPlan = typeof acctView !== "undefined" && acctView && !acctView.preview && acctView.plan, hyg = isHygRole();
    const ther = isTherRole() ? `<div class="hint">For therapists we recommend Premium: it includes the consent forms and dental prescribing you need for restorative and paediatric treatment. The Hygiene plan covers notes and perio charting only.</div>` : "";
    const dentists = `<div class="ap-sec"><h4>${hyg ? "Dentist plans" : "Plans"}</h4>${ther}<div class="ap-grid">${DENT.map((id) => cardHtml(id, cur, test)).join("")}</div></div>`;
    const hygiene = `<div class="ap-sec"><h4>For hygienists and therapists</h4><div class="ap-grid">${HYG_PLANS.map((id) => cardHtml(id, cur, test)).join("")}</div>
      <div class="hint">The Hygiene plan is for clinicians registered with the GDC as a dental hygienist or dental therapist, and is checked against your GDC registration.</div></div>`;
    const groups = `<div class="ap-sec ap-group"><h4>For dental groups</h4>
      <div class="ap-gbody"><div><b>Premium for every clinician</b>, priced by group size:<ul>${GROUP_TIERS.map(([a, b, p]) => `<li>${a}${b === Infinity ? "+" : `–${b}`} clinicians: <b>£${p}</b> per clinician a month + VAT</li>`).join("")}</ul></div>
      <div><b>Corporate dashboard: £${GROUP_DASHBOARD} a month</b> per group: gold-standard group templates, the clinician record-keeping audit, and the exam template and group learning reports, with anonymous figures.</div></div>
      <div class="hint">Indicative. Contact hello@dentomic.co.uk for a quote.</div></div>`;
    box.innerHTML = `
      <div class="ap-usage" id="acUsage"></div>
      ${test ? `<div class="ap-test"><b>Test account.</b> Switch plan to try dentomic as each plan works. Nothing is charged.${serverPlan ? " (This account's plan is set by the server.)" : ""}
        <button type="button" class="btn link" id="apReset">Reset this month's usage</button></div>` : ""}
      <div class="ap-bill seg" role="group" aria-label="Billing"><button type="button" data-bill="month" aria-pressed="${billing === "month"}">Monthly</button><button type="button" data-bill="year" aria-pressed="${billing === "year"}">Annual: 2 months free</button></div>
      ${hyg ? hygiene + dentists : dentists + hygiene}
      ${groups}
      <div class="hint">Prices are per clinician, ex VAT, and still being finalised. There is no free trial to start or cancel: every account begins on Free, with a week of Premium included.</div>`;
    renderUsage();
  }
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-plan-pick]");
    if (b) { setPlan(b.dataset.planPick); return; }
    const bill = e.target.closest("[data-bill]"); if (bill) { billing = bill.dataset.bill; renderPlans(); return; }
    if (e.target.closest("#apUnlock")) {
      if (!unlockAvailable()) return;
      setNum("dn_unlock_at", Date.now());
      try { localStorage.setItem("dn_unlock_month", monthKey()); } catch (err) {}
      applyPlan(); renderPlans();
      setStatus("acStatus", "Premium is unlocked for the next 24 hours. Letters, consent forms, Analyse note, Rate my consultation and the perio chart are all open, and today's hour no longer applies.");
      return;
    }
    if (e.target.closest("#apReset")) {
      saveUsage({ month: monthKey(), consults: 0, letters: 0, consents: 0, mins: 0, day: dayKey(), dayMins: 0 });
      try { localStorage.removeItem("dn_unlock_month"); localStorage.removeItem("dn_unlock_at"); localStorage.removeItem("dn_premium_week"); } catch (err) {}
      applyPlan(); renderPlans(); setStatus("acStatus", "This month's usage, the Premium unlock and the Premium week have all been reset.");
    }
  });
  function setPlan(id) {
    if (!PLANS[id] || typeof profile === "undefined") return;
    profile = cleanProfile({ ...profile, plan: id });
    try { localStorage.setItem("dn_profile", JSON.stringify(profile)); } catch (e) {}
    if (typeof saveSettings === "function") saveSettings();
    applyPlan(); renderPlans();
    setStatus("acStatus", `Now on ${PLANS[id].name}. Locked features show a plan label.`);
  }
  window.planSet = setPlan;
  if (typeof window.renderAccountPanel === "function") {
    const orig = window.renderAccountPanel;
    window.renderAccountPanel = function () { orig.apply(this, arguments); renderPlans(); };
  }
  // The Account chip and plan line name the plan.
  if (typeof window.stateLine === "function") {
    const orig = window.stateLine;
    window.stateLine = function (v) {
      if (v && v.state === "full") { const P = plan(); return { chip: `${P.name} plan`, text: `You're on the ${P.name} plan${P.price ? ` (£${P.price} a month + VAT)` : ""}. ${P.blurb}` }; }
      return orig.apply(this, arguments);
    };
  }
  // Re-apply whenever the profile changes (it carries the plan on the trial site).
  if (typeof window.applyProfile === "function") {
    const orig = window.applyProfile;
    window.applyProfile = function () { const r = orig.apply(this, arguments); applyPlan(); return r; };
  }
  // Tabs and buttons drawn later (the Templates window, the letter tools) pick up the locks too.
  new MutationObserver(() => { clearTimeout(window.__planT); window.__planT = setTimeout(() => GATES.forEach(([sel, f]) => document.querySelectorAll(sel).forEach((el) => { if (!can(f) && !el.classList.contains("plan-locked")) applyPlan(); })), 50); })
    .observe(document.body, { childList: true, subtree: true });
  applyPlan();
})();
