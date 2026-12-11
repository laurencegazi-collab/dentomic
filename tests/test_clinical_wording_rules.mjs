// Founder wording rules R002-R005 (11 Dec): in every note prompt, and narration in a drafted note is flagged.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const ctx = {}; vm.runInNewContext(readFileSync(new URL('../frontend/js/clinical-language.js', import.meta.url), 'utf8'), ctx);
const L = ctx.DnClinicalLanguage;
test('rules R002 to R005 are in the drafting instructions', () => {
  const s = L.instructions('');
  for (const id of ['R002', 'R003', 'R004', 'R005']) assert.ok(s.includes(id), id);
  assert.match(s, /\?caries into pulp/); assert.match(s, /radiolucency/); assert.match(s, /due \(last taken/);
});
test('narration, lay radiograph wording and transcript commentary are flagged for review', () => {
  const w = L.check('Clinician stated decay appears to reach the nerve. Extensive dark area seen. Type not explicitly stated in transcript.').waffle.map(x => x.toLowerCase());
  for (const x of ['clinician stated', 'dark area', 'not explicitly stated in transcript']) assert.ok(w.includes(x), x);
});
test('the patient\'s own quoted words are not flagged', () => {
  assert.equal(L.check('Pt reports "the dentist said there was a dark area".').waffle.length, 0);
});
test('a clean clinical line is not flagged', () => {
  assert.equal(L.check('?Caries into pulp UR7. Large radiolucency UR7 extending to the pulp. Radiographs due (last taken 2024), taken today.').waffle.length, 0);
});
test('R004: an interval becomes the year when the appointment date is set, and only then', () => {
  const app = readFileSync(new URL('../frontend/js/app.js', import.meta.url), 'utf8');
  const src = app.slice(app.indexOf('function lastTakenYear'), app.indexOf('function proFixFields'));
  const run = (date, text) => vm.runInNewContext(src + '\nlastTakenYear(t)', { t: text, $: () => ({ value: date }) });
  assert.equal(run('2026-12-11', 'Bitewings due (last taken 2 years ago), taken today.'), 'Bitewings due (last taken 2024), taken today.');
  assert.equal(run('', 'Bitewings due (last taken 2 years ago), taken today.'), 'Bitewings due (last taken 2 years ago), taken today.');
  assert.equal(run('2026-12-11', 'Last visit 6 months ago.'), 'Last visit 6 months ago.');
});
