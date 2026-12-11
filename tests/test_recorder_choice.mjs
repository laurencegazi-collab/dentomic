// With Soniox configured the app must stream to Soniox EU, never fall back to the chunked audio-upload recorder.
// app.js boot() prefers DentomicChunked whenever DENTOMIC_API.transcribeUrl exists, so the shim must withhold it.
// A full headless check is in tests/never-invent/check-recorder.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const shim = readFileSync(new URL("../frontend/js/aws-shim.js", import.meta.url), "utf8");
const app = readFileSync(new URL("../frontend/js/app.js", import.meta.url), "utf8");
test("the shim withholds the chunked recorder when Soniox is configured", () => {
  assert.match(shim, /window\.DENTOMIC_API = C\.transcription === "soniox" \? null :/);
});
test("boot() only picks the chunked recorder when DENTOMIC_API offers it", () => {
  assert.match(app, /else if \(window\.DENTOMIC_API && window\.DENTOMIC_API\.transcribeUrl && window\.DentomicChunked/);
});
test("Soniox dictation is what the shim returns for soniox", () => {
  assert.match(shim, /C\.transcription === "soniox" \? makeSonioxDictation\(\) : makeDictation\(\)/);
});
