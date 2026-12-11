// Founder rule (11 Dec 2026): every consent form carries all the widely accepted standard risks and benefits for the
// treatment, organised as "Discussed with you at your appointment" and "Other benefits and risks to be aware of".
// Only the tooth or area may leave a standard point out; the AI can neither drop one nor write its own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const ctx = { window: {} }; ctx.window.window = ctx.window;
vm.runInNewContext(read("../frontend/js/consent-teeth.js") + "\n" + read("../frontend/js/consent-library.js"), ctx.window);
const { ConsentTeeth: TH, CONSENT_LIBRARY, CONSENT_LA } = ctx.window;
const src = read("../frontend/js/consent.js");
const slice = src.slice(src.indexOf("  const factsOf = (it) =>"), src.indexOf("  const SEC_NAMES"));
const pointsOf = vm.runInNewContext(slice + "\npointsOf", {
  TH, CONSENT_LA, formById: (id) => CONSENT_LIBRARY.find((f) => f.id === id),
  teethOf: (it) => TH.parse(it.plan), Set, Map, Object, Array,
});
const exo = CONSENT_LIBRARY.find((f) => f.id === "exo");
const item = (over = {}) => ({ formId: "exo", plan: "Extraction LL6", back: [], drop: [], ex: [], sp: [], alt: [], ...over });
const texts = (P) => Object.values(P.out).flat().map((p) => p.text);

test("an extraction form lists every standard risk that applies to a lower back tooth", () => {
  const P = pointsOf(item());
  for (const risk of ["Pain, swelling and bruising", "Infection of the socket", "The tooth or root may break", "Dry socket", "fracture of the jaw", "allergic reaction"])
    assert.ok(texts(P).some((t) => t.includes(risk)), `missing: ${risk}`);
  assert.ok(!texts(P).some((t) => /maxillary sinus/.test(t)), "an upper-tooth risk is left out for a lower tooth");
});

test("the nerve risk on a simple extraction applies to lower wisdom teeth only (founder rule)", () => {
  const nerve = (plan) => texts(pointsOf(item({ plan }))).some((t) => /Inferior dental nerve or lingual nerve damage/.test(t));
  for (const plan of ["Extraction LL8", "Extraction LR8"]) assert.ok(nerve(plan), plan);
  for (const plan of ["Extraction LL6", "Extraction LR7", "Extraction LL5", "Extraction LR4", "Extraction LL3", "Extraction LR1", "Extraction UL8"]) assert.ok(!nerve(plan), plan);
});

test("the AI cannot drop a standard risk or add its own", () => {
  const plain = texts(pointsOf(item()));
  const P = pointsOf(item({ drop: [{ id: "r0", r: "not relevant" }, { id: "c0", r: "not discussed" }], ex: [{ t: "Invented risk of turning green.", sec: "rare", on: true }] }));
  assert.deepEqual(texts(P), plain);
  assert.ok(!texts(P).some((t) => /turning green/.test(t)));
});

test("what the clinician said is kept apart, under its own heading", () => {
  const P = pointsOf(item({ sp: [{ t: "Because the tooth is root filled it may be more brittle.", on: true, src: "ai" }] }));
  assert.equal(P.disc, true);
  assert.equal(P.sp.length, 1);
  assert.match(src, /Discussed with you at your appointment/);
  assert.match(src, /Other benefits and risks to be aware of/);
});

test("risks are grouped as common, rare and very rare, with certainties under Good to know", () => {
  const P = pointsOf(item({ plan: "Extraction LL8" }));
  const where = (re) => Object.entries(P.out).find(([, list]) => list.some((p) => re.test(p.text)))?.[0];
  assert.equal(where(/^Pain, swelling and bruising/), "common");
  assert.equal(where(/^Dry socket/), "common");
  assert.equal(where(/root may break/), "common");
  assert.equal(where(/Inferior dental nerve or lingual nerve damage/), "rare");
  assert.equal(where(/fracture of the jaw/), "veryRare");
  assert.equal(where(/allergic reaction to the local anaesthetic/), "veryRare");
  assert.equal(where(/drift into the gap/), "expect");
  assert.match(src, /Common risks and side effects \(more than 1 in 100 people\)/);
  assert.match(src, /Very rare risks \(fewer than 1 in 10,000 people\)/);
});

test("no form lists a lifespan or upkeep fact as a rare risk", () => {
  for (const f of CONSENT_LIBRARY) for (const r of [...f.rare, ...f.veryRare])
    assert.doesNotMatch(r, /\b(?:last(?:s|ing)? (?:around|10|5)|need(?:s)? replacing|top-ups|retainer wear|by law)\b/i, `${f.id}: ${r}`);
});
