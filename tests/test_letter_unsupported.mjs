// Never invent: undocumented urgency or outcome phrases in patient letters are flagged for the clinician.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const src = readFileSync(new URL("../frontend/js/app.js", import.meta.url), "utf8");
const code = src.slice(src.indexOf("const LETTER_UNSUPPORTED"), src.indexOf("function buildSummaryPrompt"));
const ctx = {}; vm.runInNewContext(code + "\nthis.letterUnsupported = letterUnsupported;", ctx);
const L = (t, note) => ctx.letterUnsupported([{ paragraphs: [t] }], note);

test("urgency the note does not contain is flagged (seen once in five live runs, 11 Dec)", () => {
  assert.deepEqual([...L("There is no rush to decide today.", "Patient wishes to think about it.")], ["no rush"]);
  assert.deepEqual([...L("Please call us as soon as possible.", "Patient to contact the practice.")], ["as soon as possible"]);
});
test("outcome promises the note does not contain are flagged", () => {
  assert.deepEqual([...L("This should leave your teeth looking cleaner.", "Plan: scale and polish.")], ["should leave your teeth"]);
});
test("phrases the clinician recorded are not flagged", () => {
  assert.equal(L("There is no rush to decide.", "Told the patient there is no rush.").length, 0);
  assert.equal(L("Thank you for coming in.", "Routine examination.").length, 0);
});
