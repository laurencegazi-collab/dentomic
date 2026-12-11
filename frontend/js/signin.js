// ================= Account menu, sign out and sign in =================
// Clicking your name (top right) opens a small menu: Your profile, Plans and billing, and Sign out.
// Signing out returns to the public home page (js/landing.js); "Sign in" there brings you back.
// Live (AWS) version: Sign out ends the Amazon Cognito session, and Sign in emails a 6-digit code (Cognito,
// sent from hello@dentomic.co.uk via SES). Trial site: nothing can be emailed, so the code is shown on screen,
// and signing out only hides the account in this browser (your profile and sessions stay saved).
(function () {
  const $s = (id) => document.getElementById(id);
  const escS = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const btn = $s("profileBtn"); if (!btn) return;
  const KEY = "dn_signed_out";
  const prof = () => (typeof profile !== "undefined" && profile ? profile : {});
  const setOut = (on) => { try { on ? localStorage.setItem(KEY, "1") : localStorage.removeItem(KEY); } catch (e) {} };

  // ---------- the menu under your name
  const menu = document.createElement("div");
  menu.className = "acct-menu"; menu.id = "acctMenu"; menu.hidden = true; menu.setAttribute("role", "menu");
  document.body.appendChild(menu);
  btn.setAttribute("aria-haspopup", "menu"); btn.setAttribute("aria-expanded", "false");
  function openMenu() {
    const p = prof(), name = String(p.name || "").trim() || "Your account";
    menu.innerHTML = `<div class="am-head"><b>${escS(name)}</b>${p.email ? `<span>${escS(p.email)}</span>` : ""}</div>
      <button type="button" role="menuitem" data-am="profile">Your profile</button>
      <button type="button" role="menuitem" data-am="billing">Plans and billing</button>
      <div class="am-sep" role="separator"></div>
      <button type="button" role="menuitem" data-am="signout">Sign out</button>`;
    const r = btn.getBoundingClientRect();
    menu.style.top = `${r.bottom + 6}px`; menu.style.right = `${Math.max(8, window.innerWidth - r.right)}px`;
    menu.hidden = false; btn.setAttribute("aria-expanded", "true");
    menu.querySelector("button").focus();
  }
  function closeMenu() { if (menu.hidden) return; menu.hidden = true; btn.setAttribute("aria-expanded", "false"); }
  // Capture phase, so the old "open the profile straight away" click doesn't run as well.
  btn.addEventListener("click", (e) => {
    e.stopImmediatePropagation();
    if (document.body.classList.contains("corp-on")) return; // the corporate account has no clinician profile
    menu.hidden ? openMenu() : closeMenu();
  }, true);
  document.addEventListener("click", (e) => { if (!menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) closeMenu(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !menu.hidden) { closeMenu(); btn.focus(); } });
  window.addEventListener("resize", closeMenu);
  menu.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = [...menu.querySelectorAll("button")], i = items.indexOf(document.activeElement);
    items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus();
  });
  menu.addEventListener("click", (e) => {
    const b = e.target.closest("[data-am]"); if (!b) return;
    closeMenu();
    if (b.dataset.am === "profile" && typeof openProfile === "function") openProfile();
    else if (b.dataset.am === "billing" && typeof openAccount === "function") openAccount();
    else if (b.dataset.am === "signout") signOut();
  });

  // ---------- sign out
  function recording() { return !!document.querySelector(".btn.rec.on"); }
  function signOut() {
    if (recording()) { alertBox("Stop the recording first", "A consultation is still recording. Stop it before you sign out, so the note can be drafted."); return; }
    setOut(true);
    if (typeof closeProfile === "function") closeProfile();
    if (window.goHome) goHome();
    if (window.homeSync) homeSync();
    window.scrollTo({ top: 0 });
  }
  window.dnSignOut = signOut;

  // ---------- sign in (a small window: email, then the 6-digit code)
  const ov = document.createElement("div");
  ov.className = "overlay"; ov.id = "signinOverlay"; ov.hidden = true;
  ov.innerHTML = `<div class="dlg si-dlg" role="dialog" aria-modal="true" aria-labelledby="siTitle">
    <div><h3 id="siTitle">Sign in to dentomic</h3><div class="hint" id="siSub"></div></div>
    <div class="si-body" id="siBody"></div>
    <div class="actions"><button type="button" class="btn primary" id="siNext">Send code</button><button type="button" class="btn" id="siClose">Close</button><span class="status" id="siStatus" aria-live="polite"></span></div>
    <div class="hint si-new">New to dentomic? <button type="button" class="btn link" id="siTrial">Start a free trial</button></div>
  </div>`;
  document.body.appendChild(ov);
  let step = 1, email = "", code = "", tries = 0;
  const say = (m, err) => { if (typeof setStatus === "function") setStatus("siStatus", m, err); };
  const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
  const newCode = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return String(a[0] % 1000000).padStart(6, "0"); };
  function render() {
    say("");
    if (step === 1) {
      $s("siSub").textContent = "We'll email you a 6-digit code. No password needed.";
      $s("siBody").innerHTML = `<label for="siEmail">Email<input type="email" id="siEmail" autocomplete="email" value="${escS(email)}" placeholder="hello@dentomic.co.uk"></label>`;
      $s("siNext").textContent = "Send code";
      setTimeout(() => $s("siEmail").focus(), 0);
    } else {
      $s("siSub").innerHTML = `Enter the code we sent to <b>${escS(email)}</b>.`;
      $s("siBody").innerHTML = `<label for="siCode">6-digit code<input type="text" id="siCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000"></label>
        <div class="si-trialcode">Trial site: emails can't be sent from here, so your code is <b>${code}</b>.</div>
        <button type="button" class="btn link" id="siBack">Use a different email</button>`;
      $s("siNext").textContent = "Sign in";
      setTimeout(() => $s("siCode").focus(), 0);
    }
  }
  function next() {
    if (step === 1) {
      email = ($s("siEmail").value || "").trim();
      if (!emailOk(email)) { say("Enter the email address you registered with.", true); return; }
      const p = prof();
      // Trial site: the only account is the one saved in this browser.
      if (!p.onboarded || (p.email && p.email.toLowerCase() !== email.toLowerCase())) { say("There's no dentomic account for that email in this browser. Check the address, or start a free trial.", true); return; }
      code = newCode(); tries = 0; step = 2; render();
    } else {
      const c = ($s("siCode").value || "").replace(/\D/g, "");
      if (c !== code) { tries++; if (tries >= 5) { step = 1; render(); say("Too many tries. Ask for a new code.", true); } else say("That code isn't right. Check it and try again.", true); return; }
      setOut(false); ov.hidden = true;
      if (window.homeSync) homeSync();
      window.scrollTo({ top: 0 });
    }
  }
  function openSignin() {
    const p = prof();
    email = p.email || ""; step = 1; render(); ov.hidden = false;
  }
  window.openSignin = openSignin;
  $s("siNext").addEventListener("click", next);
  $s("siClose").addEventListener("click", () => { ov.hidden = true; });
  $s("siTrial").addEventListener("click", () => { ov.hidden = true; if (window.landingTrial) landingTrial(); });
  ov.addEventListener("click", (e) => { if (e.target === ov) ov.hidden = true; if (e.target.id === "siBack") { step = 1; render(); } });
  ov.addEventListener("keydown", (e) => { if (e.key === "Escape") ov.hidden = true; if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); next(); } });
  ov.addEventListener("input", (e) => { if (e.target.id === "siCode") { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 6); if (e.target.value.length === 6) next(); } });

  // A small message window (instead of the browser's alert, which would block the page).
  function alertBox(title, text) {
    const a = document.createElement("div"); a.className = "overlay";
    a.innerHTML = `<div class="dlg" role="alertdialog" aria-modal="true" style="width:min(420px,100%)"><h3 style="margin:0">${escS(title)}</h3><div class="hint">${escS(text)}</div><div class="actions"><button type="button" class="btn primary">OK</button></div></div>`;
    document.body.appendChild(a); const ok = a.querySelector("button"); ok.focus();
    ok.addEventListener("click", () => a.remove());
  }
})();
