import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const rate = read('../inputs/application/local-development/frontend/js/rate.js');
const app = read('../inputs/application/local-development/frontend/js/app.js');
const window = {};
vm.runInNewContext(read('../inputs/application/local-development/frontend/js/lens-rubric.js'), {window});
const catalog = window.DENTOMIC_LENS_CATALOG;
const slice = (source, start, end) => source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start)));
const context = {window};
const {validateLens, criterionObservationPrompt} = vm.runInNewContext([
  slice(app,'const normQ =','function quoteFound'),
  slice(rate,'  const RUBRIC_VERSION','  const BANDS'),
  slice(rate,'  const S =','  async function analyse'),
  slice(rate,'  function validateLens','  window.dentomicValidateLens'),
  '({validateLens, criterionObservationPrompt})',
].join('\n'), context);

test('applies 123 reviewed documentation criteria while preserving pathway and evidence metadata', () => {
  const source = JSON.parse(read('../compliance/baseline/lens-v0.1/Dentomic-Lens-Rubric-v0.1.json'));
  const reviewed = new Map(read('../compliance/working/lens-documentation-criteria.txt').trim().split(/\r?\n/).map(line=>line.split('|')));
  assert.equal(reviewed.size,123);
  assert.equal(catalog.items.length,123);
  assert.equal(new Set(catalog.items.map(x=>x.id)).size,123);
  assert.equal(catalog.overlaps.length,20);
  for (const [i,item] of source.items.entries()) {
    const compiled = catalog.items[i];
    assert.equal(compiled.id,item.id);
    assert.equal(compiled.criterion,reviewed.get(item.id));
    assert.deepEqual(Array.from(compiled.weights),Array.from(catalog.profiles, profile=>item.weights[profile]));
    assert.match(compiled.activation,/documented context/);
    assert.equal(compiled.critical,item.critical_review);
    assert.deepEqual(Array.from(compiled.modes),item.evidence_modes);
    assert.deepEqual(Array.from(compiled.sources),item.source_ids);
  }
  const paths = ['exam_new','exam_recall','exam_urgent'];
  for (const [i, path] of paths.entries()) {
    const result = validateLens({id:path,name:path}, '', {mode:'conversation'});
    assert.equal(result.criterionDraft.findings.length,123);
    assert.equal(result.criterionDraft.findings.filter(x=>x.status!=='out_of_pathway').length,[108,105,87][i]);
    assert.equal(result.criterionDraft.pathway,['new_patient','recall','emergency'][i]);
    assert.equal(result.total,null);
  }
  assert.equal(criterionObservationPrompt('exam_urgent').includes('E01 [critical]'),true);
  assert.equal(criterionObservationPrompt('exam_new').includes('E01 [critical]'),false);
  assert.equal(criterionObservationPrompt('exam_new').includes('F07 '),false);
  assert.equal(validateLens({id:'proc',name:'Other'}, '', {mode:'conversation'}).criterionDraft,null);
});

test('criterion draft records bounded evidence, overlap and unknown or unavailable evidence', () => {
  const quote = 'I checked your medical history and medication changes today';
  const observation = (id,status='met',q=quote,reason='Explicitly reported') => ({id,status,quote:q,reason});
  const output = {mode:'conversation', criterionObservations:[
    observation('H01'), observation('H03'), observation('X01','met','An invented quotation not in the consultation'),
    observation('H02','met'), observation('H02','partial'), observation('F07'),
    observation('M04','documentation_gap'), observation('E01'), observation('ZZ9'),
    observation('X04','not_applicable',quote,''),
  ]};
  const result = validateLens({id:'exam_recall',name:'Review'}, quote, output);
  const findings = Object.fromEntries(result.criterionDraft.findings.map(x=>[x.id,x]));
  assert.equal(findings.H01.status,'met');
  assert.equal(findings.H03.sharedEvidenceWith,'H01');
  assert.equal(findings.X01.status,'unresolved');
  assert.equal(findings.H02.status,'unresolved');
  assert.equal(findings.F07.status,'independent_evidence_required');
  assert.equal(findings.E01.status,'out_of_pathway');
  assert.equal(findings.X04.status,'unresolved');
  assert.equal(findings.ZZ9,undefined);
  assert.equal(findings.M04.status,'documentation_gap');
  assert.equal(result.safetyFlags.length,0);
  assert.equal(result.total,null);
});

test('item observations never change the v1.1 score or clear the safety gate', () => {
  const quote = 'I checked your medical history and medication changes today';
  const criteria = Object.fromEntries(['medical','coverage','reasoning','planning','explaining','listening','questions','rapport','close']
    .map(id=>[id,{quote,status:'met',reviewer:'clinician'}]));
  const t = {id:'exam_recall',name:'Review'};
  const transcript = quote + '\nThe patient reported a serious allergy to that medicine';
  const first = validateLens(t,transcript,{mode:'conversation',criteria});
  const after = validateLens(t,transcript,{mode:'conversation',criteria,criterionObservations:[
    {id:'M04',status:'inconsistent_record',quote,reason:'Requires review'},
  ]});
  assert.equal(first.total,100);
  assert.equal(after.total,first.total);
  assert.deepEqual(first.scores,after.scores);
  assert.equal(after.rubric,'lens-documentation-1.2-draft');
  const withheld = validateLens(t,transcript,{mode:'conversation',criteria,safetyConcerns:[
    {kind:'documentation_discrepancy',quote,riskQuote:'The patient reported a serious allergy to that medicine'},
  ],criterionObservations:[{id:'H01',status:'met',quote,reason:'Recorded evidence'}]});
  assert.equal(withheld.total,null);
  assert.equal(withheld.safetyFlags.length,1);
});

test('every source identifier has a pathway and every transcript-eligible item is sent for extraction', () => {
  const pathways = ['exam_new','exam_recall','exam_urgent'];
  assert.ok(catalog.items.every(item => item.weights.some(weight => weight > 0)));
  for (const [index, pathway] of pathways.entries()) {
    const prompt = criterionObservationPrompt(pathway);
    const expected = catalog.items.filter(item => item.weights[index] > 0 && item.modes.includes('A'));
    const headedIds = [...prompt.matchAll(/^([A-Z][0-9]{2}) /gm)].map(match => match[1]);
    assert.deepEqual(headedIds,Array.from(expected,item=>item.id));
    const draft=validateLens({id:pathway,name:pathway}, '', {mode:'conversation'}).criterionDraft;
    assert.equal(draft.coverage.eligible,catalog.profileCounts[index]);
    assert.equal(draft.coverage.unresolved,expected.length);
    assert.equal(draft.coverage.independentEvidence,draft.coverage.eligible-expected.length);
    assert.equal(draft.coverage.observed,0);
  }
});

test('bounded output reports uncovered criteria and never counts unreturned rows as omissions', () => {
  const transcript='I checked your medical history and medication changes today';
  const t={id:'exam_recall',name:'Review'};
  const eligible=catalog.items.filter(item=>item.weights[1]>0 && item.modes.includes('A'));
  const observations=eligible.slice(0,26).map(item=>({id:item.id,status:'met',quote:transcript,reason:'Fictional coverage boundary'}));
  const draft=validateLens(t,transcript,{mode:'conversation',criterionObservations:observations}).criterionDraft;
  assert.equal(draft.coverage.responseLimit,25);
  assert.equal(draft.coverage.observed,25);
  assert.equal(draft.coverage.unresolved,eligible.length-25);
  assert.equal(draft.findings.find(item=>item.id===eligible[25].id).status,'unresolved');
});
