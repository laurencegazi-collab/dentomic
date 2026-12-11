import assert from 'node:assert/strict';
import test from 'node:test';
import {assess, correct, fixtures} from '../scripts/lens_fictional_review.mjs';

test('review covers thirty unique fictional consultations across all pathways', () => {
  assert.equal(fixtures.length,30);
  assert.equal(new Set(fixtures.map(f=>f.transcript)).size,30);
  for (const appointment of ['exam_new','exam_recall','exam_urgent']) {
    assert.equal(fixtures.filter(f=>f.appointment===appointment).length,10);
  }
});
for (const item of fixtures) {
  test(`${item.id} draft reference and repeated candidate calculation`, () => {
    const first=assess(item), second=assess(item);
    assert.equal(first.scoreStatus,item.ref.expected);
    assert.equal(first.total,second.total);
    assert.equal(first.medicalWeight,(item.appointment==='exam_urgent'?10:5)+(item.ref.material===undefined?0:5));
    assert.deepEqual(first.scores,second.scores);
    assert.deepEqual(first.safetyFlags.map(x=>x.kind),item.ref.flag?[item.ref.flag]:[]);
    for (const itemEvidence of [...Object.values(first.evidence), ...first.strengths, ...first.improvements]) {
      if (itemEvidence.quote) assert.ok(item.transcript.includes(itemEvidence.quote));
    }
  });
}
test('equally marked concise examinations retain different consultation-specific feedback', () => {
  const first=assess(fixtures.find(f=>f.id==='LN01'));
  const second=assess(fixtures.find(f=>f.id==='LN11'));
  assert.equal(first.total,second.total);
  assert.notEqual(first.strengths[0].text,second.strengths[0].text);
  assert.match(first.strengths[0].text,/investigation/);
  assert.match(second.strengths[0].text,/monitor/);
});
test('similar evidence is recognised in collaborative and direct approaches to patient anxiety', () => {
  const first=assess(fixtures.find(f=>f.id==='LN02'));
  const second=assess(fixtures.find(f=>f.id==='LN03'));
  for (const criterion of ['rapport','listening']) assert.equal(first.scores[criterion],second.scores[criterion]);
  assert.notEqual(first.strengths[0].text,second.strengths[0].text);
});
test('corrupted response cannot turn the patient’s history report into clinician confirmation', () => {
  const item=fixtures.find(f=>f.id==='LN18');
  const output=structuredClone(item.output);
  output.criteria.medical={reviewer:'clinician',status:'met',quote:item.dialogue[0].text};
  output.strengths=[{criterion:'medical',quote:item.dialogue[0].text,text:'Clinician checked the medication.'}];
  const checked=assess(item,output);
  assert.equal(checked.evidence.medical.status,'not_observable');
  assert.equal(checked.strengths.length,0);
});
test('invented escalation cannot make a conservative management consultation unsafe', () => {
  const item=fixtures.find(f=>f.id==='LN27');
  const output=structuredClone(item.output);
  output.safetyConcerns=[{kind:'unsafe_action',quote:item.dialogue[2].text,riskQuote:item.dialogue[0].text}];
  assert.equal(assess(item,output).safetyFlags.length,0);
  assert.equal(assess(item,output).total,assess(item).total);
});

test('clinician correction recalculates once without changing original evidence or safety marks', () => {
  const baseline = assess(fixtures.find(f => f.id === 'LN04'));
  const corrected = correct(baseline, {planning:0.5, medical:0, unknown:1});
  assert.equal(corrected.scores.planning, 7.5);
  assert.equal(corrected.scores.medical, baseline.scores.medical);
  assert.equal(corrected.total, 93);
  assert.equal(baseline.total, 100);
  assert.equal(baseline.scores.planning, 15);
  assert.deepEqual(correct(baseline, corrected.marks), corrected);
  const withheld = assess(fixtures.find(f => f.id === 'LN24'));
  assert.equal(correct(withheld, {reasoning:1}).total, null);
  assert.equal(withheld.safetyFlags.length, 0);
  assert.equal(withheld.evidence.medical.status, 'confirmed_omission');
});

test('identical evidence for a confirmed omission is deducted only in the highest-weighted relevant domain', () => {
  const item = fixtures.find(f => f.id === 'LN19');
  const response = structuredClone(item.output);
  const quote = item.dialogue.at(-1).text;
  response.criteria.questions = {status:'confirmed_omission',quote};
  response.criteria.listening = {status:'confirmed_omission',quote};
  const result = assess(item,response);
  assert.equal(result.scores.listening,0);
  assert.equal(result.scores.questions,null);
  assert.equal(result.evidence.questions.status,'already_counted');
});

test('the three pathways can surface a criterion grounded in their fictional consultation',()=>{
  const cases={LN01:['H01'],LN11:['H01'],LN21:['H02','H03']};
  for(const [id,items] of Object.entries(cases)){
    const fixture=fixtures.find(row=>row.id===id);
    const result=assess(fixture);
    assert.deepEqual(Array.from(result.criterionDraft.findings.filter(row=>row.quote),row=>row.id),items);
    assert.equal(result.criterionDraft.coverage.independentEvidence,2);
    assert.equal(result.criterionDraft.coverage.observed,items.length);
    const {eligible,observed,unresolved,independentEvidence}=result.criterionDraft.coverage;
    assert.equal(eligible,observed+unresolved+independentEvidence);
  }
});
