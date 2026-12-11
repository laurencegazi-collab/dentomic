// Founder language rules (claude/dentomic-language-rules.md). Wording only; quotes are never changed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ctx = { globalThis: {} }; ctx.window = ctx;
vm.runInNewContext(readFileSync(new URL("../frontend/js/clinical-language.js", import.meta.url), "utf8"), ctx);
const L = ctx.DnClinicalLanguage;

test("R001: 'wobble the tooth out' becomes extraction wording", () => {
  assert.equal(L.check("UR6 wobbled out under LA.").fixed, "UR6 extracted under LA.");
  assert.equal(L.check("Plan to wobble the tooth out next week.").fixed, "Plan to extract the tooth next week.");
  assert.equal(L.check("Wobbling the teeth out today.").fixed, "Extracting the teeth today.");
});

test("R001 never rewrites the patient's own quoted words", () => {
  const q = 'Patient said "just wobble it out".';
  assert.equal(L.check(q).fixed, q);
});

test("language rules change wording only: no clinical facts are added", () => {
  const out = L.check("UR6 wobbled out.").fixed;
  for (const w of ["anaesthetic", "LA", "suture", "consent", "haemostasis"]) assert.ok(!out.includes(w), `did not add ${w}`);
});
