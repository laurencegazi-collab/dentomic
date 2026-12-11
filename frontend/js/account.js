// Account: the free plan, the Premium week and subscription.
// 25 Nov 2026: there is no 14-day free trial any more. A new account starts on Free (AI notes, one hour of
// recording a day) with everything in Premium unlocked for its first week, then one 24-hour Premium unlock
// a month (js/plans.js). The server's "trial" state is that Premium week.
// On the AWS version this talks to the backend (GET /account, Stripe Checkout and the Stripe customer
// portal). On the claude.ai trial site there is no billing, so the Account area runs as a preview with a
// simulated 7-day Premium week and no payment.

let acct = null;          // the account capability (null = preview)
let acctView = null;      // { state, access, daysLeft, trialEndsAt, currentPeriodEnd, cancelAtPeriodEnd, canManage, billingReady }
let acctPreview = false;
const DAY_MS = 86400000;
const fmtLong = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric" }); };

// The trial site runs as the full version: plans and pricing aren't decided yet, so there is no countdown.
function previewView() {
  return { state: "full", access: true, billingReady: false, canManage: false, preview: true };
}
function previewTrialView() {
  let start = 0;
  try { start = +localStorage.getItem("dn_trial_start") || 0; if (!start) { start = Date.now(); localStorage.setItem("dn_trial_start", String(start)); } } catch (e) { start = Date.now(); }
  const ends = start + 7 * DAY_MS, left = Math.ceil((ends - Date.now()) / DAY_MS);
  return { state: left > 0 ? "trial" : "trial_ended", access: true, daysLeft: Math.max(0, left), trialEndsAt: new Date(ends).toISOString(), billingReady: false, canManage: false, preview: true };
}

// Access is only ever blocked by the server's answer; the preview never blocks.
function accessBlocked() { return !!(acctView && !acctView.preview && acctView.access === false); }
function accountBlocked(msg) { if (acctView && !acctView.preview) { acctView.access = false; if (acctView.state === "trial" || acctView.state === "subscribed") acctView.state = "trial_ended"; } renderAccountChrome(msg); }

async function refreshAccount() {
  if (acctPreview) { acctView = previewView(); renderAccountChrome(); return acctView; }
  try { acctView = await acct.get(); } catch (e) { if (!acctView) acctView = null; }
  renderAccountChrome();
  return acctView;
}

function stateLine(v) {
  if (!v) return { chip: "Account", text: "Account details can't be loaded right now." };
  switch (v.state) {
    case "free": return { chip: "Account", text: "Free access. No subscription needed on this account." };
    case "full": return { chip: "Full version", text: "Full version, with every feature included." };
    case "trial": return { chip: `Premium week · ${v.daysLeft} ${v.daysLeft === 1 ? "day" : "days"} left`, text: `Your first week has everything in Premium unlocked, with no limit on recording. It ends on ${fmtLong(v.trialEndsAt)}, after which your account carries on free with AI clinical notes.` };
    case "subscribed": return { chip: "Subscribed", text: v.cancelAtPeriodEnd ? `Your subscription is cancelled and ends on ${fmtLong(v.currentPeriodEnd)}. You can restart it in Manage billing.` : `Your subscription is active${v.currentPeriodEnd ? ` and renews on ${fmtLong(v.currentPeriodEnd)}` : ""}.` };
    case "past_due": return { chip: "Payment due", text: "Your last payment didn't go through. Update your card in Manage billing to keep your access." };
    case "lapsed": return { chip: "Subscription ended", text: "Your subscription has ended. Subscribe again to keep recording and drafting. Your saved notes, profile and templates are still here." };
    default: return { chip: "On Free", text: `Your Premium week ended${v.trialEndsAt ? ` on ${fmtLong(v.trialEndsAt)}` : ""}. You're on Free: AI clinical notes within the free plan's daily fair use allowance, and one 24-hour Premium unlock a month. Subscribe for everything in Premium.` };
  }
}

function renderAccountChrome(msg) {
  const v = acctView, L = stateLine(v);
  const btn = $("accountBtn");
  btn.hidden = false;
  btn.textContent = L.chip;
  btn.classList.toggle("warn", !!v && !v.preview && (v.access === false || v.state === "past_due" || (v.state === "trial" && v.daysLeft <= 2)));
  const ban = $("accessBanner");
  let show = false, html = "";
  if (v && !v.preview && v.access === false) { show = true; html = `<strong>${esc(msg || L.text)}</strong>`; }
  else if (v && !v.preview && v.state === "past_due") { show = true; html = `<strong>Payment problem.</strong> ${esc(L.text)}`; }
  else if (v && !v.preview && v.state === "trial" && v.daysLeft <= 2) { show = true; html = `<strong>Your Premium week ends in ${v.daysLeft} ${v.daysLeft === 1 ? "day" : "days"}.</strong> Subscribe to keep letters, consent forms and unlimited recording.`; }
  ban.hidden = !show;
  if (show) ban.innerHTML = `<div>${html}</div><button type="button" class="btn small primary" data-open-account>${v.state === "past_due" ? "Manage billing" : "Subscribe"}</button>`;
  if (!$("accountOverlay").hidden) renderAccountPanel();
}

function renderAccountPanel() {
  const v = acctView, L = stateLine(v);
  $("acEmail").textContent = acct && acct.email ? acct.email() : "";
  $("acEmailRow").hidden = !$("acEmail").textContent;
  $("acState").textContent = L.text;
  $("acPreview").hidden = !acctPreview;
  const canSub = v && ["trial", "trial_ended", "lapsed"].includes(v.state);
  const canManage = v && v.canManage;
  $("acSubscribe").hidden = !canSub;
  $("acSubscribe").textContent = v && v.state === "trial" ? "Subscribe now" : "Subscribe";
  $("acSubscribe").disabled = !!v && !v.billingReady;
  $("acManage").hidden = !canManage;
  $("acNote").textContent = !v ? "" : v.state === "full" ? "" : acctPreview ? "This is a preview. On the live site, Subscribe opens Stripe's secure payment page." :
    !v.billingReady && canSub ? "Subscriptions open soon. Your account carries on free in the meantime." :
    v.state === "trial" ? "Subscribe any time: you won't be charged until your Premium week ends. Payment is taken on Stripe's secure page." :
    canSub ? "Payment is taken on Stripe's secure page. You can cancel at any time." :
    canManage ? "Change your card, download invoices or cancel on Stripe's secure page." : "";
}

function openAccount() {
  setStatus("acStatus", "");
  $("accountOverlay").hidden = false;
  renderAccountPanel();
  refreshAccount();
  $("acClose").focus();
}
$("accountBtn").addEventListener("click", openAccount);
$("acClose").addEventListener("click", () => { $("accountOverlay").hidden = true; });
$("accountOverlay").addEventListener("keydown", (e) => { if (e.key === "Escape") $("accountOverlay").hidden = true; });
$("acProfile").addEventListener("click", () => { $("accountOverlay").hidden = true; openProfile(); });
document.addEventListener("click", (e) => { if (e.target.closest("[data-open-account]")) openAccount(); });

async function goBilling(kind) {
  if (acctPreview) { setStatus("acStatus", "Payments run on the live (AWS) version once Stripe is connected."); return; }
  const b = kind === "manage" ? $("acManage") : $("acSubscribe");
  b.disabled = true; setStatus("acStatus", spin("Opening Stripe's secure page…"), false, true);
  try { await (kind === "manage" ? acct.manage() : acct.subscribe()); }
  catch (e) { b.disabled = false; setStatus("acStatus", (e && e.message) || "That didn't work. Try again in a minute.", true); }
}
$("acSubscribe").addEventListener("click", () => goBilling("subscribe"));
$("acManage").addEventListener("click", () => goBilling("manage"));

// Coming back from Stripe.
function handleBillingReturn() {
  const q = new URLSearchParams(location.search), b = q.get("billing");
  if (!b) return;
  q.delete("billing");
  history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash);
  if (b === "success") {
    setStatus("status", "Thank you. Your subscription is being set up.");
    let tries = 0;
    const poll = async () => { const v = await refreshAccount(); if (v && (v.state === "subscribed" || v.state === "free")) { setStatus("status", "Subscription active. Thank you for subscribing to dentomic."); return; } if (++tries < 10) setTimeout(poll, 3000); };
    poll();
  } else if (b === "cancel") setStatus("status", "Subscription not started. You can subscribe any time from Account.");
}

(function bootAccount(tries) {
  if (!(window.claude && typeof window.claude.use === "function")) { if (tries < 30) setTimeout(() => bootAccount(tries + 1), 100); else { acctPreview = true; refreshAccount(); } return; }
  claude.use("account").then((a) => {
    acct = a; acctPreview = !a;
    refreshAccount().then(handleBillingReturn);
    if (a) setInterval(() => { if (document.visibilityState === "visible") refreshAccount(); }, 15 * 60000);
  }).catch(() => { acctPreview = true; refreshAccount(); });
})(0);
