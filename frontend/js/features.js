// ================= Feature switches =================
// Corporate management (the Clinician / Corporate switch, Dr Ian Gordon's dashboard, the named clinician audit,
// the exam template report, the anonymous group learning overview, group gold-standard templates, dental group
// joining at sign-up and in Your profile, and dental group pricing) is switched off for now: dentomic is
// clinician only. All of its code is kept. To bring it back, set this to true.
window.DENTOMIC_CORPORATE = false;
if (!window.DENTOMIC_CORPORATE) document.documentElement.classList.add("no-corp");

// Transcription on the AWS version (js/transcribe.js, aws/README.md): set transcribeUrl to the deployed function's
// address and getToken to return the signed-in clinician's Cognito ID token. Left null on the claude.ai trial
// site, which uses the browser's dictation instead.
window.DENTOMIC_API = window.DENTOMIC_API || null; // e.g. { transcribeUrl: "https://….lambda-url.eu-west-2.on.aws/", getToken: async () => idToken }

// ================= Pilot scope (Dec 2026) =================
// The pilot covers recording, transcript, clinical notes, patient letters and templates only. Lens / Rate my
// consultation, Analyse note, consent forms, medicines, perio voice charting and coaching are hidden here and
// refused by the server (PILOT_FEATURES on the AI function). Set to false to bring them back.
// 11 Dec 2026: the founder switched every feature on for the pilot. Set to true to hide everything except notes, letters and templates.
window.DENTOMIC_PILOT = false;
if (window.DENTOMIC_PILOT) {
  document.documentElement.classList.add("pilot");
  const css = `
    html.pilot .dn-tool:has(#dnLensStatus), html.pilot .dn-tool:has(#dnCheckNote), html.pilot .dn-tool:has(#dnOpenConsent),
    html.pilot label.dn-auto-check, html.pilot #tab-consent, html.pilot #panel-consent, html.pilot #tab-rx, html.pilot #panel-rx,
    html.pilot #tab-perio, html.pilot #panel-perio, html.pilot #coachTop, html.pilot #coachBox, html.pilot #ratePanel,
    html.pilot #rateScrim, html.pilot #rateHead, html.pilot #rateNote, html.pilot #rateInfo { display: none !important; }
    .dn-live-transcript { margin: 8px 0 0; padding: 8px 10px; max-height: 7.5em; overflow-y: auto; border-radius: 8px;
      background: rgba(120,150,190,.08); font-size: 13px; line-height: 1.45; white-space: pre-wrap; }
    .dn-live-provisional { opacity: .55; }`;
  const add = () => { const st = document.createElement("style"); st.id = "dn-pilot-style"; st.textContent = css; document.head.appendChild(st);
    const auto = document.getElementById("anticipateAuto"); if (auto) auto.checked = false; };
  if (document.head) add(); else document.addEventListener("DOMContentLoaded", add);
  document.addEventListener("DOMContentLoaded", () => { const auto = document.getElementById("anticipateAuto"); if (auto) { auto.checked = false; auto.disabled = true; } });
}
