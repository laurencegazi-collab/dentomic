"""Builds dentomic's legal pages from one set of facts (11 December 2026 configuration).
Run: python3 scripts/legal/build_legal.py   (writes into frontend/)
Every factual statement here was checked against the live configuration on 11 Dec 2026; see the DPO pack."""
import sys
sys.path.insert(0, __file__.rsplit("/", 1)[0])
from shell import page, table, ROOT, REPO, FINAL

UPDATED = "11 December 2026"
DPO = 'John Grainger, our Data Protection Officer, at <a href="mailto:dpo@dentomic.co.uk">dpo@dentomic.co.uk</a>'

# ---------------------------------------------------------------- privacy
privacy = page("privacy.html", "Privacy policy", "Privacy policy for dentomic, by Dentomic Ltd.", UPDATED, [
    "dentomic is run by Dentomic Ltd, a UK company. For your dentomic account we are the <b>controller</b> of your personal data.",
    'For patient information in your consultations, your practice (or you) is the controller and we are the <b>processor</b>. We only act on your instructions, under our <a href="dpa.html">data processing agreement</a>.',
    "Notes, transcripts and letters delete themselves after the period you choose: 1, 3, 7 (default), 14 or 30 days. dentomic does not store consultation audio. Photos are not saved.",
    "Consultation audio is transcribed live in the EU and drafting runs in London, with suppliers set not to keep it. We don't sell data or use it for advertising, and neither we nor our suppliers use it to train AI models.",
], f"""
<h2 id="who">1. Who we are</h2>
<p>dentomic is a trading name of Dentomic Ltd, registered in England and Wales, company number 17578887. Our registered office is 71-75 Shelton Street, Covent Garden, London WC2H 9JQ. Dentomic Ltd is registered with the Information Commissioner's Office (ICO), registration reference ZC302109.</p>
<p>For anything about this policy or your data, contact {DPO}. For general help, email <a href="mailto:hello@dentomic.co.uk">hello@dentomic.co.uk</a>. Please don't put patient details in emails to us.</p>

<h2 id="roles">2. Our two roles</h2>
<div class="lg-cards">
  <div><h3>We are the controller</h3><p>For information about <b>clinicians and visitors</b>: your account, sign-in, plan, profile, letterhead, templates, style preferences, and any messages you send us. This policy explains how we handle it.</p></div>
  <div><h3>We are the processor</h3><p>For <b>patient information</b> that passes through dentomic during your consultations. Your practice (or you, if you are the controller for your patients) decides why and how it is used. Our <a href="dpa.html">data processing agreement</a> sets out what we may and may not do with it.</p></div>
</div>
<p><b>Patients:</b> if you were recorded during a dental appointment and have a question about your information, please contact your dental practice first. They are responsible for your records and for answering requests about them. If you contact us, we will pass your request to the practice and help them respond. The practice notice is <a href="patient-notice.html">here</a>.</p>

<h2 id="collect">3. Information we collect about clinicians</h2>
{table(["What", "Examples", "Where it comes from"], [
    ["Account and identity", "Name, email address, GDC number, role or specialty, practice name and address", "You, when your account is set up and in Your profile"],
    ["Sign-in and security", "Password (stored only as a protected hash by our sign-in service), authenticator app settings, sign-in times, IP address, browser type, security logs", "Your device, when you use dentomic"],
    ["Plan and billing", "Plan, billing period, invoices, VAT details. Card details are held by our payment provider, never by us", "You and our payment provider"],
    ["Your settings and content", "Letterhead, logo, example letters you upload, style preferences, your own templates, note retention setting", "You"],
    ["Usage", "Number of notes, letters and recording sessions, so plan limits can be applied", "Generated as you use dentomic"],
    ["Consultation feedback", "Scores and short themes from Rate my consultation, so you can see how you are doing over time. Private to you; no transcript is kept with them", "Generated when you ask for feedback"],
    ["Messages", "Emails and support requests", "You"],
])}
<p>During the private pilot, accounts are set up by us; there is no public sign-up. If you only visit our website, we don't run analytics or advertising trackers. Our servers keep short technical logs (such as IP address and pages requested) to keep the site secure and working.</p>

<h2 id="patients">4. Patient information we process for you</h2>
<p>When you record or dictate a consultation, dentomic turns speech into a transcript and drafts a clinical note. If you ask, it also drafts patient letters and consent forms, charts periodontal readings by voice, checks the note against record-keeping guidance and gives you feedback on the consultation. This information usually includes health information, which is special category data.</p>
<ul>
  <li><b>No patient details fields.</b> dentomic doesn't ask for patient names, dates of birth or contact details. Please avoid adding identifiers that aren't needed.</li>
  <li><b>Audio:</b> your browser streams the consultation audio directly to our transcription supplier's EU service, which returns the words as you speak and keeps no audio or transcript. dentomic does not store the audio. Only the text transcript is saved, with your note.</li>
  <li><b>Drafting:</b> the transcript is sent to Claude Sonnet 4.6 on Amazon Bedrock in London, set to zero data retention. Drafts are suggestions for you to check: dentomic is designed to use only what was said and never to add findings, treatments or advice that weren't.</li>
  <li><b>Photos:</b> photos are prepared in your browser, which removes location, date and device data. You check each photo for faces and other identifying details before adding it. A photo you include is sent with the drafting request and is not saved.</li>
  <li><b>Automatic deletion:</b> each session (transcript, note and letter) is deleted at the end of the period you choose: 1, 3, 7 (default), 14 or 30 days. You can delete a session, or all sessions, at any time. Copy anything you need into your practice's records before it is deleted.</li>
</ul>
<p>Full details, including security measures, are in the <a href="dpa.html">data processing agreement</a>, and our suppliers are listed on the <a href="subprocessors.html">sub-processors</a> page.</p>

<h2 id="why">5. Why we use clinicians' information, and our lawful bases</h2>
{table(["Purpose", "Lawful basis (UK GDPR)"], [
    ["Creating and running your account, providing dentomic, applying your plan, taking payment", "Contract"],
    ["Checking you are a registered dental professional (GDC number)", "Contract and legitimate interests (keeping dentomic for dental professionals)"],
    ["Keeping dentomic secure, preventing fraud and misuse, fixing faults", "Legitimate interests"],
    ["Service emails: sign-in, billing, security and important changes", "Contract and legitimate interests"],
    ["Improving dentomic using usage counts and corrections you choose to send us (not the content of your sessions)", "Legitimate interests"],
    ["Keeping accounting and tax records", "Legal obligation"],
    ["Product news and offers, if you opt in", "Consent (you can opt out at any time)"],
])}
<p>dentomic does not make decisions about you that have legal or similarly significant effects using automated processing alone. AI drafts are suggestions for you to review and edit.</p>
<p><b>Wording corrections.</b> If you tell us that dentomic used the wrong wording (for example, it should say "extraction"), we may build a general wording rule into dentomic for all clinicians. Rules never contain patient information and never carry anything from one clinician's sessions into another's.</p>

<h2 id="share">6. Who we share information with</h2>
<p>We use a small number of suppliers to run dentomic. Each is bound by a contract that limits what it can do with the data. Suppliers that handle patient information are listed, with locations and safeguards, on our <a href="subprocessors.html">sub-processors</a> page.</p>
{table(["Supplier", "What for", "Where"], [
    ["Amazon Web Services", "Hosting, storage, sign-in, service emails, and AI drafting (Amazon Bedrock, Claude Sonnet 4.6)", "London, UK"],
    ["Soniox", "Live transcription of consultation audio", "EU (content); account and billing data may be handled in the United States"],
    ["Stripe", "Payments and invoices, when billing is switched on (clinicians only, never patient information)", "UK, Ireland and United States"],
    ["Our email provider", "Our hello@ and dpo@ mailboxes", "UK and EU"],
])}
<p>We may also share information with professional advisers (such as our accountant and lawyers), and where the law requires it (for example to HMRC, a court or a regulator). If Dentomic Ltd is ever sold or merged, information may transfer to the new owner under the same protections.</p>

<h2 id="transfers">7. International transfers</h2>
<p>dentomic's hosting, storage and AI drafting stay in London. Consultation audio is transcribed in the EU; the UK's adequacy regulations cover transfers to the EEA. Our transcription supplier is a US company: its EU service keeps audio and transcripts in the EU, while account, usage and billing information about our account (which contains no patient information) may be handled in the United States under the safeguards in our agreement with it. Stripe, when switched on, may handle clinicians' payment information in the United States under its own transfer safeguards. Contact us for a copy of the safeguards relevant to your data.</p>

<h2 id="keep">8. How long we keep information</h2>
{table(["Information", "How long"], [
    ["Sessions: transcripts, notes and letters", "The period you choose (1, 3, 7, 14 or 30 days; 7 by default), or until you delete them. Removed from our live systems within a day of that time. Encrypted backups of our database are overwritten within a further 7 days"],
    ["Consultation audio", "Not stored by dentomic. Our transcription supplier keeps no audio or transcript from live transcription"],
    ["AI drafting requests", "Not kept: Amazon Bedrock is set to zero data retention and request logging is off"],
    ["Photos", "Not saved"],
    ["Account, profile, templates and settings", "While your account is open, then deleted within 90 days of it closing"],
    ["Consultation feedback scores and themes", "While your account is open, or until you delete them, then deleted within 90 days of it closing"],
    ["Operational logs (no patient content)", "30 days"],
    ["Security and audit logs, such as sign-in, access and deletion records (no patient content)", "12 months"],
    ["Waiting list emails", "Until we invite you or you ask us to remove you"],
    ["Invoices and accounting records", "6 years after the end of the financial year they relate to, as UK law requires"],
])}

<h2 id="security">9. How we protect information</h2>
<ul>
  <li>Data is encrypted in transit and at rest, and hosted in London.</li>
  <li>Sign-in needs your password and a code from an authenticator app every time (multi-factor authentication is required).</li>
  <li>You are signed out after 60 minutes of inactivity (you can change this) and when the browser closes, unless you mark the device as trusted (up to 30 days).</li>
  <li>Each clinician's sessions are private to their own account; this is tested before every release. Access to our systems is limited to the people who need it, protected by multi-factor authentication and recorded in an audit trail.</li>
  <li>Dentomic Ltd holds Cyber Essentials certification.</li>
  <li>If a personal data breach happens, we will act quickly to contain it and tell affected customers, and the ICO where required.</li>
</ul>

<h2 id="rights">10. Your rights</h2>
<p>You have the right to ask for a copy of your personal data, and to ask us to correct it, delete it, restrict or object to how we use it, or move it to another service. You can withdraw consent (for example to marketing emails) at any time. Most account details can be changed in Your profile. For anything else, contact {DPO}. We will respond within one month.</p>

<h2 id="complaints">11. Complaints</h2>
<p>If you are unhappy with how we have handled your information, please contact us first so we can put it right. We will acknowledge your complaint within 30 days. You can also complain to the Information Commissioner's Office at <a href="https://ico.org.uk/make-a-complaint/">ico.org.uk/make-a-complaint</a> or on 0303 123 1113.</p>

<h2 id="changes">12. Changes to this policy</h2>
<p>We will update this page when our practices change and change the date at the top. If a change materially affects you, we will tell you by email or in dentomic before it takes effect.</p>
""")

# ---------------------------------------------------------------- sub-processors
subprocessors = page("subprocessors.html", "Sub-processors", "Suppliers that process patient information for dentomic.", UPDATED, [
    "These are the only suppliers that process patient information for dentomic.",
    "We give customers at least 30 days' notice before adding or replacing one, so you can object.",
], f"""
<h2 id="current">1. Current sub-processors</h2>
{table(["Sub-processor", "What it does", "Where the data is processed", "Retention and safeguards"], [
    ["Amazon Web Services EMEA SARL (Amazon Web Services)", "Hosting (AWS Amplify, AWS Lambda, Amazon API Gateway), the session database (Amazon DynamoDB), sign-in (Amazon Cognito), encryption keys (AWS KMS), monitoring (Amazon CloudWatch)", "London, UK (eu-west-2)", "Sessions deleted at the end of the chosen period; database backups overwritten within a further 7 days. AWS Data Processing Addendum"],
    ["Amazon Web Services EMEA SARL (Amazon Bedrock)", "AI drafting with Anthropic's Claude Sonnet 4.6, called in the London region only", "London, UK (eu-west-2)", "Account set to zero data retention; model request logging off. Prompts and outputs are not used to train models and are not shared with the model provider. AWS Data Processing Addendum"],
    ["Soniox, Inc.", "Live speech-to-text: the browser streams audio to Soniox's EU service with a single-use key that expires after one minute", "European Union (audio and transcripts). Account, usage and billing metadata, which contains no patient information, may be processed in the United States", "No audio or transcript is stored from live transcription; not used for training. Soniox data processing agreement (signed 8 December 2026); UK adequacy regulations for the EU"],
])}

<h2 id="standby">2. On standby, not currently used</h2>
{table(["Supplier", "What it would do", "Status"], [
    ["Stripe Payments Europe Ltd", "Taking payments from clinicians (never patient information)", "Not yet switched on. Stripe is a supplier for our own billing, not a sub-processor of patient information"],
])}

<h2 id="changes">3. Changes</h2>
<p>We will tell customers at least 30 days before adding or replacing a sub-processor, by email and on this page, so you can object under our <a href="dpa.html">data processing agreement</a>. Questions: {DPO}.</p>
""")

# ---------------------------------------------------------------- cookies
cookies = page("cookies.html", "Cookie policy", "How dentomic uses cookies and browser storage.", UPDATED, [
    "dentomic doesn't use advertising or analytics cookies, and doesn't track you across other websites.",
    "We only store what dentomic needs to work: keeping you signed in securely and remembering your settings. That's why there is no cookie banner.",
    "Fonts and the PDF library are served from our own site, so no third party learns that you visited.",
], """
<h2 id="what">1. Cookies and browser storage</h2>
<p>Cookies are small files a website saves on your device. Websites can also save information in your browser's local or session storage, which works in a similar way. This policy covers all of them. Under UK law (the Privacy and Electronic Communications Regulations, as amended by the Data (Use and Access) Act 2025), storage that is strictly necessary to provide a service you have asked for, including signing in securely and preventing fraud, doesn't need your consent.</p>

<h2 id="stores">2. What dentomic stores</h2>
""" + table(["Name", "Type", "What it does", "How long"], [
    ["dn_rt", "Session storage, or local storage on a trusted device", "Keeps you signed in securely", "Until you sign out or close the browser. Trusted devices: up to 30 days"],
    ["dn_trust, dn_trust_next", "Local and session storage", "Remembers whether you marked this device as trusted", "Until you sign out or clear it"],
    ["dn_pkce, dn_state", "Session storage", "Protects the sign-in step against forgery", "Until sign-in completes"],
    ["dn_idle_min", "Local storage", "Your chosen inactivity sign-out time", "Until you clear it"],
    ["dn_signed_out, dn_signed_out_reason", "Local storage", "Remembers that you signed out, and why, so the home page shows instead of your workspace", "Until you sign in again"],
    ["dn_profile, dn_style, dn_theme, dn_view", "Local storage", "Your profile, style and display preferences, so the app loads quickly. Your account copy is kept on our servers", "Until you sign out or clear it"],
    ["dn_mytpl", "Local storage", "A local copy of your own templates", "Until you sign out or clear it"],
    ["dn_mic, dn_sonic_mode, dn_sonic_vocab", "Local storage", "Your microphone choice and dictation settings", "Until you clear it"],
    ["dn_sessions_open", "Local storage", "Whether the sessions panel is open", "Until you clear it"],
    ["Cognito sign-in cookies (for example XSRF-TOKEN)", "Cookies on our sign-in page (dentomic-auth.auth.eu-west-2.amazoncognito.com)", "Run the secure sign-in page and protect it against forgery", "Your sign-in session"],
]) + """
<p>None of these are used for advertising or to track you on other sites. Patient information is not kept in browser storage after you sign out.</p>

<h2 id="third">3. Third parties</h2>
<p>Stripe (our payment provider), when billing is switched on, may set cookies when you subscribe or manage billing, to process payments and prevent fraud. These are strictly necessary for payment. See Stripe's cookie information.</p>
<p>dentomic serves its own fonts and PDF library, so they aren't loaded from other companies' servers.</p>

<h2 id="manage">4. Managing storage</h2>
<p>You can delete cookies and site data at any time in your browser settings. If you do, you will be signed out, your device will no longer be trusted, and local settings (such as your microphone choice) will reset. Your account, profile and templates stay safe on our servers.</p>

<h2 id="changes">5. Changes</h2>
<p>If we ever add cookies that need your consent, such as analytics, we will update this policy and ask for your consent first. Questions: <a href="mailto:dpo@dentomic.co.uk">dpo@dentomic.co.uk</a>.</p>
""")

# ---------------------------------------------------------------- patient notice
patient = page("patient-notice.html", "Patient recording notice", "Information for dental patients whose appointment is recorded with dentomic, and a template for practices.", UPDATED, [
    "For patients: what happens if your dentist uses dentomic to help write up your appointment.",
    "For practices: wording to display or adapt, and a short script to use before recording.",
], f"""
<h2 id="patients">1. For patients</h2>
<p>Your dental practice uses dentomic, a digital tool, to help prepare its records of your appointment. With your agreement, your dentist may record the conversation so the words can be turned into text and used to prepare a draft note, letter or consent form.</p>
<ul>
  <li><b>Your dentist checks everything.</b> The tool prepares a draft. A member of your dental team checks and corrects it before it goes into your records or is sent to you.</li>
  <li><b>The recording is not kept.</b> The sound is turned into text as you speak, within the EU, and is not stored. The written draft is deleted from dentomic within 30 days at most (backup copies are overwritten within a further week), after your dentist has copied what they need into your records.</li>
  <li><b>It stays private.</b> Your information is used only to prepare your records. It is not sold, not used for advertising and not used to train AI.</li>
  <li><b>You can say no.</b> You can ask your dentist not to record, or to stop recording, at any time. It won't affect your care: your dentist will write the notes in the usual way.</li>
</ul>
<p>Your dental practice is responsible for your records. For questions or to use your data protection rights (for example to see your records), please ask the practice. You can also contact Dentomic Ltd's Data Protection Officer at <a href="mailto:dpo@dentomic.co.uk">dpo@dentomic.co.uk</a>, and you have the right to complain to the Information Commissioner's Office (<a href="https://ico.org.uk/make-a-complaint/">ico.org.uk/make-a-complaint</a>).</p>

<h2 id="practices">2. For practices: wording to display</h2>
<p>Practices are the controller of patient information and decide how to inform patients. You can display section 1 as it is, or adapt it. Before using it, add your practice name and how patients can contact you, and make sure it matches your own privacy notice.</p>
<p><b>Short version for a waiting-room sign or appointment confirmation:</b> "We may use a secure digital tool to help write up your appointment. With your agreement, the conversation is turned into text to prepare a draft, which your dentist checks. The recording isn't kept. You can say no at any time. Ask us for details."</p>

<h2 id="script">3. For practices: what to say before recording</h2>
<blockquote>"I use a tool that turns our conversation into text to help me write up your notes. The recording isn't kept, and I check everything before it goes in your records. Is that all right with you? You can ask me to stop at any time."</blockquote>
<ul>
  <li>If the patient says no, or seems unsure, don't record. Write your notes in the usual way.</li>
  <li>Record the patient's decision in line with your practice's process.</li>
  <li>Avoid saying unnecessary identifiers (such as full names or dates of birth) while recording.</li>
  <li>Stop recording if the conversation moves to something the patient wouldn't expect to be recorded, or if someone else joins who hasn't agreed.</li>
</ul>
""")

for name, content in {"privacy.html": privacy, "subprocessors.html": subprocessors, "cookies.html": cookies, "patient-notice.html": patient}.items():
    open(ROOT + name, "w", encoding="utf-8").write(content)
    print("wrote", name, len(content))

# ---------------------------------------------------------------- DPA
dpa = page("dpa.html", "Data processing agreement", "Data processing agreement between Dentomic Ltd and dentomic customers (UK GDPR Article 28).", UPDATED, [
    "This agreement covers patient information processed when you use dentomic. You (or your practice) are the <b>controller</b>, and Dentomic Ltd is the <b>processor</b>.",
    "We only process patient information to provide dentomic to you, on your instructions. We never use it to train AI models, sell it, or use it for our own purposes.",
    'It meets the requirements of Article 28 of the UK GDPR. It forms part of our <a href="terms.html">terms of service</a> and applies automatically when you use dentomic. A signed copy is available on request.',
], f"""
<h2 id="parties">1. Parties and scope</h2>
<p>This data processing agreement ("DPA") is between Dentomic Ltd (company number 17578887, registered office 71-75 Shelton Street, Covent Garden, London WC2H 9JQ) ("dentomic", "we", "processor") and the clinician or practice that has accepted our terms of service ("you", "controller").</p>
<p>It applies to personal data that dentomic processes for you when you use the service ("Customer Personal Data"). Information about your own dentomic account is covered by our <a href="privacy.html">privacy policy</a> instead.</p>
<p>If you are an associate or other clinician using dentomic for patients of a practice, you confirm that you are either a controller of that patient information yourself or authorised by the practice to enter into this DPA for it.</p>
<p>Terms such as "controller", "processor", "personal data", "special category data", "personal data breach" and "data subject" have the meanings given in the UK GDPR and the Data Protection Act 2018 ("Data Protection Law").</p>

<h2 id="instructions">2. Processing on your instructions</h2>
<p>We will process Customer Personal Data only on your documented instructions, including as set out in this DPA, our terms of service and the settings you choose in dentomic (such as your retention period), unless the law requires otherwise (in which case we will tell you first, unless the law forbids it). We will tell you straight away if we believe an instruction breaks Data Protection Law.</p>
<p>We will not use Customer Personal Data to train AI models, for advertising, or for any purpose of our own, and we will not sell it. General wording rules we build into dentomic from clinicians' feedback never contain Customer Personal Data.</p>

<h2 id="you">3. Your responsibilities</h2>
<p>You are responsible for having a lawful basis for the processing (for health information, usually Article 6(1)(e) or (f) and Article 9(2)(h) UK GDPR), and for telling patients about the recording and use of AI in your privacy information. Our <a href="patient-notice.html">patient recording notice</a> can help.</p>
<p>You will not record a patient who has objected, and you will not enter more patient identifiers than are needed. You are responsible for reviewing what dentomic drafts and for transferring what you need into your practice's records before sessions are deleted automatically.</p>

<h2 id="security">4. Confidentiality and security</h2>
<p>We will make sure anyone authorised to process Customer Personal Data is bound by a duty of confidentiality. We will put in place and keep up appropriate technical and organisational measures to protect Customer Personal Data, as required by Article 32 UK GDPR, including the measures in <a href="#s2">Schedule 2</a>. We may improve these measures over time, but will not reduce the overall level of protection.</p>

<h2 id="subs">5. Sub-processors</h2>
<p>You give us general authorisation to use the sub-processors listed in <a href="#s3">Schedule 3</a> and on our <a href="subprocessors.html">sub-processors</a> page.</p>
<p>We will give you at least 30 days' notice, by email or in dentomic, before adding or replacing a sub-processor. If you object on reasonable data protection grounds, we will discuss it with you. If we can't resolve it, you may end your subscription and receive a refund of any unused prepaid fees.</p>
<p>We will put a written contract in place with each sub-processor giving at least the same level of protection as this DPA. We remain responsible to you for our sub-processors' performance.</p>

<h2 id="transfers">6. International transfers</h2>
<p>We will only transfer Customer Personal Data outside the UK where Data Protection Law allows it: to a country covered by UK adequacy regulations, or under appropriate safeguards such as the ICO's International Data Transfer Agreement or the International Data Transfer Addendum to the EU Standard Contractual Clauses, supported by a transfer risk assessment. At the date above, Customer Personal Data is processed in the UK (London) and, for live transcription, in the European Union.</p>

<h2 id="help">7. Helping you</h2>
<p><b>Data subject requests:</b> if a patient contacts us directly, we will pass the request to you without undue delay and will not respond ourselves unless you instruct us to. We will help you respond, taking into account that dentomic does not store patient names and deletes sessions automatically.</p>
<p><b>Assessments:</b> we will give you reasonable information and help with security, data protection impact assessments and any prior consultation with the ICO.</p>

<h2 id="breach">8. Personal data breaches</h2>
<p>We will tell you without undue delay, and in any case within 48 hours, after becoming aware of a personal data breach affecting Customer Personal Data. We will give you the information you reasonably need to meet your own obligations, including what happened, the data and patients likely to be affected, the likely consequences and what we are doing about it, and we will add to it as we learn more. We will take reasonable steps to contain the breach and reduce its effects.</p>

<h2 id="deletion">9. Deletion</h2>
<p>Sessions (transcript, note and letter) are deleted automatically at the end of the retention period you choose (1, 3, 7, 14 or 30 days; 7 by default), and removed from our live systems within a day of that time. Encrypted database backups are overwritten within a further 7 days. dentomic does not store consultation audio. A later save cannot extend a session's deletion date. You can delete sessions at any time.</p>
<p>When your account ends, we will delete any remaining Customer Personal Data within 30 days (and backups within a further 7 days), unless the law requires us to keep it. Because dentomic is not a records system, it is your responsibility to copy anything you need before then. On request we will confirm deletion in writing.</p>

<h2 id="audits">10. Audits and information</h2>
<p>We will make available the information reasonably needed to show we comply with this DPA and Article 28 UK GDPR, including completed security questionnaires and summaries of our measures and test results. Where that is not enough, you may carry out an audit (yourself or through an independent auditor bound by confidentiality) up to once a year, on 30 days' notice, during business hours and at your own cost, or at any time after a personal data breach affecting your data.</p>

<h2 id="terms">11. Liability, term and precedence</h2>
<p>Each party's liability under this DPA is subject to the limits in the terms of service, except where Data Protection Law doesn't allow them. This DPA lasts for as long as we process Customer Personal Data for you. If this DPA conflicts with the terms of service about personal data, this DPA prevails. It is governed by the law of England and Wales.</p>

<h2 id="s1">Schedule 1: Details of the processing</h2>
{table(["Item", "Details"], [
    ["Subject matter", "Providing dentomic: transcribing dental consultations and drafting clinical documents from them"],
    ["Duration", "For each session, the retention period chosen by the clinician (1 to 30 days; default 7), plus up to 7 days in encrypted backups; in any case no longer than the subscription plus 30 days (plus backups)"],
    ["Nature and purpose", "Live transcription of consultations and dictation; drafting clinical notes, patient letters and consent forms; voice-controlled periodontal charting; checking notes against record-keeping guidance; feedback on the consultation for the clinician; applying the clinician's templates and style; temporary storage so the clinician can review, edit and copy the documents"],
    ["Types of personal data", "Transcripts of consultations; health information including dental and medical history, symptoms, findings, diagnoses and treatment plans; anything said during the consultation (which may include names or other details if spoken); clinical photos the clinician chooses to include in a letter (metadata removed, checked by the clinician for faces, not stored). Consultation audio is streamed for transcription and not stored"],
    ["Special category data", "Yes: health data"],
    ["Data subjects", "Patients; people accompanying them; practice team members mentioned or heard in consultations"],
])}

<h2 id="s2">Schedule 2: Security measures</h2>
<ul>
  <li><b>Hosting:</b> Amazon Web Services, London region. Data is encrypted in transit (TLS 1.2 or higher) and at rest (AWS KMS for the session database).</li>
  <li><b>AI drafting:</b> Claude Sonnet 4.6 on Amazon Bedrock, called in London only; the account is set to zero data retention and request logging is off. A fixed instruction on our servers tells the model to use only what was said and never to invent findings, teeth, medicines, allergies, consent or advice. Drafts must be reviewed by the clinician.</li>
  <li><b>Transcription:</b> the browser streams audio to Soniox's EU service using a single-use key that expires after one minute and is limited to one session; our long-lived key never leaves our servers. No audio is stored.</li>
  <li><b>Data minimisation:</b> no patient details fields; photos prepared in the browser to remove metadata and checked by the clinician for faces; photos not stored; no patient content in logs.</li>
  <li><b>Retention:</b> automatic deletion as in Schedule 1, enforced on the server so a later save cannot extend it, with a nightly deletion run that raises an alert if it cannot prove deletion.</li>
  <li><b>Access control:</b> each clinician's sessions are available only to their own account, checked by automated tests before each release. Clinician sign-in needs a password (at least 12 characters) and an authenticator app code every time. Sign-out after 60 minutes of inactivity by default and when the browser closes, unless the device is marked as trusted (up to 30 days).</li>
  <li><b>Administrative access:</b> limited to authorised personnel, through single sign-on with multi-factor authentication, using roles that cannot read stored patient content, and recorded by AWS CloudTrail.</li>
  <li><b>Monitoring and response:</b> AWS GuardDuty threat detection with high-severity alerts by email, IAM Access Analyzer, budget alarms, security headers and a strict content security policy on the web app, and a documented process for handling personal data breaches.</li>
  <li><b>Assurance:</b> Cyber Essentials certification; automated security scanning of the AWS accounts.</li>
</ul>

<h2 id="s3">Schedule 3: Sub-processors</h2>
{table(["Sub-processor", "Purpose", "Location of processing", "Retention by the sub-processor"], [
    ["Amazon Web Services EMEA SARL", "Hosting, storage, sign-in, monitoring", "United Kingdom (London)", "As set by dentomic (Schedule 1)"],
    ["Amazon Web Services EMEA SARL — Amazon Bedrock", "AI drafting with Claude Sonnet 4.6", "United Kingdom (London)", "None: zero data retention mode, request logging off"],
    ["Soniox, Inc.", "Live speech-to-text transcription", "European Union (account and billing metadata, without patient information, may be processed in the United States)", "None for live transcription"],
])}
<p>For a signed copy of this DPA, or to be told about sub-processor changes, email <a href="mailto:dpo@dentomic.co.uk">dpo@dentomic.co.uk</a>.</p>
""")
open(ROOT + "dpa.html", "w", encoding="utf-8").write(dpa); print("wrote dpa.html", len(dpa))

# ---------------------------------------------------------------- terms: targeted updates to the published text
import re
from shell import LINKS, DRAFT
t = open(REPO + "reference/legal-2026-11-21/terms.html", encoding="utf-8").read()
def sub(old, new):
    global t
    assert old in t, old[:60]
    t = t.replace(old, new, 1)
sub('<p class="lg-meta">Last updated 21 November 2026</p>', f'<p class="lg-meta">Last updated {UPDATED}</p>' + ('' if FINAL else '\n' + DRAFT.format(date=UPDATED)))
sub('<p class="lg-key">dentomic is a documentation tool. It is not a medical device and does not diagnose, recommend treatment, or give clinical advice.</p>',
    '<p class="lg-key">dentomic is a documentation tool. It is not a medical device and does not diagnose, recommend treatment, or give clinical advice. It is designed to record only what was said, and never to add findings, treatments or advice that weren\'t.</p>')
sub('<li><b>Note analysis</b>', '<li><b>Pilot:</b> during the private pilot, dentomic is available by invitation. Any charges for the pilot are agreed with you in writing.</li>\n  <li><b>Note analysis</b>')
sub('Your practice, or you, is the controller of patient information; we process it on your behalf under our <a href="dpa.html">data processing agreement</a>.</p>',
    'Your practice, or you, is the controller of patient information; we process it on your behalf under our <a href="dpa.html">data processing agreement</a>. Our <a href="patient-notice.html">patient recording notice</a> has wording you can use.</p>')
sub("<li>upload photos showing a patient's face, or try to get around the face check;</li>",
    "<li>add photos showing a patient's face or other identifying features (you must check each photo before adding it);</li>")
t = re.sub(r'<nav aria-label="Legal">.*?</nav>', '<nav aria-label="Legal">' + "".join(f'<a href="{h}"{" aria-current=\"page\"" if h == "terms.html" else ""}>{x}</a>' for h, x in LINKS) + '<a href="mailto:hello@dentomic.co.uk">hello@dentomic.co.uk</a></nav>', t, count=1, flags=re.S)
open(ROOT + "terms.html", "w", encoding="utf-8").write(t); print("wrote terms.html", len(t))
