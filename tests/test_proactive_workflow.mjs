import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const read = name => readFileSync(new URL('../frontend/js/' + name + '.js', import.meta.url), 'utf8');
const extract = (file, first, last) => {
  const start = file.indexOf(first);
  const end = file.indexOf(last, start);
  assert.ok(start >= 0 && end > start);
  return file.slice(start, end);
};

const rate = read('rate');
const cats = extract(rate, '  const RUBRIC_VERSION', '  const BANDS');
const sanitise = extract(rate, '  const S = ', '  async function analyse');
const assessment = extract(rate, '  function validateLens', '  window.dentomicValidateLens');
const normQ = text => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const lens = vm.runInNewContext(cats + sanitise + assessment + '\n({validateLens,CATS})', {normQ});
const template = {id:'exam_recall', name:'Recall'};
const confirmed = 'Any changes to your medical history, medicines or allergies since last time? No changes, no new medicines and no allergies';
const behaviour = 'What concerns you most about the procedure';
function result(quote) {
  const criteria = Object.fromEntries(lens.CATS.map(({id}) => [id, {status:'met', quote}]));
  criteria.medical = {status:'met', quote:confirmed, reviewer:'clinician'};
  criteria.close.status = 'partial';
  return {mode:'conversation', criteria, strengths:[], improvements:[]};
}
test('Lens gives stable marks and retains distinct grounded feedback at identical marks', () => {
  const other = 'Would you prefer to discuss the two options first';
  const a = {...result(behaviour), improvements:[{criterion:'listening', text:'Explore the stated worry before answering.', quote:behaviour, try:'Tell me which part is worrying you.'}]};
  const b = {...result(other), improvements:[{criterion:'explaining', text:'Describe what watchful waiting involves.', quote:other, try:'Would you like to hear what monitoring would look like?'}]};
  const first = lens.validateLens(template, confirmed + '\n' + behaviour, a);
  const second = lens.validateLens(template, confirmed + '\n' + other, b);
  assert.equal(first.total, 98);
  assert.equal(second.total, first.total);
  assert.notEqual(first.improvements[0].text, second.improvements[0].text);
  assert.equal(lens.validateLens(template, confirmed + '\n' + behaviour, {...a,
    improvements:[{...a.improvements[0],text:'Ask about the particular worry before giving an answer.'}]}).total, first.total);
});

test('medical history gate distinguishes forms, qualified review, explicit omission and missing audio', () => {
  const cases = [
    ['Patient: ' + confirmed, {...result(behaviour).criteria.medical}, 'not_observable'],
    ['I filled in a medical history form earlier', {status:'met', quote:'I filled in a medical history form earlier',reviewer:'patient'}, 'not_observable'],
    ['We did not check your medical history before starting', {status:'confirmed_omission', quote:'We did not check your medical history before starting',reviewer:'clinician'}, 'confirmed_omission'],
    [confirmed, {status:'met',quote:confirmed,reviewer:'qualified_dcp'}, 'met'],
    ['Recording cut away after the greeting', {status:'met',quote:confirmed,reviewer:'clinician'}, 'not_observable'],
  ];
  for (const [spoken, medical, expected] of cases) {
    const out = result(behaviour);
    out.criteria.medical = medical;
    const review = lens.validateLens(template, spoken + '\n' + behaviour, out);
    assert.equal(review.evidence.medical.status, expected);
    assert.equal(review.total, expected === 'met' ? 98 : expected === 'confirmed_omission' ? 93 : 97);
    assert.equal(review.scoreStatus, expected === 'met' ? 'complete' : 'qualified');
  }
});
test('an unlabelled medical history question counts unless the patient is named as the source', () => {
  const quote = 'Any changes to your medical history? No, nothing has changed';
  for (const [reviewer, expected] of [['unknown','partial'], ['patient','not_observable'], ['clinician','partial']]) {
    const out = result(behaviour);
    out.criteria.medical = {status:'met', quote, reviewer};
    assert.equal(lens.validateLens(template, quote + '\n' + behaviour, out).evidence.medical.status, expected, reviewer);
  }
  const form = result(behaviour);
  form.criteria.medical = {status:'met', quote:'I filled in a medical history form earlier', reviewer:'unknown'};
  assert.equal(lens.validateLens(template, 'I filled in a medical history form earlier\n' + behaviour, form).evidence.medical.status, 'not_observable');
});

test('medical history is graded by how thoroughly it was asked, and unanswered questions do not count', () => {
  const samples = [
    // a brief "any changes" earns part credit at every appointment
    ['exam_recall', 'Any changes to your medical history? No, nothing has changed', 'partial'],
    ['exam_new', 'I reviewed and confirmed your medical history with you', 'partial'],
    // recall: two of medicines, allergies and conditions, or a reminder of what is on file, earns full credit
    ['exam_recall', 'Are you still taking the amlodipine we have on file? Yes, same dose', 'met'],
    ['exam_recall', 'Any new medicines or allergies since last time? No, none', 'met'],
    // new patient: medicines, allergies and medical conditions are all expected
    ['exam_new', 'Do you take any medication and do you have any allergies? Just an inhaler, no allergies', 'partial'],
    ['exam_new', 'Do you have any medical conditions, take any medication or have any allergies? Asthma, an inhaler, no allergies', 'met'],
    // urgent care: medicines and allergies before treatment
    ['exam_urgent', 'I checked your current medicines and allergies before treatment', 'met'],
    ['exam_urgent', 'Any changes to your health? No', 'partial'],
    ['exam_urgent', 'I reviewed the medical history at your last visit', 'not_observable'],
    // what the patient volunteers is not what the clinician asked
    ['exam_recall', 'Any changes to your medical history? No, no new tablets and no allergies', 'partial'],
    ['exam_recall', 'Have there been any changes to your medical history?', 'not_observable'],
  ];
  for (const [id, quote, expected] of samples) {
    const out = result(behaviour);
    out.criteria.medical.quote = quote;
    assert.equal(lens.validateLens({id,name:id}, quote + '\n' + behaviour, out).evidence.medical.status, expected, quote);
  }
});

test('Lens gives a brief confirmation half credit and raises only evidenced material weights', () => {
  const brief = 'Medical history confirmed: medically fit and well';
  const quote = 'Any changes to your medicines, allergies or medical conditions? None, medically fit and well';
  const risk = 'The patient takes anticoagulant medication and the bleeding risk affects the procedure';
  const response = 'We discussed the bleeding risk and agreed on a staged assessment first';
  const transcript = [brief, quote, behaviour, risk, response].join('\n');
  const out = result(behaviour);
  out.criteria.medical = {status:'met', quote, reviewer:'clinician'};
  const routine = lens.validateLens(template, transcript, out);
  assert.equal(routine.scores.medical, 5);
  assert.equal(lens.validateLens(template, transcript, {...out, criteria:{...out.criteria, medical:{status:'met', quote:brief, reviewer:'clinician'}}}).scores.medical, 2.5);
  assert.equal(routine.medicalWeight, 5);
  out.criteria.medical.materialQuote = risk;
  const incomplete = lens.validateLens(template, transcript, out);
  assert.equal(incomplete.medicalWeight, 10);
  assert.equal(incomplete.total, null);
  out.criteria.medical.responseQuote = response;
  assert.equal(lens.validateLens(template, transcript, out).scores.medical, 10);
  const urgent = {...out, criteria:{...out.criteria, medical:{status:'met', quote:'I checked current medicines and allergies before treatment', reviewer:'clinician'}}};
  const urgentText = urgent.criteria.medical.quote + '\n' + transcript;
  assert.equal(lens.validateLens({id:'exam_urgent'}, urgentText, urgent).medicalWeight, 10);
  urgent.criteria.medical.materialQuote = risk;
  urgent.criteria.medical.responseQuote = response;
  assert.equal(lens.validateLens({id:'exam_urgent'}, urgentText, urgent).medicalWeight, 15);
  out.safetyConcerns = [{kind:'unsafe_action', quote:response, riskQuote:'invented risk evidence here'}];
  assert.equal(lens.validateLens(template, transcript, out).safetyFlags.length, 0);
  out.safetyConcerns = [{kind:'documentation_discrepancy', quote:response, riskQuote:risk}];
  const flagged = lens.validateLens(template, transcript, out);
  assert.equal(flagged.safetyFlags.length, 1);
  assert.equal(flagged.total, null);
});

test('Lens ignores invented quotations, partial matches and dictation-only evidence', () => {
  const out = result(behaviour);
  out.strengths = [{criterion:'questions', text:'Invented conclusion', quote:behaviour + ' and what kind of music do you like'}];
  assert.equal(lens.validateLens(template, confirmed + '\n' + behaviour, out).strengths.length, 0);
  assert.equal(lens.validateLens(template, confirmed + '\n' + behaviour, {...out,mode:'dictation'}).total, null);
});

test('referral output rejects invented transcript evidence and assertions of agreement', () => {
  const fn=extract(read('workspace-2026'), '  const tokens=', '  async function prepare(');
  const validate=vm.runInNewContext(fn+'\nvalidated');
  const quote='I recommend that we refer you to an endodontist';
  const fixture={type:'referral',quote,draft:'I recommend a referral for assessment.'};
  assert.equal(validate({documents:[fixture]},quote).length,1);
  assert.throws(() => validate({documents:[{...fixture,draft:'The patient agreed to proceed.'}]},quote), /unverified/);
  assert.throws(() => validate({documents:[fixture]},'The patient asked about possible treatment choices'), /unverified/);
});

test('automatic consent creates one draft per eligible session without overwriting existing forms', async () => {
  const fn=extract(read('consent'), '  const autoConsentInputs', '  function build');
  let starts=0;
  const context={
    window:{}, note:{}, sample:true, workspaceDeleting:false, persBusy:false, items:[],
    $:()=>({value:'Fictional transcript about a complex treatment, risks and alternatives.'}),
    fromPlan:()=>1, saveItems(){}, renderAll(){},
    personalise:async quiet=>{assert.equal(quiet,true); starts++;},
    setStatus(){},
  };
  vm.runInNewContext(fn,context);
  await context.window.consentAfterDraft();
  await context.window.consentAfterDraft();
  context.note={};
  context.items=[{id:'clinician-owned'}];
  await context.window.consentAfterDraft();
  assert.equal(starts,1);
});

test('live periodontal voice holds numbers when provider confidence is missing or low', () => {
  const fn=extract(read('perio'),'  window.perioLive =','  window.perioVoiceTest');
  const entered=[];
  const context={
    window:{}, liveOn:true, workspaceDeleting:false, recLive:()=>true,
    precisionTokens:()=>['3'], isPotentialNumWord:()=>true,
    namedPending:null, correctionKey:null, correctionPending:false, precisionHold:false,
    precisionMessage(){}, $:()=>({textContent:''}), applySpeech:text=>entered.push(text),
  };
  vm.runInNewContext(fn,context);
  for(const confidence of [undefined, 0.64, 0.91]) context.window.perioLive('3',confidence);
  assert.deepEqual(entered,['3']);
});

test('C07 extended fictional case keeps UR7 assessment referral separate from consent', () => {
  const reference = JSON.parse(readFileSync(new URL('./fixtures/C07-UR7-EXT-SYNTH-01.json', import.meta.url), 'utf8'));
  const source = reference.consultation.join('\n');
  const fn = extract(read('workspace-2026'), '  const tokens=', '  async function prepare(');
  const validate = vm.runInNewContext(fn + '\nvalidated');
  const draft = {type:'referral', quote:reference.referralQuote, draft:reference.referenceDraft};
  const documents = validate({documents:[draft]}, source);
  assert.equal(documents.length, 1);
  assert.equal(documents[0].type, 'referral');
  assert.match(documents[0].draft, /UR7/);
  assert.throws(() => validate({documents:[{...draft, draft:'The patient agreed to proceed with the referral.'}]}, source), /unverified/);
});
