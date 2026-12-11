// ================= Registration =================
// A new clinician creates their account in six short steps:
//  1. Email  2. Verify the emailed code  3. Name, role and GDC number (specialists also tick their GDC
//     specialist lists, which unlock that specialty's templates)  4. Practice details
//  5. Areas of practice (only these appear in the appointment list)  6. Plan
// Name, GDC number and practice details fill the letterhead, letter sign-off and consent forms automatically.
//
// Live (AWS) version: steps 1 and 2 are Amazon Cognito's SignUp and ConfirmSignUp (Cognito emails a 6-digit
// code from hello@dentomic.co.uk via SES; codes expire after 24 hours and attempts are rate-limited), and the
// GDC number is checked against the public GDC register before the account is switched on.
// Trial site: no email can be sent, so the code is shown on screen instead. Nothing is sent anywhere.
(function () {
  const STEPS = 6;
  const ROLE_NAMES = { dentist: "Dentist", specialist: "Specialist", hygienist: "Hygienist", therapist: "Therapist" };
  const HYG = ["hygienist", "therapist", "hyg_ther"]; // usual areas of practice (step 5)
  // 25 Nov 2026: the Hygiene plan is for anyone registered with the GDC as a hygienist or a therapist.
  const THER = ["therapist", "hyg_ther"], hygPlanRole = (r) => ["hygienist", "therapist", "hyg_ther"].includes(r);
  let lastTried = "", step = 1, data = {}, code = null, tries = 0, resendAt = 0, previewOnly = false, managedEmail = "", resendTimer = null;

  const ov = document.createElement("div");
  ov.className = "overlay"; ov.id = "signupOverlay"; ov.hidden = true;
  ov.innerHTML = `<div class="dlg su-dlg" role="dialog" aria-modal="true" aria-labelledby="suTitle">
    <div class="su-head"><h3 id="suTitle">Create your dentomic account</h3><div class="hint" id="suSub"></div>
      <ol class="su-steps" aria-hidden="true">${Array.from({ length: STEPS }, () => "<li></li>").join("")}</ol></div>
    <div class="su-body" id="suBody"></div>
    <div class="actions"><button type="button" class="btn primary" id="suNext">Continue</button><button type="button" class="btn" id="suBack">Back</button><button type="button" class="btn link" id="suClose" hidden>Close test run</button><span class="status" id="suStatus" aria-live="polite"></span></div>
  </div>`;
  document.body.appendChild(ov);
  const v = (id) => ($(id) ? $(id).value.trim() : "");
  const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
  function verifiedAccountEmail() {
    const auth = window.dentomicAuth;
    const principal = auth?.isSignedIn() ? auth.user() : null;
    const email = String(principal?.email || "").toLowerCase();
    return (principal?.email_verified === true || principal?.email_verified === "true") && email.length <= 160 && emailOk(email) ? email : "";
  }
  const newCode = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return String(a[0] % 1000000).padStart(6, "0"); };

  const SUB = [
    "",
    "Step 1 of 6 · Your email. We'll send a code to check it's yours.",
    "Step 2 of 6 · Check your email",
    "Step 3 of 6 · About you. This appears on your notes, letters and consent forms.",
    "Step 4 of 6 · Your practice (optional). These details personalise patient letters and consent forms.",
    "Step 5 of 6 · Your areas of practice (optional). These tailor the appointment list.",
    "Step 6 of 6 · Choose your plan. You can change it at any time.",
  ];
  function render() {
    $("suSub").textContent = SUB[step];
    ov.querySelectorAll(".su-steps li").forEach((li, i) => li.classList.toggle("done", i < step));
    $("suBack").hidden = step === 1 || (step === 3 && !!managedEmail);
    $("suNext").textContent = step === 1 ? "Send code" : step === 2 ? "Verify email" : step === STEPS ? (previewOnly ? "Finish test run" : "Create account") : "Continue";
    $("suClose").hidden = false; $("suClose").textContent = previewOnly ? "Close test run" : "Close";
    setStatus("suStatus", "");
    const B = $("suBody");
    if (step === 1) {
      B.innerHTML = `<label for="suEmail">Email address (required)<input type="email" id="suEmail" required maxlength="160" autocomplete="email" placeholder="e.g. hello@dentomic.co.uk" value="${esc(data.email || "")}"></label>
        <div class="hint">Your work email is best. It's used to sign in and for account messages only.</div>`;
    } else if (step === 2) {
      B.innerHTML = `<div>We sent a 6-digit code to <b>${esc(data.email)}</b>. Enter it below.</div>
        <div class="su-note">Trial site: emails can't be sent from here, so your code is <b>${esc(code)}</b>. On the live site it arrives by email.</div>
        <label for="suCode">Verification code<input type="text" id="suCode" class="su-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••"></label>
        <div class="hint">Not arrived? Check your junk folder, or <button type="button" class="btn link" id="suResend">send a new code</button><span id="suResendWait"></span>. <button type="button" class="btn link" id="suChange">Use a different email</button>.</div>`;
      tickResend();
    } else if (step === 3) {
      B.innerHTML = `<div class="su-ok">✓ ${esc(data.email)} verified</div>
        <label for="suName">Full name (required)<input type="text" id="suName" required maxlength="80" autocomplete="name" placeholder="e.g. Dr Laurence Gazi" value="${esc(data.name || "")}"></label>
        <div class="su-two">
          <label for="suRole">Professional role (required)<select id="suRole" required><option value="">Choose…</option>${Object.entries(ROLE_NAMES).map(([k, n]) => `<option value="${k}"${data.role === k ? " selected" : ""}>${n}</option>`).join("")}</select></label>
          <label for="suGdc">GDC number (required for eligibility)<input type="text" id="suGdc" required inputmode="numeric" maxlength="7" autocomplete="off" placeholder="e.g. 123456" value="${esc(data.gdc || "")}"></label>
        </div>
        <fieldset class="lhset" id="suSpecWrap"${data.role === "specialist" ? "" : " hidden"}>
          <legend>Which GDC specialist list are you on?</legend>
          <div class="specgrid" id="suSpecs">${specBoxes(data.specialties)}</div>
          <div class="hint">Tick each one. You'll get the specialist templates for it, and your letter footer says "Specialist in …". Checked against the GDC specialist register.</div>
        </fieldset>
        <label for="suQualifications">Qualifications (optional)<input type="text" id="suQualifications" maxlength="120" value="${esc(data.qualifications || "")}"></label>
        <label for="suNotation">Tooth notation (optional)<select id="suNotation"><option value="palmer">Palmer: UR6, LL8, ULE</option><option value="fdi"${data.notation === "fdi" ? " selected" : ""}>FDI: 16, 38, 65</option></select></label>
        <div class="hint">Your GDC number is checked against the GDC register before your account goes live. It's printed under your name on patient letters and consent forms.</div>`;
    } else if (step === 4) {
      B.innerHTML = `<label for="suPractice">Practice name (optional)<input type="text" id="suPractice" maxlength="120" autocomplete="organization" placeholder="e.g. White &amp; Co. Battersea Rise" value="${esc(data.practice || "")}"></label>
        <label for="suAddress">Practice address (optional)<textarea id="suAddress" maxlength="400" rows="3" placeholder="123 Example Road&#10;London SW11 1AA">${esc(data.address || "")}</textarea></label>
        <div class="su-two">
          <label for="suPhone">Practice phone (optional)<input type="tel" id="suPhone" maxlength="40" autocomplete="tel" placeholder="e.g. 020 7123 4567" value="${esc(data.phone || "")}"></label>
          <label for="suPEmail">Practice email (optional)<input type="email" id="suPEmail" maxlength="160" placeholder="e.g. hello@dentomic.co.uk" value="${esc(data.pEmail || "")}"></label>
        </div>
        <label for="suWeb">Practice website (optional)<input type="text" id="suWeb" maxlength="160" placeholder="e.g. practice.co.uk" value="${esc(data.web || "")}"></label>
        <div class="su-groupblock" style="display:grid;gap:12px">
        <div class="su-two">
          <label for="suGroup">Dental group (optional)<select id="suGroup"></select></label>
          <label for="suGroupCode" id="suGroupCodeWrap" ${data.group ? "" : "hidden"}>Group joining code (required to join)<input type="text" id="suGroupCode" autocomplete="off" placeholder="From your practice manager (test: RIVERSIDE)" value="${esc(data.groupCode || "")}"></label>
        </div>
        <div class="hint">If your practice belongs to a dental group, choose it: the group's templates are added to My templates automatically, and you can still add your own.</div>
        </div>
        <div class="hint">Letterhead preview</div><div class="su-lh" id="suLh"></div>
        <div class="hint">You can add your practice logo and change any of this later in Your profile.</div>`;
      if (window.fillGroupSelect) fillGroupSelect("suGroup", data.group || "");
      $("suGroup").addEventListener("change", () => { $("suGroupCodeWrap").hidden = !$("suGroup").value; });
      const lh = () => { $("suLh").textContent = letterhead(readPractice()).join("\n") || "Fill in the details above."; };
      B.querySelectorAll("input, textarea").forEach((el) => el.addEventListener("input", lh)); lh();
    } else if (step === 5) {
      B.innerHTML = `<div class="scopebox"><div id="suScope" class="scope compact"></div></div>
        <div class="hint">You can leave all areas unticked. The General note and your own templates are always available. Change these choices any time in Your profile.</div>`;
      renderScope("suScope", data.hidden || defaultHidden(data), false, data);
      if (mySpecialties(data).length) B.querySelector(".hint").textContent = `Your specialist templates are ticked, with the areas that match ${specialistTitle(data).replace("Specialist in ", "")}. You can leave all areas unticked. The General note and your own templates are always available. Change these choices any time in Your profile.`;
    } else if (step === 6) {
      if (!data.plan) data.plan = "free"; // every account starts on Free, with a week of Premium included
      const P = window.DENTOMIC_PLANS || {}, O = window.DENTOMIC_PLAN_ORDER || { dentists: Object.keys(P), hygiene: [], annualMonths: 10 };
      // Hygienists and therapists see the Hygiene plan first, then the dentist plans, with Premium marked
      // for therapists (they need consent forms and prescribing for restorative and paediatric treatment).
      const ids = hygPlanRole(data.role) ? [...O.hygiene, ...O.dentists] : O.dentists;
      const ther = THER.includes(data.role), recIds = O.therapy || ["premium"];
      B.innerHTML = `<div class="su-plans" role="group" aria-label="Plans">${ids.filter((id) => P[id]).map((id) => { const p = P[id]; return `<button type="button" class="su-plan${p.popular || (ther && recIds.includes(id)) ? " pop" : ""}" data-pick="${id}" aria-pressed="${data.plan === id}"><b>${esc(p.name)}${ther && recIds.includes(id) ? ` <span class="su-pop">For therapists</span>` : p.popular ? ` <span class="su-pop">Most popular</span>` : ""}</b><span class="p">£${p.price}<small style="font:400 11px var(--font-body);color:var(--muted)"> /month</small></span>${p.price ? `<span class="y">or £${(p.price * O.annualMonths).toLocaleString("en-GB")} a year: 2 months free</span>` : ""}<span class="d">${esc(p.blurb)}</span></button>`; }).join("")}</div>
        <div class="hint" id="suPlanList"></div>
        <div class="hint">Prices are per clinician, ex VAT. Your account starts on Free, with everything in Premium unlocked for your first week, then one 24-hour Premium unlock a month. Nothing is charged on the trial site.${hygPlanRole(data.role) ? " The Hygiene plan is for hygienists and therapists: notes, perio charting and classification, checked against your GDC registration." : ther ? " For therapists we recommend Premium: it includes the consent forms and dental prescribing you need for restorative and paediatric treatment." : ""} Dental groups: ask about group pricing.</div>`;
      planList();
      // Every clinician accepts the terms, which carry the fair use allowances (clause 7), before the account exists.
      B.insertAdjacentHTML("beforeend", `<label class="tick su-agree"><input type="checkbox" id="suAgree"${data.agree ? " checked" : ""}>
        I accept the <a href="terms.html#plans" target="_blank" rel="noopener noreferrer">terms of service</a>, including the fair use allowance for my plan, and the <a href="privacy.html" target="_blank" rel="noopener noreferrer">privacy notice</a>.</label>`);
      const ag = $("suAgree"); if (ag) ag.addEventListener("change", () => { data.agree = ag.checked; setStatus("suStatus", ""); });
    }
    const f = B.querySelector("input, select, textarea"); if (f) setTimeout(() => f.focus(), 30);
  }
  function planList() {
    const p = (window.DENTOMIC_PLANS || {})[data.plan];
    if (p) $("suPlanList").innerHTML = `<b>${esc(p.name)}:</b> ${p.list.map(esc).join(" · ")}`;
  }
  // Hygienists and therapists start with their usual areas ticked; dentists with everything.
  // Specialists start with their specialist templates and the areas matching their lists.
  function defaultHidden(d) {
    const role = d.role;
    if (role === "specialist") return specialistHidden(d);
    if (!HYG.includes(role)) return [];
    const keep = role === "hygienist" ? ["General & preventive", "Periodontics"] : ["General & preventive", "Periodontics", "Paediatrics", "Restorative"];
    return TEMPLATES.filter((t) => t.id !== "general" && !keep.includes(t.group)).map((t) => t.id);
  }
  const readPractice = () => ({ practice: v("suPractice"), address: v("suAddress"), phone: v("suPhone"), pEmail: v("suPEmail"), web: v("suWeb") });
  const letterhead = (d) => [d.practice, d.address, [d.phone, d.pEmail, d.web].filter(Boolean).join(" · ")].filter(Boolean);

  function tickResend() {
    clearInterval(resendTimer);
    const draw = () => {
      const left = Math.ceil((resendAt - Date.now()) / 1000), b = $("suResend"), w = $("suResendWait");
      if (!b) { clearInterval(resendTimer); return; }
      b.disabled = left > 0; w.textContent = left > 0 ? ` (in ${left}s)` : "";
      if (left <= 0) clearInterval(resendTimer);
    };
    draw(); resendTimer = setInterval(draw, 1000);
  }
  function sendCode() { code = newCode(); tries = 0; lastTried = ""; resendAt = Date.now() + 30000; }

  async function next() {
    if (step === 1) {
      const e = v("suEmail");
      if (!emailOk(e)) { setStatus("suStatus", "Enter a valid email address.", true); $("suEmail").focus(); return; }
      data.verified = false; data.email = e; sendCode(); step = 2; render(); return;
    }
    if (step === 2) {
      const c = v("suCode").replace(/\D/g, "");
      if (tries >= 5) { setStatus("suStatus", "Too many attempts. Send a new code.", true); return; }
      if (c.length !== 6) { setStatus("suStatus", "Enter the 6-digit code.", true); return; }
      if (c === lastTried) return; // the same wrong code, already answered
      if (c !== code) { tries++; lastTried = c; setStatus("suStatus", tries >= 5 ? "Too many attempts. Send a new code." : `That code isn't right. ${5 - tries} ${5 - tries === 1 ? "try" : "tries"} left.`, true); $("suCode").select(); return; }
      data.verified = true; code = null; step = 3; render(); return;
    }
    if (step === 3) {
      const name = v("suName"), role = v("suRole"), gdc = v("suGdc").replace(/\s/g, "");
      if (name.length < 3) { setStatus("suStatus", "Add your name.", true); $("suName").focus(); return; }
      if (!Object.hasOwn(ROLE_NAMES, role)) { setStatus("suStatus", "Choose your role.", true); $("suRole").focus(); return; }
      if (!/^\d{4,7}$/.test(gdc)) { setStatus("suStatus", "Enter your GDC number: numbers only, usually 5 or 6 digits.", true); $("suGdc").focus(); return; }
      const specialties = role === "specialist" ? readSpecBoxes($("suSpecs")) : [];
      if (role === "specialist" && !specialties.length) { setStatus("suStatus", "Tick the GDC specialist list you're on.", true); const f = $("suSpecs").querySelector("input"); if (f) f.focus(); return; }
      if (data.role !== role || String(data.specialties || []) !== String(specialties)) data.hidden = null; // re-suggest the areas for a new role or specialty
      Object.assign(data, { name, role, gdc, specialties, qualifications: v("suQualifications"), notation: v("suNotation") });
      if (data.role && !hygPlanRole(data.role) && data.plan === "hygienist") data.plan = "";
      step = 4; render(); return;
    }
    if (step === 4) {
      const d = readPractice();
      if (d.pEmail && !emailOk(d.pEmail)) { setStatus("suStatus", "Check the practice email address.", true); $("suPEmail").focus(); return; }
      d.group = $("suGroup") ? $("suGroup").value : ""; d.groupCode = v("suGroupCode");
      if (d.group && d.group !== data.existingGroup && !(window.groupCodeOk && groupCodeOk(d.group, d.groupCode))) { setStatus("suStatus", "Enter the joining code from your dental group, or choose Not part of a dental group.", true); $("suGroupCode").focus(); return; }
      Object.assign(data, d); step = 5; render(); return;
    }
    if (step === 5) {
      data.hidden = readScope("suScope");
      step = 6; render(); return;
    }
    if (step === 6) {
      const ag = $("suAgree");
      if (!ag?.checked) { setStatus("suStatus", "Please accept the terms and the fair use policy to create your account.", true); ag?.focus(); return; }
      data.agree = true;
      finish();
    }
  }
  function finish() {
    if (!data.verified || !data.agree || (managedEmail && managedEmail !== verifiedAccountEmail())) {
      setStatus("suStatus", "A verified email and acceptance of the terms are required. Sign in again if your session changed.", true);
      return;
    }
    if (previewOnly) {
      ov.hidden = true;
      setStatus("status", `Sign-up test run finished${data.role === "specialist" ? ` (${specialistTitle(data)}: ${TEMPLATES.filter((t) => t.forSpec && tplAvailable(t, data)).length} specialist templates)` : ""}${data.group && window.groupOf && groupOf(data.group) ? ` (dental group: ${groupOf(data.group).name}; its templates would be added to My templates)` : ""}. Your own profile hasn't been changed.`);
      return;
    }
    const title = data.role === "specialist" ? specialistTitle(data) : ROLE_NAMES[data.role] || "";
    const footer = `${data.name} · ${title} · GDC No. ${data.gdc}`.replace(" ·  ·", " ·");
    profile = cleanProfile({
      ...profile, name: data.name, role: data.role, specialties: data.specialties || [], gdc: data.gdc, email: data.email, emailVerified: !!data.verified, notation: data.notation,
      practice: data.practice, practiceAddress: data.address, qualifications: data.qualifications,
      letterAddress: profile.letterAddress || [data.practice, data.address].filter(Boolean).join("\n"),
      practicePhone: data.phone, practiceEmail: data.pEmail, practiceWeb: data.web,
      letterHeader: profile.letterHeader || [data.phone, data.pEmail, data.web].filter(Boolean).join(" · "),
      letterFooter: profile.letterFooter || footer, presetDone: true,
      hiddenTpls: data.hidden || [], plan: data.plan, onboarded: true, group: data.group || "",
    });
    try { localStorage.setItem("dn_profile", JSON.stringify(profile)); } catch (e) {}
    applyProfile(); renderTplSelect(); saveSettings(); if (typeof applyAbbrevToDrafts === "function") applyAbbrevToDrafts();
    ov.hidden = true;
    setStatus("status", typeof IS_MOBILE !== "undefined" && IS_MOBILE
      ? "dentomic will work on a phone, but you must remain on this screen whilst recording."
      : "");
    if (window.homeSync) homeSync();
  }
  function open(opts) {
    previewOnly = !!(opts && opts.preview);
    const p = typeof profile !== "undefined" ? profile : {};
    data = previewOnly ? {} : { email: p.email || "", name: p.name || "", role: p.role || "", specialties: p.specialties || [], gdc: p.gdc || "", notation: p.notation, practice: p.practice || "", group: p.group || "", existingGroup: p.group || "", address: p.practiceAddress || "", qualifications: p.qualifications || "", phone: p.practicePhone || "", pEmail: p.practiceEmail || "", web: p.practiceWeb || "" };
    if (opts && opts.plan && window.DENTOMIC_PLANS && DENTOMIC_PLANS[opts.plan]) data.plan = opts.plan; // chosen on the home page
    managedEmail = "";
    if (!previewOnly && (window.dentomicAuth || opts?.verifiedEmail)) {
      managedEmail = verifiedAccountEmail();
      if (!managedEmail || (opts?.verifiedEmail && opts.verifiedEmail.toLowerCase() !== managedEmail)) {
        setStatus("status", "Sign in with a verified email address to complete registration.", true);
        return false;
      }
      Object.assign(data, { email: managedEmail, verified: true });
    }
    step = managedEmail ? 3 : 1; code = null; render();
    ["welcomeOverlay", "accountOverlay"].forEach((id) => { if ($(id)) $(id).hidden = true; });
    ov.hidden = false;
    return true;
  }
  window.openSignup = open;

  $("suNext").addEventListener("click", next);
  $("suBack").addEventListener("click", () => { if (step > 1 && !(step === 3 && managedEmail)) { if (step === 5) data.hidden = readScope("suScope"); if (step === 4) Object.assign(data, readPractice(), { group: v("suGroup"), groupCode: v("suGroupCode") }); step = step === 3 ? 1 : step - 1; render(); } });
  $("suClose").addEventListener("click", () => { ov.hidden = true; });
  ov.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.tagName !== "TEXTAREA" && e.target.tagName !== "BUTTON") { e.preventDefault(); next(); }
    if (e.key === "Escape") ov.hidden = true;
  });
  ov.addEventListener("click", (e) => {
    if (e.target.id === "suResend") { sendCode(); render(); setStatus("suStatus", "A new code has been sent."); }
    if (e.target.id === "suChange") { step = 1; render(); }
    const pk = e.target.closest("[data-pick]");
    if (pk) { data.plan = pk.dataset.pick; ov.querySelectorAll("[data-pick]").forEach((b) => b.setAttribute("aria-pressed", String(b === pk))); planList(); }
  });
  ov.addEventListener("change", (e) => { if (e.target.id === "suRole" && $("suSpecWrap")) $("suSpecWrap").hidden = e.target.value !== "specialist"; });
  ov.addEventListener("input", (e) => { if (e.target.id === "suCode") { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 6); if (e.target.value.length === 6) next(); } if (e.target.id === "suGdc") e.target.value = e.target.value.replace(/\D/g, ""); });

  // New clinicians register instead of the old four questions.
  window.maybeWelcome = function () {
    if (welcomeChecked) return; welcomeChecked = true;
    if (profile.onboarded) return;
    // New visitors land on the public home page (js/landing.js) and register from there, rather than being
    // sent straight into sign-up.
    if (window.homeSync) homeSync();
  };
  // The test account can run through sign-up from Account without changing its own profile.
  document.addEventListener("click", (e) => { if (e.target.closest("#apSignup")) open({ preview: true }); });
  if (typeof window.renderAccountPanel === "function") {
    const orig = window.renderAccountPanel;
    window.renderAccountPanel = function () {
      orig.apply(this, arguments);
      const t = document.querySelector("#acPlans .ap-test");
      if (t && !$("apSignup")) t.insertAdjacentHTML("beforeend", ` <button type="button" class="btn link" id="apSignup">Try the sign-up steps</button>`);
    };
  }
})();
