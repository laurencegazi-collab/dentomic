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
