// Check-ups: the examination mark follows the share of core parts heard and the total is capped (founder, 11 Dec).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
const rate = readFileSync(new URL('../frontend/js/rate.js', import.meta.url), 'utf8');
const cut = (a, b) => rate.slice(rate.indexOf(a), rate.indexOf(b, rate.indexOf(a)));
const normQ = text => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const lens = vm.runInNewContext(cut('  const RUBRIC_VERSION', '  const BANDS') + cut('  const S = ', '  async function analyse') +
  cut('  function validateLens', '  window.dentomicValidateLens') + '\n({validateLens,CATS})', {normQ});
const endo = JSON.parse(readFileSync(new URL('./referral/endo-ur7.json', import.meta.url), 'utf8')).tx;
const full = endo + ' Right, let me feel around your neck and jaw joints, all normal, extra-oral fine. Your tongue, cheeks and the floor of your mouth look healthy, no signs of oral cancer. Gum scores, BPE is one in every sextant. The rest of your teeth look good and your fillings are sound.';
function allMet(tr) {
  const quote = 'So I\'d recommend you see a specialist for this procedure';
  const criteria = Object.fromEntries(lens.CATS.map(({id}) => [id, {status: 'met', quote}]));
  criteria.medical = {status: 'met', reviewer: 'clinician', quote: 'Do you take any tablets? Uh, no, I don\'t. And you\'re not allergic to anything? I\'m not.'};
  return {mode: 'conversation', criteria, strengths: [], improvements: []};
}
test('a brief check-up derailed by one complaint scores in the lower range', () => {
  const r = lens.validateLens({id: 'exam_recall', name: 'Recall'}, endo, allMet(endo));
  assert.equal(r.examCheck.heard.length, 1);
  assert.equal(r.examCheck.cap, 44);
  assert.ok(r.total <= 44, String(r.total));
  assert.equal(r.scores.coverage, 5);
  assert.equal(r.evidence.medical.status, 'met');
});
test('a check-up with every core part heard is not capped', () => {
  const r = lens.validateLens({id: 'exam_recall', name: 'Recall'}, full, allMet(full));
  assert.equal(r.examCheck.missing.length, 0);
  assert.equal(r.examCheck.cap, 100);
  assert.ok(r.total > 90, String(r.total));
});
test('urgent appointments are not held to the check-up list', () => {
  const r = lens.validateLens({id: 'exam_urgent', name: 'Urgent'}, endo, allMet(endo));
  assert.equal(r.examCheck, null);
});
