// ================= Layout: the Templates window and chart tooltips =================
// My templates, the SOP set and the record-keeping criteria live in one window, opened from the top bar,
// so the clinical note and the patient letter keep the main page.
(function () {
  // Clinician view: My templates, Dentomic templates, SOP set. Corporate management view: Group templates and
  // Dentomic templates only (a corporate account has no templates of its own and doesn't write notes).
  const ALL_SEGS = ["group", "mine", "criteria", "sops"];
  const CLIN_SEGS = ["mine", "criteria", "sops"], CORP_SEGS = ["group", "criteria"];
  const corpOn = () => document.body.classList.contains("corp-on");
  let SEGS = CLIN_SEGS;
  let seg = "mine", opener = null;
  function setSeg(name) {
    SEGS = corpOn() ? CORP_SEGS : CLIN_SEGS;
    ALL_SEGS.forEach((n) => { if (!SEGS.includes(n)) $("panel-" + n).hidden = true; });
    seg = SEGS.includes(name) ? name : SEGS[0];
    if (seg === "group" && typeof renderGroupTemplates === "function") renderGroupTemplates();
    document.querySelectorAll("#tplOverlay .seg [data-seg]").forEach((b) => b.setAttribute("aria-selected", b.dataset.seg === seg ? "true" : "false"));
    SEGS.forEach((n) => { $("panel-" + n).hidden = n !== seg; });
    if (seg === "criteria" && typeof renderCriteria === "function") renderCriteria();
    if (seg === "sops" && typeof renderSopBank === "function") renderSopBank();
    $("tplOverlay").querySelector(".tw-body").scrollTop = 0;
  }
  function openTemplates(name) {
    if ($("tplOverlay").hidden) opener = document.activeElement;
    $("tplOverlay").hidden = false; document.body.classList.add("tw-open");
    setSeg(name || (corpOn() ? "group" : seg === "group" ? "mine" : seg));
    setTimeout(() => { const b = $("tplOverlay").querySelector(`.seg [data-seg="${seg}"]`); if (b) b.focus({ preventScroll: true }); }, 30);
  }
  function closeTemplates() {
    if ($("tplOverlay").hidden) return;
    $("tplOverlay").hidden = true;
    if ($("perfOverlay").hidden) document.body.classList.remove("tw-open");
    if (opener && opener.focus) opener.focus({ preventScroll: true });
  }
  window.openTemplates = openTemplates; window.closeTemplates = closeTemplates;
  $("tplBtn").addEventListener("click", () => openTemplates());
  $("tplClose").addEventListener("click", closeTemplates);
  $("tplOverlay").addEventListener("click", (e) => { if (e.target === $("tplOverlay")) closeTemplates(); const b = e.target.closest(".seg [data-seg]"); if (b) setSeg(b.dataset.seg); });
  $("tplOverlay").addEventListener("keydown", (e) => {
    if (e.key === "Escape") { closeTemplates(); return; }
    const b = e.target.closest(".seg [data-seg]"); if (!b || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    const i = SEGS.indexOf(b.dataset.seg), next = SEGS[(i + (e.key === "ArrowRight" ? 1 : SEGS.length - 1)) % SEGS.length];
    setSeg(next); $("tplOverlay").querySelector(`.seg [data-seg="${next}"]`).focus();
  });

  // Tooltips for chart marks: anything with data-tip shows it beside the pointer.
  const tip = $("chartTip");
  document.addEventListener("pointerover", (e) => { const t = e.target.closest && e.target.closest("[data-tip]"); if (!t) return; tip.textContent = t.getAttribute("data-tip"); tip.hidden = false; });
  document.addEventListener("pointermove", (e) => {
    if (tip.hidden) return;
    if (!(e.target.closest && e.target.closest("[data-tip]"))) { tip.hidden = true; return; }
    const r = tip.getBoundingClientRect(), x = Math.min(e.clientX + 14, window.innerWidth - r.width - 8), y = e.clientY - r.height - 12 < 8 ? e.clientY + 18 : e.clientY - r.height - 12;
    tip.style.left = x + "px"; tip.style.top = y + "px";
  });
  document.addEventListener("pointerout", (e) => { if (e.target.closest && e.target.closest("[data-tip]") && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest("[data-tip]"))) tip.hidden = true; });
})();

/* ===== Home: a nearly empty landing page, opened from the Dentomic name ===== */
(function () {
  const $h = (id) => document.getElementById(id);
  // Signed in = registered (profile.onboarded) and not signed out (js/signin.js). Signed-out visitors get the
  // public home page (js/landing.js) instead of the greeting.
  const previewOut = () => { try { return localStorage.getItem("dn_signed_out") === "1"; } catch (e) { return false; } };
  const signedIn = () => typeof profile !== "undefined" && !!profile && !!profile.onboarded && !previewOut();
  window.dnSignedIn = signedIn; window.dnPreviewOut = previewOut;
  function homeSync() {
    const out = !signedIn();
    document.body.classList.toggle("signed-out", out);
    // Home for a signed-in clinician is the public page with the app bar on top; this keeps the two
    // in step when the state changes while home is open (signing out, or finishing the welcome).
    document.body.classList.toggle("landing-on", !out && !$h("homeView").hidden);
    if (out && $h("homeView").hidden) { $h("homeView").hidden = false; document.body.classList.add("home-on"); }
    if (window.landingSync) landingSync();
    const corp = document.body.classList.contains("corp-on");
    const nm = corp ? (window.CORP_USER_NAME || "Dr Ian Gordon") : (typeof profile !== "undefined" && profile && profile.name) ? String(profile.name).trim() : "";
    // Title and first name only: "Dr Laurence Gazi" -> "Dr. Laurence"
    const m = nm.match(/^(dr|prof|mr|mrs|ms|miss|mx)\.?\s+(\S+)/i);
    const short = !nm ? "" : corp ? (m ? m[2] : nm.split(/\s+/)[0]) : m ? `${m[1][0].toUpperCase() + m[1].slice(1).toLowerCase()}${/^(dr|prof)$/i.test(m[1]) ? "." : ""} ${m[2]}` : nm.split(/\s+/)[0];
    // Greeting by the clinician's local time: morning until 12, afternoon until 6pm, evening after (and before 5am).
    const hr = new Date().getHours(), part = hr >= 5 && hr < 12 ? "morning" : hr >= 12 && hr < 18 ? "afternoon" : "evening";
    const w = $h("homeWelcome"); if (w) w.textContent = short ? `Good ${part}, ${short}. Ready to get started?` : `Good ${part}. Ready to get started?`;
    // Signed in, home is the same page a visitor sees, so the hero carries the greeting in place of
    // the strapline and its button starts a session rather than a trial.
    const eb = document.querySelector("#homeLanding .hp-eyebrow");
    if (eb) eb.textContent = out ? "The next generation AI scribe" : (w ? w.textContent : eb.textContent);
    const hcta = document.querySelector("#homeLanding .hp-cta-lg");
    if (hcta) hcta.innerHTML = (out ? "Try dentomic for free " : "New session ") + '<span aria-hidden="true">&#8594;</span>';
    // The home button: a new session for clinicians, the group dashboard for the corporate account.
    const nb = $h("homeNew"); if (nb) nb.innerHTML = corp ? 'Open group dashboard' : '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M10 4v12M4 10h12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>New session';
  }
  function showHome() {
    homeSync();
    $h("homeView").hidden = false; document.body.classList.add("home-on"); micSync();
    // The public page itself is home for a signed-in clinician too: the app bar stays at the top of it
    // (css/theme-2026.css), so the only difference from a visitor's view is the name in place of the trial button.
    document.body.classList.toggle("landing-on", signedIn());
    const cur = $h("ssCurrent"); if (cur) cur.dataset.prev = cur.textContent;
    window.scrollTo({ top: 0 });
  }
  function hideHome() { if (!signedIn()) return; $h("homeView").hidden = true; document.body.classList.remove("home-on", "landing-on"); micSync(); }
  // The microphone is opened for the level meter, which belongs to a session: on the home page there is
  // nothing to record, and holding it open there lights the browser's recording indicator before the
  // clinician has asked for anything. js/app.js watches for this.
  function micSync() { if (typeof window.dnMicSync === "function") try { window.dnMicSync(); } catch (e) {} }
  window.showHome = showHome; window.hideHome = hideHome; window.homeSync = homeSync;
  // The dentomic name always goes home, from anywhere: open windows are closed first. In the corporate view,
  // home is the first page of the group dashboard.
  function goHome() {
    if (window.closeTemplates) closeTemplates();
    if (window.closeProfile) closeProfile();
    ["perfOverlay", "planOverlay", "accountOverlay", "rateScrim"].forEach((id) => { const el = $h(id); if (el) el.hidden = true; });
    document.body.classList.remove("drawer-open", "tw-open", "rate-open");
    showHome(); // the corporate account gets its own greeting and a button to the group dashboard
    // Home means the top of the page, not whichever view (Product, Security, Pricing) was last open.
    if (window.landingView) landingView("home");
  }
  window.goHome = goHome;
  // A window (Templates, My performance) can sit over the name: a click where the name is still goes home.
  document.addEventListener("click", (e) => {
    if (e.target.closest && e.target.closest("#homeBtn")) return;
    const r = $h("homeBtn").getBoundingClientRect();
    if (!r.width || e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
    if (e.target.closest && e.target.closest("button, a, input, select, textarea, label, [role=button], [data-tp], [data-style]")) return;
    e.preventDefault(); e.stopPropagation(); goHome();
  }, true);
  const brand = $h("homeBtn");
  brand.addEventListener("click", goHome);
  brand.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); goHome(); } });
  // "Sessions" in the bar: straight back to the working area from anywhere on the page.
  const sess = $h("tbSessions");
  if (sess) sess.addEventListener("click", () => {
    if (window.closeProfile) closeProfile();
    if (window.closeTemplates) closeTemplates();
    hideHome();
    window.scrollTo({ top: 0 });
  });
  $h("homeNew").addEventListener("click", () => {
    hideHome();
    if (document.body.classList.contains("corp-on")) { if (window.corpTab) corpTab("audit"); window.scrollTo({ top: 0 }); return; }
    $h("ssNew").click();
  });
  // Leaving home: starting a session or opening a saved one.
  $h("ssNew").addEventListener("click", hideHome, true);
  $h("savedList").addEventListener("click", (e) => { const b = e.target.closest('[data-act="open"]'); if (b) hideHome(); }, true);
  showHome(); // the site opens on the home page
  // Keep the greeting right if the page is left open across 12pm or 6pm.
  setInterval(() => { if (!$h("homeView").hidden) homeSync(); }, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !$h("homeView").hidden) homeSync(); });
})();
