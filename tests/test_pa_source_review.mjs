import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = file => readFileSync(new URL('../inputs/application/local-development/frontend/js/' + file,import.meta.url),'utf8');
function between(text, first, last){
  const a=text.indexOf(first), b=text.indexOf(last,a+1);
  assert.ok(a>=0 && b>a);
  return text.slice(a,b);
}
const workspace=source('workspace-2026.js');
const validator=vm.runInNewContext(between(workspace,'  const tokens=', '  async function prepare(')+'\nvalidated');
const referralQuote='I recommend referring you to an endodontist';
const proposal={type:'referral',quote:referralQuote,draft:'Referral for assessment of the documented concern.'};

test('named patient position stays outside exported wording, requires exact labelled evidence',()=>{
  const quote='I agree to the referral for assessment';
  const transcript='Dentist: '+referralQuote+'\nPatient: '+quote;
  const out=validator({documents:[{...proposal,patientPosition:{kind:'agreement',quote}}]},transcript);
  assert.equal(out[0].patientPosition.kind,'agreement');
  assert.equal(out[0].draft,proposal.draft);
  assert.equal(out[0].patientPosition.attribution,'labelled');
  const unlabelled=validator({documents:[{...proposal,patientPosition:{kind:'agreement',quote}}]},transcript.replace('Patient: ', ''));
  assert.equal(unlabelled[0].patientPosition.attribution,'unverified');
  assert.equal(validator({documents:[{...proposal,patientPosition:{kind:'agreement',quote}}]},transcript.replace('Patient:', 'Nurse:'))[0].patientPosition,undefined);
  assert.throws(()=>validator({documents:[proposal]},'Patient: '+referralQuote),/unverified/);
});
test('patient refusal withholds the referral and an uncertain response is surfaced separately',()=>{
  const refusal='Please cancel the appointment for the referral';
  const uncertainty='I need some time to think about the referral';
  const transcript='Clinician: '+referralQuote+'\nPatient: ';
  const withheld=[];
  assert.equal(validator({documents:[{...proposal,patientPosition:{kind:'refusal',quote:refusal}}]},transcript+refusal,withheld).length,0);
  assert.match(withheld[0],/refusal|declines or cancels/);
  const agreement='I agree to the referral for assessment';
  const later=transcript+agreement+'\nPatient: I do not want the referral now';
  assert.equal(validator({documents:[{...proposal,patientPosition:{kind:'agreement',quote:agreement}}]},later).length,0);
  const result=validator({documents:[{...proposal,patientPosition:{kind:'uncertain',quote:uncertainty}}]},transcript+uncertainty);
  assert.equal(result[0].patientPosition.kind,'uncertain');
  assert.equal(result[0].draft,proposal.draft);
});

test('note edits abort in-flight correspondence and prevent retained output from being reused',()=>{
  const transcript={value:'Fictional complete consultation'};
  let record='Fictional treatment plan', saved=0;
  const current={fields:{plan:record},anticipate:[proposal]};
  const controller=new AbortController();
  const context=vm.createContext({
    drafts:new WeakMap(), current:()=>current, noteText:()=>record, el:()=>transcript,
    scheduleSave(){saved++;}, pending:null, workspaceDeleting:false, busyRec:()=>false,
  });
  vm.runInContext(between(workspace,'  const autoSources =','  function current(')+
    '\nthis.inspectSource=inspectSource; this.correspondenceSource=correspondenceSource;',context);
  context.inspectSource(current);
  context.pending={note:current,controller,source:context.correspondenceSource()};
  record='Fictional amended plan';
  context.inspectSource(current);
  assert.equal(controller.signal.aborted,true);
  assert.equal(current.anticipateNeedsReview,true);
  assert.equal(context.drafts.get(current).status,'error');
  assert.equal(saved,1);
  context.inspectSource(current);
  assert.equal(saved,1);
});

test('consent readiness is invalidated on a source change and repeated checks do not save again',()=>{
  const transcript={value:'Fictional original treatment discussion'};
  let saved=0;
  const context=vm.createContext({
    note:{}, items:[{ready:{h:'fixture'}}], workspaceDeleting:false,
    $:()=>transcript, noteBody:()=>'Fictional plan',
    persAbort:null, saveItems(){saved++;}, renderDocs(){}, setStatus(){}, window:{},
  });
  vm.runInContext(between(source('consent.js'),'  let consentSource =','  function saveItems('),context);
  assert.equal(context.window.consentCheckSource(),true);
  transcript.value='Fictional refusal appended to the original discussion';
  assert.equal(context.window.consentCheckSource(),false);
  assert.equal(context.items[0].ready,null);
  assert.equal(context.items[0].sourceChanged,true);
  assert.equal(context.window.consentCheckSource(),false);
  assert.equal(saved,1);
});
