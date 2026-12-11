// Referral drafts: evidence joined with "..." is accepted only when every part was said; a valid referral is kept
// when another draft fails; a later cancellation still withholds the referral. Fictional transcripts only.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src = readFileSync(new URL('../frontend/js/workspace-2026.js', import.meta.url), 'utf8');
const start = src.indexOf('  const tokens='), end = src.indexOf('  async function prepare(');
assert.ok(start > 0 && end > start);
const body = src.slice(start, end).replace(/  function preparePrompt[\s\S]*?\n  function quotedTurns/, '  function quotedTurns');
const api = vm.runInNewContext(body + '\n({evidenceFound, validated})', {});
const tx = "So I'd recommend you see a specialist for this procedure. Would that be okay with you? Um, I guess. " +
  "So I'll do that referral for you, and that'll be to the endodontist in Richmond. Is that endocare? That's endocare. " +
  "Root canal required is for the upper right 7.";
const joined = "So I'd recommend you see a specialist for this procedure... So I'll do that referral for you... That's endocare";
const draft = 'Dear Colleague,\n\nThank you for seeing this patient for endodontic assessment of UR7.';
test('joined verbatim excerpts count as evidence', () => {
  assert.equal(api.evidenceFound(tx, joined), true);
  assert.equal(api.evidenceFound(tx, "So I'd recommend you see a specialist... and the patient agreed to it"), false);
  assert.equal(api.evidenceFound(tx, "That's endocare... Is that endocare?"), false, 'a short fragment alone is not evidence');
});
test('a valid referral is kept when the other draft cannot be verified', () => {
  const withheld = [];
  const items = api.validated({documents: [
    {type: 'referral', quote: joined, draft},
    {type: 'summary', quote: 'You need a crown on the lower left tooth', draft: 'Dear patient'},
  ]}, tx, withheld);
  assert.equal(items.map(i => i.type).join(), 'referral');
  assert.match(withheld[0], /could not be verified/);
});
test('nothing verifiable still raises an error', () => {
  assert.throws(() => api.validated({documents: [{type: 'referral', quote: 'invented words nobody ever said here', draft}]}, tx, []), /unverified_draft_evidence/);
});
test('a later cancellation after a joined quote still withholds the referral', () => {
  const labelled = "Dentist: So I'd recommend you see a specialist for this procedure.\nDentist: So I'll do that referral for you to the endodontist.\nPatient: Please cancel the referral, I do not want it.";
  const withheld = [];
  const items = api.validated({documents: [{type: 'referral', quote: "So I'd recommend you see a specialist for this procedure... So I'll do that referral for you", draft}]}, labelled, withheld);
  assert.equal(items.length, 0);
  assert.match(withheld[0], /withheld/);
});
test('drafts that state the patient agreed are rejected', () => {
  assert.throws(() => api.validated({documents: [{type: 'referral', quote: joined, draft: draft + ' The patient agreed to the referral.'}]}, tx, []), /unverified_draft_evidence/);
});
