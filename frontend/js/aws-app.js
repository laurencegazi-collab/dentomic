// ================= Live site (app.dentomic.co.uk): sign-in with Amazon Cognito =================
// Loaded last. Only does anything when js/aws-shim.js is present (the live site), so the trial site is unchanged.
//  - Sign in: a short window (trust this computer or not), then Cognito's own page: email, password and a
//    six-digit code from the clinician's authenticator app (the pool requires software-token MFA).
//  - New clinicians (accounts are created by dentomic while sign-ups are closed): after their first sign-in they
//    fill in "About you", practice, areas and plan. Their email is already checked, so the code steps are skipped.
//  - "Start free trial" while signed out: sign-ups are closed during the pilot, so it explains how to join.
//  - Sign out (your name, top right) ends the Cognito session and clears this browser (js/aws-shim.js).
(function () {
  const A = window.dentomicAuth;
  if (!A) return;
  const $a = (id) => document.getElementById(id);
  const escA = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const tokenEmail = () => String((A.user() || {}).email || "").toLowerCase();

  // ---------- the sign-in window
  const ov = document.createElement("div");
  ov.className = "overlay"; ov.id = "awsSigninOverlay"; ov.hidden = true;
  ov.innerHTML = `<div class="dlg si-dlg" role="dialog" aria-modal="true" aria-labelledby="awsSiTitle">
    <div><h3 id="awsSiTitle">Sign in to dentomic</h3><div class="hint">You'll sign in with your email and password, then a six-digit code from your authenticator app.</div></div>
    <div class="si-body">
      <label class="chk" style="display:flex;gap:8px;align-items:flex-start;font-weight:normal"><input type="checkbox" id="awsTrust" style="margin-top:3px">
        <span><b>Keep me signed in on this computer for 30 days</b><br><span class="hint">Only on your own computer. Otherwise you're signed out after 60 minutes without activity, and when the browser closes.</span></span></label>
    </div>
    <div class="actions"><button type="button" class="btn primary" id="awsSiGo">Continue</button><button type="button" class="btn" id="awsSiClose">Close</button><span class="status" id="awsSiStatus" aria-live="polite"></span></div>
  </div>`;
  document.body.appendChild(ov);
  function openSignin() {
    if (A.isSignedIn()) { afterSignIn(true); return; }
    let why = ""; try { why = sessionStorage.getItem("dn_signed_out_reason") || ""; sessionStorage.removeItem("dn_signed_out_reason"); } catch (e) {}
    $a("awsSiStatus").textContent = why === "idle" ? "You were signed out after 60 minutes without activity." : "";
    $a("awsTrust").checked = A.isTrustedDevice();
    ov.hidden = false; setTimeout(() => $a("awsSiGo").focus(), 0);
  }
  $a("awsSiGo").addEventListener("click", () => { $a("awsSiGo").disabled = true; $a("awsSiStatus").textContent = "Opening sign-in…"; A.signIn($a("awsTrust").checked); });
  $a("awsSiClose").addEventListener("click", () => { ov.hidden = true; });
  ov.addEventListener("click", (e) => { if (e.target === ov) ov.hidden = true; });
  ov.addEventListener("keydown", (e) => { if (e.key === "Escape") ov.hidden = true; });
  window.openSignin = openSignin;

  // ---------- "Start free trial" while sign-ups are closed
  const wl = document.createElement("div");
  wl.className = "overlay"; wl.id = "awsWaitlistOverlay"; wl.hidden = true;
  wl.innerHTML = `<div class="dlg" role="dialog" aria-modal="true" aria-labelledby="awsWlTitle" style="width:min(440px,100%)">
    <h3 id="awsWlTitle" style="margin:0">dentomic is in a private pilot</h3>
    <div class="hint">We're opening to a small group of clinicians first. To join, email <a href="mailto:hello@dentomic.co.uk?subject=dentomic%20pilot">hello@dentomic.co.uk</a> with your full name, professional role and GDC number so we can check eligibility and set up your account. Practice details are optional.</div>
    <div class="actions"><button type="button" class="btn primary" id="awsWlSignin">I have an account: sign in</button><button type="button" class="btn" id="awsWlClose">Close</button></div>
  </div>`;
  document.body.appendChild(wl);
  $a("awsWlSignin").addEventListener("click", () => { wl.hidden = true; openSignin(); });
  $a("awsWlClose").addEventListener("click", () => { wl.hidden = true; });
  wl.addEventListener("click", (e) => { if (e.target === wl) wl.hidden = true; });
  const origSignup = window.openSignup;
  window.openSignup = function (opts) {
    if (!A.isSignedIn()) { wl.hidden = false; return; }
    if (opts && opts.preview && origSignup) return origSignup(opts); // the test account's "Try the sign-up steps"
    if (origSignup) return origSignup({ ...(opts || {}), verifiedEmail: tokenEmail() });
  };

  // ---------- after sign-in: new clinicians fill in their details once
  let welcomed = false;
  window.maybeWelcome = function () {
    if (welcomed || !A.isSignedIn()) return;
    if (typeof profile !== "undefined" && profile && profile.onboarded) return;
    const opened = window.openSignup({});
    if (opened === false) {
      ov.hidden = false;
      $a("awsSiStatus").textContent = "This account needs a verified email before you can open the workspace.";
      return;
    }
    welcomed = true;
  };
  function afterSignIn(fromButton) {
    if (typeof profile !== "undefined" && profile && profile.onboarded) { if (window.homeSync) homeSync(); return; }
    if (fromButton || (typeof settingsLoaded !== "undefined" && settingsLoaded)) window.maybeWelcome();
  }

  A.ready().then(() => {
    const on = A.isSignedIn();
    try { on ? localStorage.removeItem("dn_signed_out") : localStorage.setItem("dn_signed_out", "1"); } catch (e) {}
    if (on && typeof profile !== "undefined" && profile && profile.email && tokenEmail() && String(profile.email).toLowerCase() !== tokenEmail()) {
      // This browser held someone else's profile: start clean (their notes were never here; they're on the server).
      try { localStorage.removeItem("dn_profile"); } catch (e) {}
      location.reload(); return;
    }
    if (window.homeSync) homeSync();
    if (on) afterSignIn(false);
  });
})();
