// ================= Public home page (signed out) =================
// Visitors who aren't signed in see a short summary of dentomic and its features, each acting out how it works
// on hover (made-up examples), with plans in a separate window and one tap to start on the free plan.
// 25 Nov 2026: there is no separate free trial. Every call to action is "Try dentomic for free": it opens
// sign-up, the account starts on Free, and the first week has everything in Premium unlocked.
// Signed-in clinicians keep the quiet home page with their greeting (js/layout.js), plus a link to Plans and billing.
// Signing out (your name, top right: js/signin.js) shows this page; "Sign in" brings you back.
(function () {
  const $l = (id) => document.getElementById(id);
  const escL = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const home = $l("homeView"); if (!home) return;
  const isPreview = () => !!(window.dnPreviewOut && dnPreviewOut());
  const ICON = {
    mic: '<path d="M10 2.8a2.6 2.6 0 0 0-2.6 2.6v4.2a2.6 2.6 0 0 0 5.2 0V5.4A2.6 2.6 0 0 0 10 2.8Z M5.2 9.2a4.8 4.8 0 0 0 9.6 0 M10 14v3.2"/>',
    note: '<path d="M5 2.8h7l3 3v11.4H5z M12 2.8v3h3 M7.6 9.4h4.8 M7.6 12.2h4.8 M7.6 15h3"/>',
    paste: '<path d="M7 3.6h6v2.4H7z M5.6 4.8H4.4v12.4h11.2V4.8h-1.2 M7.6 11.4l1.8 1.8 3.4-3.6"/>',
    tpl: '<path d="M3.5 3.5h5.5v5.5H3.5z M11 3.5h5.5v5.5H11z M3.5 11h5.5v5.5H3.5z M11 11h5.5v5.5H11z"/>',
    letter: '<path d="M3 5h14v10H3z M3.4 5.4 10 10.6l6.6-5.2"/>',
    consent: '<path d="M5 2.8h10v14.4H5z M7.4 7h5.2 M7.4 9.8h5.2 M7.4 14.2l1.3-1.6 1.1 1 1.6-2.2 1.2 1.4"/>',
    check: '<path d="M10 2.6 4.2 5v4.4c0 3.6 2.5 6.4 5.8 7.6 3.3-1.2 5.8-4 5.8-7.6V5z M7.4 9.8l1.8 1.8 3.6-3.6"/>',
    star: '<path d="m10 2.8 2.2 4.6 5 .6-3.7 3.4 1 5-4.5-2.5-4.5 2.5 1-5L2.8 8l5-.6z"/>',
    perio: '<path d="M6.2 3.4c-1.8 0-3 1.4-3 3.3 0 1.8.7 2.9 1.1 4.2.4 1.4.6 3.6 1.7 3.6.9 0 1-2.4 2.1-2.4h1.8c1.1 0 1.2 2.4 2.1 2.4 1.1 0 1.3-2.2 1.7-3.6.4-1.3 1.1-2.4 1.1-4.2 0-1.9-1.2-3.3-3-3.3-1.1 0-1.6.6-2.3.6S7.3 3.4 6.2 3.4z M3 17h14"/>',
    lock: '<path d="M5.5 9h9v8h-9z M7.4 9V6.6a2.6 2.6 0 0 1 5.2 0V9"/>',
  };
  const ico = (k) => `<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</g></svg>`;
  const chip = (t, cqc) => `<span class="src${cqc ? " cqc" : ""}">${escL(t)}</span>`;

  // ---------- Feature animations: each card acts out how it works on hover, tap or (touch screens) when scrolled to ----------
  // Every example is made up. At rest a card shows the finished frame; .play replays it from the start.
  const D = (d, extra) => `style="--d:${d}s${extra ? ";" + extra : ""}"`;
  const SAYER = `<span class="st-av"><svg viewBox="0 0 20 20" width="13" height="13" aria-hidden="true"><circle cx="10" cy="7.2" r="3.3" fill="currentColor"/><path d="M3.6 17.4c.6-3.4 3.2-5.2 6.4-5.2s5.8 1.8 6.4 5.2z" fill="currentColor"/></svg></span>`;
  const TICK = `<svg viewBox="0 0 12 12" width="9" height="9" aria-hidden="true"><path d="M2.5 6.2 5 8.6l4.6-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  // The practice's own letterhead, as it appears on every output dentomic drafts: a small logo and
  // the practice line. The examples below each carry it, so the note, the letter and the consent form
  // all look like they came from the same practice.
  const PMARK = `<span class="st-lmark" aria-hidden="true"><svg viewBox="0 0 24 24" width="9" height="9"><path d="M8.2 3.3C5.9 3.3 4.4 5 4.4 7.5c0 2.2.9 3.6 1.4 5.3.5 1.7.7 4.5 2.1 4.5 1.2 0 1.3-3.1 2.7-3.1h2.8c1.4 0 1.5 3.1 2.7 3.1 1.4 0 1.6-2.8 2.1-4.5.5-1.7 1.4-3.1 1.4-5.3 0-2.5-1.5-4.2-3.8-4.2-1.4 0-2 .7-2.8.7s-1.5-.7-2.8-.7z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg></span>`;
  const LHD = (d) => `<div class="st-lhd fd" ${D(d)}>${PMARK}<b>Lindenbrook Dental Practice</b> &#183; 8 Lindenbrook Lane, London W4 9ZZ</div>`;
  const STAGE = {
    note: `<div class="st-say pp" ${D(0)}>${SAYER}<span>“No changes to my medical history. I still smoke about 5 a day.”</span></div>
      <div class="st-sheet np">
        ${LHD(0.45)}
        <div class="rv" ${D(0.6)}><b>Medical history</b> Checked, no changes reported</div>
        <div class="rv" ${D(0.9)}><b>Social history</b> Smoker, about 5 cigarettes a day</div>
      </div>
      <span class="st-chip pp st-br" ${D(1.4)}>Generate clinical notes</span>`,
    letter: `<div class="st-paper np">
        ${LHD(0)}
        <div class="st-date fd" ${D(0.05)}>21 November 2026</div>
        <div class="rv" ${D(0.1)}>Dear Sam,</div>
        <div class="st-blank" aria-hidden="true"></div>
        <div class="st-intro fd" ${D(0.3)}>Thank you for coming in to see me today. I hope you found the consultation helpful. I've set out our findings in this letter to help you make an informed decision about your next steps.</div>
        <i class="st-ln gr" ${D(0.7, "width:94%")}></i>
        <i class="st-ln gr" ${D(0.85, "width:88%")}></i>
        <i class="st-ln gr" ${D(1, "width:62%")}></i>
      </div>
      <span class="st-chip pp st-tr" ${D(2.2)}><svg viewBox="0 0 20 20" width="11" height="11" aria-hidden="true"><path d="M13.5 3.5l3 3L7 16H4v-3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg> Your style</span>`,
    consent: `<div class="st-sheet np st-consent">${LHD(0)}<div class="st-h fd" ${D(0.15)}>Consent: LR8 extraction</div>
      <div class="st-blank" aria-hidden="true"></div>
      <div class="st-sub fd" ${D(0.2)}>Risks we discussed</div>
      <div class="st-ck"><span class="st-box pp" ${D(0.4)}>${TICK}</span><span class="rv" ${D(0.45)}>Pain, swelling and bruising</span></div>
      <div class="st-ck st-hl"><span class="st-box pp" ${D(0.7)}>${TICK}</span><span class="rv" ${D(0.75)}>Inferior dental nerve damage</span><span class="st-chip warn pp" ${D(1)}>lower tooth</span></div>
      <div class="st-blank" aria-hidden="true"></div>
      <div class="st-sub fd" ${D(1.1)}>Additional information to be aware of</div>
      <div class="st-ck"><span class="st-box pp" ${D(1.3)}>${TICK}</span><span class="rv" ${D(1.35)}>Dry socket</span></div>
      <div class="st-ck st-cut"><span class="st-box st-box-off pp" ${D(1.5)}></span><span class="st-cut-t rv" ${D(1.55)}>Risk of oro-antral communication<i class="st-cut-l" ${D(2)}></i></span><span class="st-chip pp" ${D(2.3)}>upper teeth only</span></div>
      <div class="st-blank" aria-hidden="true"></div>
      <div class="st-sign"><svg viewBox="0 0 120 22" width="96" height="18" aria-hidden="true"><path class="dr" ${D(1.8)} pathLength="1" d="M3 15c6-9 9-10 10-6s-3 9 1 8 7-12 10-11-1 9 3 9 6-7 9-7 1 6 4 6 7-4 11-4 8 3 12 2 9-3 14-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg><span>Patient signature</span></div></div>`,
    check: `<div class="st-sheet st-dim np">
        <i class="st-ln" style="width:88%"></i><i class="st-ln" style="width:72%"></i><i class="st-ln" style="width:80%"></i>
        <span class="st-scan" ${D(0.1)}></span>
      </div>
      <div class="st-flag pp" ${D(1.3)}><span>Possible gap: smoking discussed, not in note</span><em>GDC 4.1</em></div>
      <div class="st-flag pp" ${D(1.65)}><span>Possible gap: radiograph grade not found</span><em>IR(ME)R</em></div>`,
    star: `<div class="st-rate">
        <div class="st-ring"><svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="24" fill="none" stroke="var(--line)" stroke-width="6"/><circle class="arc" ${D(0.1)} cx="30" cy="30" r="24" pathLength="100" fill="none" stroke="var(--sage-ink, #3d7558)" stroke-width="6" stroke-linecap="round" stroke-dasharray="86 100" transform="rotate(-90 30 30)"/></svg><b class="pp" ${D(1)}>86</b></div>
        <div class="st-bars">
          <div class="st-band fd" ${D(1.1)}>Very good</div>
          <div><span>Rapport</span><i><u class="gr" ${D(0.3, "width:93%")}></u></i></div>
          <div><span>Listening</span><i><u class="gr" ${D(0.5, "width:87%")}></u></i></div>
          <div><span>Questions</span><i><u class="gr" ${D(0.7, "width:80%")}></u></i></div>
        </div>
      </div>
      <div class="st-tip fd" ${D(1.6)}><b>Try next time:</b> check the patient's understanding before closing.</div>`,
    perio: (() => {
      const cell = (v, d, bleed) => `<span class="pp${v >= 4 ? " deep" : ""}" ${D(d)}>${v}</span>`;
      const tooth = (t, vals, ds, extra = "") => `<div class="st-pt${extra}"><em>${t}</em><div class="st-ps">${vals.map((v, i) => cell(v, ds[i])).join("")}</div></div>`;
      // Scene 1: perio charting by voice. Scene 2 (from 4s): a prescribing search, using the same regimen as js/rx.js
      // (SDCEP, dental abscess with spreading infection): it links to the official sources and gives no doses. The card then settles back on the perio chart.
      return `<div class="st-scn st-scn-a">
        <div class="st-say st-phr">${SAYER}<span class="st-words">
          <i style="--d:0s">“UR8 missing”</i><i style="--d:.8s">“3, 2, 3”</i><i style="--d:1.4s">“4, 5, bleeding, 3”</i><i class="last" style="--d:2.3s">“2, 3, 2”</i></span></div>
        <div class="st-pc">
          <div class="st-pt st-miss"><em>UR8</em><div class="st-ps"><span></span><span></span><span></span><b class="gr" ${D(0.5)}></b></div></div>
          ${tooth("UR7", [3, 2, 3], [0.95, 1.1, 1.25])}
          <div class="st-pt"><em>UR6</em><div class="st-ps"><span class="pp deep" ${D(1.5)}>4</span><span class="pp deep" ${D(1.65)}>5<u class="pp" ${D(1.9)}></u></span><span class="pp" ${D(2.1)}>3</span></div></div>
          ${tooth("UR5", [2, 3, 2], [2.4, 2.55, 2.7])}
        </div>
        <div class="st-foot fd" ${D(2.9)}><u></u>Bleeding &nbsp;·&nbsp; <span class="st-deepkey"></span>4 mm or more</div>
      </div>
      <div class="st-scn st-scn-b">
        <div class="st-rxbar fd" ${D(4.1)}><svg viewBox="0 0 20 20" width="12" height="12" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="8.6" cy="8.6" r="5.2"/><path d="m12.6 12.6 4 4"/></g></svg><span class="st-type" ${D(4.4)}>abscess</span><i class="st-caret"></i><span class="st-age">Adult</span></div>
        <div class="st-sheet st-rxres">
          <div class="st-rxcond rv" ${D(5.3)}>Dental abscess, spreading infection</div>
          <div class="fd" ${D(5.7)}>Open SDCEP guidance ↗</div>
          <div class="fd" ${D(6)}>Open BNF: phenoxymethylpenicillin ↗</div>
        </div>
        <div class="st-rxfoot"><span class="st-chip pp" ${D(6.5)}>Links to official sources · no doses given</span></div>
      </div>`;
    })(),
  };

  // ---------- Plans: the same plans as Account (js/plans.js) ----------
  let billing = "month";
  function plansHtml() {
    const P = window.DENTOMIC_PLANS || {}, O = window.DENTOMIC_PLAN_ORDER || { dentists: Object.keys(P), hygiene: [], annualMonths: 10 };
    const price = (p) => !p.price ? `<b>£0</b><span>/month</span>` : billing === "year" ? `<b>£${(p.price * O.annualMonths).toLocaleString("en-GB")}</b><span>/year + VAT</span>` : `<b>£${p.price}</b><span>/month + VAT</span>`;
    const card = (id) => { const p = P[id]; if (!p) return ""; return `<div class="lp-plan${p.popular ? " pop" : ""}">
      <div class="lp-plan-h"><span>${escL(p.name)}</span>${p.popular ? `<em>Most popular</em>` : ""}</div>
      <div class="lp-price">${price(p)}${billing === "year" && p.price ? `<small>2 months free</small>` : ""}</div>
      <p>${escL(p.blurb)}</p>
      <ul>${p.list.map((x) => `<li>${escL(x)}</li>`).join("")}</ul>
      <button type="button" class="btn${p.popular ? " primary" : ""}" data-lp-plan="${id}">Sign up</button></div>`; };
    const hyg = (O.hygiene || []).map((id) => P[id]).filter(Boolean)[0], hygId = (O.hygiene || [])[0];
    return `<div class="lp-plans">${(O.dentists || []).map(card).join("")}</div>
      ${hyg ? `<div class="lp-hyg"><div><b>Hygienist or therapist?</b> The ${escL(hyg.name)} plan is ${billing === "year" ? `£${(hyg.price * O.annualMonths).toLocaleString("en-GB")} a year` : `£${hyg.price} a month`} + VAT. ${escL(hyg.blurb)}</div><button type="button" class="btn small" data-lp-plan="${hygId}">Sign up</button></div>` : ""}`;
  }
  function renderPlans() {
    const box = $l("lpPlans"); if (box) box.innerHTML = plansHtml();
    document.querySelectorAll("#lpBill [data-bill]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.bill === billing)));
  }

  // ---------- The page ----------
  // Nov 2026 redesign: pastel-blue top bar and footer, the brand and a note writing itself in the hero,
  // the three main outputs as wide alternating rows, then the checks and tools, how it works, and a closing call.
  const feats = [
    ["note", "Draft clinical notes to support your record-keeping", "dentomic drafts a structured note from the conversation, on a template for the appointment type with sections mapped to GDC and CQC record-keeping guidance, or on your own template. It only records what was said, and every note is a draft for you to check, edit and approve before it goes in the record."],
    ["letter", "Patient letters organised in your style", "Drafted from your approved note in dentomic's style or yours, on your practice letterhead, covering the questions the patient asked. Check the teeth, fees and next steps, and approve every letter before it is sent."],
    ["consent", "Consent form drafts", "Benefits and risks for the treatment you recommended, with what was discussed at the appointment kept separate from other risks to cover. A draft to support your consent discussion, not a replacement for it: check it before the patient signs."],
    ["check", "Analyse note", "Highlights possible documentation gaps, such as something said but not in the note, each mapped to the GDC or CQC guidance it relates to. A prompt to help you review the note, not a compliance check."],
    ["star", "Rate my consultation", "Private feedback for your own reflection on rapport, listening, questions and template coverage, with what went well and what to try next. Based on the transcript only; not a measure of clinical competence."],
    ["perio", "Perio charting and medicines finder", "Chart pocket depths by voice, then check every reading. Search a medicine or condition to open the official BNF and SDCEP guidance; dentomic doesn't give doses or prescribing advice."],
  ];
  const trust = [
    "Consultation audio is kept, encrypted, only so you can check the note, then deleted with it (7 days at most)",
    "No patient details section: notes don't need a name or date of birth",
    "Saved sessions delete themselves after 7 days by default (you can choose 1 to 30)",
    "Documentation support only: every clinical decision stays with you",
    "Dentomic Ltd is registered with the ICO",
  ];
  // The site footer. The public page ends with it, and so does the app, so the bottom of the page
  // is the same whether or not a clinician is signed in.
  const SITE_FOOT = `    <footer class="lp2-foot">
      <div class="lp2-foot-in">
        <div class="lp2-foot-brand"><span class="hp-logo hp-logo-foot"><svg class="hp-mark" viewBox="0 0 32 32" aria-hidden="true"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path class="lg-tooth" transform="matrix(1.3 0 0 1.3 -4.8 -4.8)" stroke-width="1.06" d="M11.4 7.2c-2.9 0-4.9 2.2-4.9 5.3 0 2.8 1.1 4.6 1.7 6.7.6 2.1.9 5.6 2.6 5.6 1.5 0 1.7-3.9 3.4-3.9h3.6c1.7 0 1.9 3.9 3.4 3.9 1.7 0 2-3.5 2.6-5.6.6-2.1 1.7-3.9 1.7-6.7 0-3.1-2-5.3-4.9-5.3-1.7 0-2.5.9-3.6.9s-1.9-.9-3.6-.9z"/><g class="lg-mic" stroke-width="1.4"><rect x="13.4" y="8.6" width="5.2" height="7.8" rx="2.6"/><path d="M11.4 13.2v.4a4.6 4.6 0 0 0 9.2 0v-.4M16 18.2v4.1"/></g></g></svg><span class="hp-lk-text"><span class="hp-wm"><b>dento</b><i>mic</i></span><span class="hp-pa">your dental PA</span></span></span></div>
        <nav class="lp2-foot-cols" aria-label="Footer">
          <div><h3>How dentomic works</h3><ul>
            <li><a href="#lpProduct" data-go="product">Features</a></li>
            <li><button type="button" data-lp="pricing">Plans and pricing</button></li>
            <li><button type="button" data-lp="trial">Try dentomic for free</button></li>
            <li><button type="button" data-lp="signin">Sign in</button></li></ul></div>
          <div><h3>Legal</h3><ul>
            <li><a href="privacy.html">Privacy policy</a></li>
            <li><a href="terms.html">Terms of service</a></li>
            <li><a href="cookies.html">Cookie policy</a></li>
            <li><a href="dpa.html">Data processing agreement</a></li>
            <li><button type="button" data-go="limits">Important information</button></li></ul></div>
          <div><h3>Contact</h3><ul>
            <li><a href="mailto:hello@dentomic.co.uk">hello@dentomic.co.uk</a></li>
            <li><address>Dentomic Ltd<br>71-75 Shelton Street<br>Covent Garden<br>London WC2H 9JQ</address></li></ul></div>
        </nav>
      </div>
      <div class="lp2-foot-base"><span>© ${new Date().getFullYear()} Dentomic Ltd. Registered in England and Wales, company number 17578887. dentomic is a trading name of Dentomic Ltd.</span><span>Registered with the Information Commissioner's Office, reference ZC302109.</span></div>
    </footer>`;
  const wrap = document.createElement("div");
  wrap.className = "lp lp2"; wrap.id = "homeLanding"; wrap.dataset.view = "home";
  const bMark = document.querySelector("#homeView .home-mark"), bWord = document.querySelector("#homeView .home-name .wordmark");
  const MARK = bMark ? bMark.outerHTML : "", WORD = bWord ? bWord.outerHTML : "dentomic";
  // Hero: one thing a patient said, and the short note it becomes, on a notepad page. Writes itself once when the
  // page opens (CSS only: .hn in css/landing-v2.css); nothing replays it.
  const heroSheet = `<figure class="hn" aria-label="Example: what a patient said, and the clinical note written from it">
      <p class="hn-say"><span class="hn-av" aria-hidden="true"><svg viewBox="0 0 20 20" width="12" height="12"><circle cx="10" cy="7.2" r="3.3" fill="currentColor"/><path d="M3.6 17.4c.6-3.4 3.2-5.2 6.4-5.2s5.8 1.8 6.4 5.2z" fill="currentColor"/></svg></span><span class="hn-bub">“I'm really nervous of the dentist, but my wisdom tooth has been hurting a lot.”</span></p>
      <div class="hn-note">
        <div class="hn-full" style="--d:.9s"><b>Emergency appointment</b></div>
        <div style="--d:1.25s"><b>C/O</b><span>Pain from wisdom tooth</span></div>
        <div style="--d:1.6s"><b>Dental anxiety</b><span>High</span></div>
      </div>
    </figure>`;
  // Each feature: its subheading (icon and title) directly above its animation, as on the original cards.
  const fh = (i, h) => `<div class="lp2-fh"><span class="lp-ic">${ico(i)}</span><h3>${escL(h)}</h3></div>`;
  const row = ([i, h, p]) => `<article class="lp2-row lp-feat" tabindex="0">
      <div class="lp2-row-media">${fh(i, h)}<div class="lp-stage lp2-stage st-${i}" aria-hidden="true">${STAGE[i]}</div></div>
      <div class="lp2-row-copy"><p>${escL(p)}</p></div></article>`;
  const tool = ([i, h, p]) => `<article class="lp2-tool lp-feat" tabindex="0">
      ${fh(i, h)}<div class="lp-stage lp2-stage st-${i}" aria-hidden="true">${STAGE[i]}</div>
      <p>${escL(p)}</p></article>`;
  // Steps 2 and 3 carry no heading: the numeral and the sentence are the step.
  const steps = [
    ["Press record", "Select your appointment type, and on your web browser or phone, begin recording at the start of the appointment."],
    ["", "Talk to the patient as normal, personal details such as names or dates are filtered out by the dictation software prior to processing."],
    ["", "Read the draft against what happened, add or change any details you need to, then paste it into your practice software. You remain in control of the final record."],
  ];
  wrap.innerHTML = `
    <div class="hp-top" id="lpTop">
      <header class="hp-nav">
        <a class="hp-logo" href="#lpTop" data-go="home" aria-label="dentomic home"><svg class="hp-mark" viewBox="0 0 32 32" aria-hidden="true"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path class="lg-tooth" transform="matrix(1.3 0 0 1.3 -4.8 -4.8)" stroke-width="1.06" d="M11.4 7.2c-2.9 0-4.9 2.2-4.9 5.3 0 2.8 1.1 4.6 1.7 6.7.6 2.1.9 5.6 2.6 5.6 1.5 0 1.7-3.9 3.4-3.9h3.6c1.7 0 1.9 3.9 3.4 3.9 1.7 0 2-3.5 2.6-5.6.6-2.1 1.7-3.9 1.7-6.7 0-3.1-2-5.3-4.9-5.3-1.7 0-2.5.9-3.6.9s-1.9-.9-3.6-.9z"/><g class="lg-mic" stroke-width="1.4"><rect x="13.4" y="8.6" width="5.2" height="7.8" rx="2.6"/><path d="M11.4 13.2v.4a4.6 4.6 0 0 0 9.2 0v-.4M16 18.2v4.1"/></g></g></svg><span class="hp-lk-text"><span class="hp-wm"><b>dento</b><i>mic</i></span><span class="hp-pa">your dental PA</span></span></a>
        <button type="button" class="hp-burger" id="hpBurger" aria-expanded="false" aria-controls="hpLinks" aria-label="Menu"><span></span><span></span><span></span></button>
        <nav class="hp-links" id="hpLinks" aria-label="Main">
          <a href="#lpProduct" data-go="product">How dentomic works</a>
          <a href="#lpSecurity" data-go="security">Security</a>
          <button type="button" data-lp="pricing">Pricing</button>
          <button type="button" data-lp="signin">Sign in</button>
        </nav>
      </header>

      <section class="hp-hero" data-view="home" aria-labelledby="lpHeroH">
        <p class="hp-eyebrow">The next generation AI scribe</p>
        <h2 class="hp-h1" id="lpHeroH">Unlock the <em>power</em><br>of your clinical notes</h2>
        <p class="hp-sub">Effortless, intelligent clinical documentation for modern dentistry.</p>
        <div class="hp-ctas">
          <button type="button" class="btn hp-cta hp-cta-lg" data-lp="trial">Try dentomic for free <span aria-hidden="true">&#8594;</span></button>
        </div>
        <img class="hp-mobile-shot" src="img/hero-laptop-water.jpg" alt="dentomic drafting a clinical note on a laptop" width="966" height="672" loading="lazy">
      </section>
    </div>

    <section class="hp-strip" data-view="home" aria-label="How dentomic works">
      <div class="hp-strip-in">
        <div class="hp-sitem"><span class="hp-sicon" aria-hidden="true"><svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M3 32h9l6-13 7 26 7-32 7 38 6-19 5 0h11"/></svg></span>
          <div><h3>Natural conversations</h3><p>High-quality transcription, tuned to UK English.</p></div></div>
        <div class="hp-sitem"><span class="hp-sicon" aria-hidden="true"><svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m4 17 28-12 28 12-28 12z M4 31l28 12 28-12 M4 44l28 12 28-12"/></svg></span>
          <div><h3>Structured, ready to use</h3><p>Beautiful clinical notes, instantly. Or fill your own custom templates.</p></div></div>
        <div class="hp-sitem"><span class="hp-sicon" aria-hidden="true"><svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M32 4c8 6 14 8 23 10v15c0 14-9 23-23 31C18 52 9 43 9 29V14c9-2 15-4 23-10z"/><path d="m22 31 7 7 14-15"/></svg></span>
          <div><h3>Always in your control</h3><p>Every output is a draft you approve. dentomic leaves the decisions to you.</p></div></div>
      </div>
      <div class="hp-time">
        <h3>Reclaim time from your busy working day</h3>
        <p>Whether you want to leave work on time, or see an extra patient in your day, dentomic allows you to streamline your administrative workflow, turning your everyday conversations into well organised notes, personalised consent forms, summary letters and more.</p>
      </div>
      <div class="hp-assure">
        <ul>
          <li>ICO registered</li>
          <li>UK and EU processing</li>
          <li>Avoid including patient identifiers: spoken or typed content may contain personal data</li>
          <li>Designed by a practising UK dentist</li>
        </ul>
      </div>
    </section>

    <section class="lp2-sec lp2-how" data-view="product" id="lpProduct" aria-labelledby="lpHowH">
      <h2 class="lp2-h2" id="lpHowH">How dentomic works</h2>
      <ol class="lp2-steps">${steps.map(([h, p], n) => `<li${h ? "" : ' class="lp2-nohead"'}><span class="lp2-n" aria-hidden="true">${n + 1}</span>${h ? `<h3>${escL(h)}</h3>` : ""}<p>${escL(p)}</p></li>`).join("")}</ol>
    </section>

    <section class="lp2-sec" data-view="product" id="lpWhy" aria-labelledby="lpToolsH">
      <div class="lp2-sec-head"><h2 class="lp2-h2" id="lpToolsH">Reflect on your consultations with consultation feedback, perio charting, and more</h2></div>
      <div class="lp2-rows">${["star", "perio"].map((k) => row(feats.find((f) => f[0] === k))).join("")}</div>
    </section>

    <section class="lp2-sec" data-view="product" id="lpFeatures" aria-labelledby="lpFeatH">
      <div class="lp2-sec-head"><h2 class="lp2-h2" id="lpFeatH">Notes, letters and consent forms from one conversation</h2><p class="lp2-sec-lead">Record from your browser or phone, and dentomic drafts structured clinical notes in your own templates, or ours, which are mapped to GDC and CQC record-keeping guidance. From the approved note it can draft patient letters and consent forms, and highlight possible documentation gaps. Every output is a draft for you to check and approve before use.</p></div>
      <div class="lp2-rows">${["note", "check", "letter", "consent"].map((k) => row(feats.find((f) => f[0] === k))).join("")}</div>
    </section>

    <section class="lp2-sec lp2-fine" data-view="security" id="lpSecurity" aria-labelledby="lpSecH">
      <h2 class="lp2-h2" id="lpSecH">Data protection</h2>
      <p class="lp2-sec-lead">What happens to the recording, the notes drafted from it, and the people in them.</p>
      <ul>${trust.map((t) => `<li>${escL(t)}</li>`).join("")}</ul>
      <p>The detail is in our <a href="privacy.html">privacy policy</a>, <a href="dpa.html">data processing agreement</a> and <a href="cookies.html">cookie policy</a>. For what dentomic cannot do, read the <button type="button" class="lp2-inline" data-go="limits">important information and limitations</button>.</p>
    </section>

    <section class="lp2-sec lp2-fine" data-view="limits" id="lpLimits" aria-labelledby="lpFineH">
      <h2 class="lp2-h2" id="lpFineH">Important information and limitations</h2>
      <p class="lp2-sec-lead">What dentomic drafts, what it cannot see, and where responsibility sits.</p>
      <ul>
        <li><b>Drafts only.</b> dentomic drafts documents from what was said in the recording. It can mishear, miss or misattribute things, and it can't see your examination. Every note, letter, consent form and chart must be checked, edited and approved by the treating clinician before use, and the clinician remains responsible for the record.</li>
        <li><b>Not a medical device.</b> dentomic doesn't diagnose, recommend treatment or give prescribing advice. The medicines finder only links to the official BNF and SDCEP guidance and doesn't give doses.</li>
        <li><b>GDC and CQC mappings.</b> Template sections and note analysis are mapped by dentomic to published GDC and CQC record-keeping guidance and reviewed periodically. They are not endorsed by the GDC or CQC, and using them doesn't guarantee compliance.</li>
        <li><b>Analyse note</b> compares the transcript and note with that guidance. It can miss gaps, and it can flag things recorded elsewhere, for example in practice policies or other parts of the record. A note with no flags isn't proof of a complete record.</li>
        <li><b>Rate my consultation</b> is automated feedback for personal reflection, based only on the transcript. It can't see body language, the clinical examination or anything outside the recording. Its scores aren't validated and aren't a measure of clinical competence, compliance or patient satisfaction. Your ratings are private to you.</li>
        <li><b>Consent form drafts</b> support, but don't replace, your consent discussion. They don't show that a discussion took place or that the patient understood it.</li>
        <li><b>Patient letters and translations</b> must be checked for clinical accuracy, teeth, fees and next steps before sending. Have translated letters checked by a fluent speaker where possible.</li>
        <li><b>Perio voice charting</b> can mishear numbers or sites. Check every reading before saving the chart.</li>
      </ul>
      <p>Full details are in our <a href="terms.html">terms of service</a>.</p>
    </section>

    <section class="lp2-close" data-view="home product security limits" aria-labelledby="lpCloseH">
      <h2 class="lp2-h2" id="lpCloseH">Try it on your next consultation.</h2>
      <div class="lp2-ctas"><button type="button" class="btn primary lp-big" data-lp="trial">Try dentomic for free</button><button type="button" class="btn lp-big" data-lp="pricing">See plans and pricing</button></div>
    </section>

    ${SITE_FOOT}`;
  home.appendChild(wrap);

  // The same footer below the working area. Hidden by CSS while the public page is on screen,
  // which carries its own copy.
  const shell = document.querySelector(".shell");
  if (shell && shell.parentNode) {
    const af = document.createElement("div");
    af.className = "lp2 app-foot";
    af.innerHTML = SITE_FOOT;
    shell.parentNode.insertBefore(af, shell.nextSibling);
  }
  featureAnimations();

  // Product, Why dentomic and Security are separate views rather than anchors down one long page.
  function showView(v) {
    if (!["home", "product", "security", "limits"].includes(v)) v = "home";
    // Signed in, these links are in the app bar, so the page may not be on screen yet.
    if (window.dnSignedIn && dnSignedIn() && window.showHome && document.getElementById("homeView").hidden) showHome();
    wrap.dataset.view = v;
    wrap.querySelectorAll("[data-go]").forEach((el) => {
      if (el.closest(".hp-links")) el.setAttribute("aria-current", el.dataset.go === v ? "page" : "false");
    });
    const top = wrap.querySelector(".hp-top");
    if (top) top.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }
  window.landingView = showView;

  // Mobile navigation: the links become a panel under the bar.
  const burger = wrap.querySelector("#hpBurger"), links = wrap.querySelector("#hpLinks");
  if (burger && links) {
    burger.addEventListener("click", () => {
      const open = burger.getAttribute("aria-expanded") === "true";
      burger.setAttribute("aria-expanded", String(!open));
      links.classList.toggle("open", !open);
    });
    links.addEventListener("click", (e) => {
      if (!e.target.closest("a, button")) return;
      burger.setAttribute("aria-expanded", "false");
      links.classList.remove("open");
    });
  }

  // Replay a card's animation on hover, keyboard focus or tap; on touch screens, also when it scrolls into view.
  function featureAnimations() {
    const cards = [...wrap.querySelectorAll(".lp-feat")];
    if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return; // finished frames only
    // A card with two scenes (perio, then prescribing) isn't restarted by hovering again while it's still playing.
    const busyFor = (c) => (c.querySelector(".st-scn-b") ? 9400 : 1600);
    const play = (c) => { if (c._lpBusy) return; c.classList.remove("play"); void c.offsetWidth; c.classList.add("play"); c._lpBusy = true; clearTimeout(c._lpT); c._lpT = setTimeout(() => { c._lpBusy = false; }, busyFor(c)); };
    cards.forEach((c) => {
      // A short, deliberate pause over a card plays it; passing over on the way elsewhere does not.
      c.addEventListener("mouseenter", () => { clearTimeout(c._lpHover); c._lpHover = setTimeout(() => play(c), 450); });
      c.addEventListener("mouseleave", () => clearTimeout(c._lpHover));
      c.addEventListener("focus", () => play(c));
      c.addEventListener("click", () => { c._lpBusy = false; play(c); });
    });
    const touch = window.matchMedia && matchMedia("(hover: none)").matches;
    if (touch && "IntersectionObserver" in window) {
      const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { play(e.target); io.unobserve(e.target); } }), { threshold: 0.6 });
      cards.forEach((c) => io.observe(c));
    }
  }

  // Plans and pricing: a separate window, opened from "Pricing" and "See plans and pricing", not a section at the foot of the page.
  const pm = document.createElement("div");
  pm.className = "tpl-scrim lp-pmodal"; pm.id = "lpPriceModal"; pm.hidden = true;
  pm.innerHTML = `<div class="tplwin lp-pwin" role="dialog" aria-modal="true" aria-labelledby="lpPriceH">
      <div class="tw-head"><div><h2 id="lpPriceH">Plans and pricing</h2><span class="hint">Per clinician, ex VAT. Change or cancel at any time.</span></div>
        <div class="seg lp-bill" id="lpBill" role="group" aria-label="Billing"><button type="button" data-bill="month" aria-pressed="true">Monthly</button><button type="button" data-bill="year" aria-pressed="false">Annual: 2 months free</button></div>
        <button type="button" class="btn small" id="lpPriceClose">Close</button></div>
      <div class="tw-body"><div id="lpPlans"></div></div>
    </div>`;
  document.body.appendChild(pm);
  let pmBack = null;
  function openPricing() { pmBack = document.activeElement; renderPlans(); pm.hidden = false; document.body.classList.add("lp-pm-open"); $l("lpPriceClose").focus(); }
  function closePricing() { if (pm.hidden) return; pm.hidden = true; document.body.classList.remove("lp-pm-open"); if (pmBack && pmBack.focus) pmBack.focus(); }
  pm.addEventListener("click", (e) => { if (e.target === pm || e.target.id === "lpPriceClose") closePricing(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !pm.hidden) closePricing(); });
  window.openPricing = openPricing;

  // Signed-in home: Plans and billing, and (test account) a preview of this page.
  const inner = home.querySelector(".home-inner");
  if (inner) inner.insertAdjacentHTML("beforeend", `<div class="home-links"><button type="button" class="btn link" data-lp="account">Plans and billing</button></div>`);

  // Top bar while signed out.
  const right = document.querySelector(".topbar .tb-right");
  if (right) right.insertAdjacentHTML("afterbegin", `<div class="lp-tb" id="lpTopbar"><button type="button" class="tb-pill lp-tb-link" data-go="product">Features</button><button type="button" class="tb-pill lp-tb-price" data-lp="pricing"><span class="lp-tb-long">Plans and pricing</span><span class="lp-tb-short">Pricing</span></button><button type="button" class="tb-pill" data-lp="signin">Sign in</button><button type="button" class="btn primary small lp-tb-cta" data-lp="trial"><span class="lp-tb-long">Start free trial</span><span class="lp-tb-short">Free trial</span></button></div>`);

  function trial(plan) {
    // Signed in, the hero's button is "New session": there is no trial to start.
    if (window.dnSignedIn && dnSignedIn()) { const nb = $l("homeNew"); if (nb) nb.click(); return; }
    if (typeof window.openSignup !== "function") return;
    // If this browser already holds a signed-out account, sign-up runs as a test and never overwrites it.
    openSignup(isPreview() ? { preview: true, plan } : { plan });
  }
  window.landingTrial = trial;
  function signIn() { if (typeof window.openSignin === "function") openSignin(); else trial(); } // js/signin.js
  document.addEventListener("click", (e) => {
    const g = e.target.closest && e.target.closest("[data-go]");
    if (g) {
      e.preventDefault();
      showView(g.dataset.go);
      return;
    }
    const j = e.target.closest && e.target.closest("[data-lp-jump]");
    if (j) { e.preventDefault(); const t = $l(j.dataset.lpJump); if (t) t.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); return; }
    const b = e.target.closest && e.target.closest("[data-lp], [data-lp-plan], #lpBill [data-bill]"); if (!b) return;
    if (b.dataset.lpPlan) { closePricing(); return trial(b.dataset.lpPlan); }
    if (b.dataset.bill) { billing = b.dataset.bill; renderPlans(); return; }
    const a = b.dataset.lp;
    if (a === "trial") trial();
    else if (a === "signin") signIn();
    else if (a === "pricing") openPricing();
    else if (a === "account" && typeof openAccount === "function") openAccount();
  });

  window.landingSync = function () {
    renderPlans();
  };
  if (window.homeSync) homeSync();
})();
