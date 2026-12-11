// The seven-day rule, in one place, so the data function and the nightly purge cannot
// disagree about what expires and when.
//
// Two things used to be decided by the client and are now decided here:
//   1. WHEN the clock started. `createdAt` arrived in the request body, and the expiry was
//      recomputed from it on every save. A client that sent a later createdAt on each save
//      pushed the expiry out indefinitely. The clock now starts from a server timestamp
//      written once, on first write, and never updated.
//   2. WHETHER a document expires at all. Exemption was granted on a client-declared
//      `type: "settings"` or `type: "rating"`, so any note could opt out of deletion by
//      labelling itself. Exemption is now decided by where the document lives, and any
//      document naming a recording expires regardless of what it calls itself.
export const DAY = 86_400;
// Notes, transcripts and letters: the clinician chooses 1, 3, 7 (default), 14 or 30 days.
// MAX_DAYS is the ceiling the server enforces whatever the client sends. Audio stays at 7 days
// (S3 lifecycle) whatever the note's period.
export const MAX_DAYS = 30;
export const DEFAULT_DAYS = 7;
export const RETENTION_CHOICES = Object.freeze([1, 3, 7, 14, 30]);
// Any value outside the allowed choices falls back to the default, never to the ceiling.
export const clampRetention = (v) => RETENTION_CHOICES.includes(Number(v)) ? Number(v) : DEFAULT_DAYS;

// Collections that are a library by design: the clinician's own templates and the practice
// SOPs. They hold wording, not consultations, and are not on the seven-day clock.
const LIBRARY_COLLECTIONS = new Set(["templates", "sops"]);

// Reserved document ids inside a clinician's `user` collection. Everything else there is a
// consultation record and expires.
const SETTINGS_ID = "settings";
const RATING_PREFIX = "rating#";

// Unambiguous consultation artefacts. A document carrying any of these is a clinical record
// whatever its declared type, so it can never be exempt.
const CONSULTATION_KEYS = ["audioSessions", "audioSession", "transcript"];

export function namesRecording(data) {
  if (!data || typeof data !== "object") return false;
  if (Array.isArray(data.audioSessions) && data.audioSessions.length) return true;
  return !!data.audioSession;
}

export function hasConsultationContent(data) {
  if (!data || typeof data !== "object") return false;
  return CONSULTATION_KEYS.some((k) => {
    const v = data[k];
    return Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && v !== "";
  });
}

// What is this document, and is it on the clock?
// Returns { kind, exempt, reason }.
export function classify(col, sk, data) {
  if (LIBRARY_COLLECTIONS.has(col)) {
    if (hasConsultationContent(data)) return { kind: "library", exempt: false, reason: "consultation_content_in_library" };
    return { kind: "library", exempt: true, reason: "library_collection" };
  }
  if (col !== "user") return { kind: "unknown", exempt: false, reason: "unknown_collection" };

  if (sk === SETTINGS_ID) {
    if (!validSettings(data)) return { kind: "note", exempt: false, reason: "invalid_settings_schema" };
    return { kind: "settings", exempt: true, reason: "reserved_id" };
  }
  if ((String(sk || "").startsWith(RATING_PREFIX) || /^r\d{10,16}(?:_\d+)?$/.test(String(sk || "")))) {
    if (!validRating(data)) return { kind: "note", exempt: false, reason: "invalid_rating_schema" };
    return { kind: "rating", exempt: true, reason: "reserved_prefix" };
  }
  return { kind: "note", exempt: false, reason: "consultation_record" };
}

// The expiry for a document whose clock started at `createdAt` (epoch seconds, server-set).
// A record found without an expiry is put on the default period, never the ceiling: when in doubt, keep less.
export const expiryFrom = (createdAt) => Math.floor(createdAt) + DEFAULT_DAYS * DAY;

// Used by the purge to re-derive the right expiry for a record that already exists, and to
// spot records that somehow carry an expiry further out than the rule allows.
export function expiryIsSound(item, nowSec) {
  const { expiresAt, cAt } = item || {};
  if (!expiresAt) return true;
  const started = Number(cAt);
  const ceiling = (Number.isFinite(started) ? started : nowSec) + MAX_DAYS * DAY;
  return expiresAt <= ceiling;
}

// Match the actual frontend payload, including historical rating IDs. Free-text
// preferences/templates remain a residual privacy risk, not a patient-data detector.
const schema = (d, fields) => !!d && typeof d === "object" && !Array.isArray(d) && Object.entries(d).every(([k,v]) => Object.hasOwn(fields,k) && fields[k](v));
const str = n => v => typeof v === 'string' && v.length <= n;
const bool = v => typeof v === 'boolean';
const num = (a,b) => v => typeof v === 'number' && Number.isFinite(v) && v>=a && v<=b;
const arr = (n,f) => v => Array.isArray(v) && v.length<=n && v.every(f);
const obj = fields => v => schema(v,fields);
const practiceProfile = obj({practice:str(120),practiceAddress:str(400),practicePhone:str(40),
  practiceEmail:str(160),practiceWeb:str(160),referralContacts:str(1600),referralDefaults:str(1600),
  letterAddress:str(400),letterHeader:str(200),letterFooter:str(500),logo:str(400000),logoPos:str(10)});
const profile = obj({...Object.fromEntries(Object.entries({name:80,practice:120,detail:20,defaultMode:20,signoff:40,styleExamples:16500,styleNotes:2000,letterAddress:400,letterHeader:200,letterFooter:500,logo:400000,logoPos:10,notation:10,group:30,gdc:7,role:20,email:160,practicePhone:40,practiceEmail:160,practiceWeb:160,practiceAddress:400,qualifications:120,referralContacts:1600,referralDefaults:1600,plan:20}).map(([k,n])=>[k,str(n)])),styleLetters:arr(4,obj({name:str(120),text:str(4000)})),hiddenTpls:arr(100,str(120)),specialties:arr(100,str(120)),testProfile:v=>v===null||bool(v),presetDone:bool,abbrev:bool,onboarded:bool,emailVerified:bool,profileReminderDismissed:bool,otherPractices:arr(3,practiceProfile)});
const template = obj({id:str(20),name:str(80),treatment:bool,instructions:str(3000),updatedAt:str(40),sections:arr(100,obj({id:str(20),heading:str(120),instruction:str(600),lines:arr(100,obj({text:str(200),always:bool}))}))});
const consent = obj({id:str(24),baseId:str(24),title:str(100),keywords:str(300),la:bool,what:str(2000),...Object.fromEntries(['benefits','common','rare','alternatives'].map(k=>[k,arr(25,str(600))]))});
const style = obj({paused:bool,rules:arr(30,obj({id:str(40),text:str(200),kind:str(20),example:str(160),n:num(0,1e9),on:bool,at:str(40)}))});
export const validSettings = d => d?.type==='settings' && schema(d,{type:v=>v==='settings',retentionDays:v=>[1,2,3,7,14,30].includes(v),keepWords:arr(300,str(120)),betaSOP:bool,profile,myTemplates:arr(100,template),myConsent:arr(60,consent),style});
const scores = obj(Object.fromEntries(Object.entries({rapport:15,listening:15,questions:15,explaining:15,coverage:30,close:10,medical:30,reasoning:15,planning:15}).map(([k,n])=>[k,v=>v===null||num(0,n)(v)])));
export const validRating = d => schema(d,{type:v=>v==='rating',rating:v=>Number.isInteger(v)&&v>=1&&v<=5,score:v=>Number.isInteger(v)&&v>=1&&v<=5,at:v=>str(40)(v)&&Number.isFinite(Date.parse(v)),dow:num(0,6),hour:num(0,24),tpl:v=>typeof v==='string'&&/^[\w-]{0,120}$/.test(v),total:num(0,100),dictation:bool,scores:v=>v===null||scores(v),themes:arr(4,str(100)),strengths:arr(4,str(100)),legacy:bool,rubric:str(40),medicalWeight:v=>[5,10,15].includes(v),scoreStatus:v=>["complete","qualified"].includes(v)}) && (d.type==='rating'||Number.isInteger(d.rating)||Number.isInteger(d.score));
