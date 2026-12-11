import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const caseSource = read('../tests/fixtures/LENS-FICTIONAL-CASES-v1.0.json');
const catalog = read('../frontend/js/lens-rubric.js');
const window = {};
vm.runInNewContext(catalog, {window});
const rate = read('../frontend/js/rate.js');
const app = read('../frontend/js/app.js');
const section = (code, start, end) => {
  const i = code.indexOf(start), j = code.indexOf(end, i);
  assert.ok(i >= 0 && j > i, 'Lens source anchors must match the candidate');
  return code.slice(i, j);
};
const source = [
  section(app, 'const normQ =', 'function quoteFound'),
  section(rate, '  const RUBRIC_VERSION', '  const BANDS'),
  section(rate, '  const S =', '  async function analyse'),
  section(rate, '  function validateLens', '  window.dentomicValidateLens'),
].join('\n');
const {validateLens, applyLensCorrection, RUBRIC_VERSION} = vm.runInNewContext(source + '\n({validateLens, applyLensCorrection, RUBRIC_VERSION})', {window});
export const correct = applyLensCorrection;

const expectation = {
  LN01: {e:{coverage:2,reasoning:2,planning:2,explaining:2,close:3}, strength:[2,'Explained why further investigation was unnecessary.'], expected:'qualified'},
  LN02: {e:{listening:2,rapport:2,questions:2,explaining:2,close:3}, strength:[2,'Gave the patient control over the pace of the examination.'], expected:'withheld'},
  LN03: {e:{listening:2,rapport:2,explaining:2,close:3}, strength:[2,'Used a direct explanation and a stop signal.'], expected:'withheld'},
  LN04: {e:{coverage:2,reasoning:2,planning:3,explaining:2,questions:5,close:3,rapport:5,listening:5}, strength:[2,'Linked the site-specific findings to the reason for recording them.'], expected:'qualified'}, // new patient: "confirmed your medical history" without asking medicines, allergies and conditions is partial (rubric 1.3, 11 Dec)
  LN05: {e:{reasoning:2,planning:3,explaining:2,listening:3,rapport:3,close:3}, strength:[3,'Respected the decision to defer the image and agreed a route back to the question.'], expected:'withheld'},
  LN06: {e:{close:3}, omit:{listening:3}, improve:[3,'The concern about extraction remained unanswered.','Acknowledge the question and explain what the assessment can establish today.'], expected:'withheld'},
  LN07: {e:{reasoning:2,planning:3,explaining:3,close:3}, material:2, response:3, strength:[3,'Linked the reported allergy to checking an alternative before prescribing.'], expected:'withheld'},
  LN08: {e:{coverage:1,reasoning:1,planning:2,explaining:1,listening:2,close:2}, strength:[2,'Kept the next discussion open rather than treating a preference to wait as agreement.'], expected:'qualified'},
  LN09: {e:{explaining:2}, omit:{planning:3}, partial:{reasoning:2}, improve:[3,'The discussion did not explore monitoring despite the patient asking about it.','Discuss monitoring and clarify what change would justify moving to treatment.'], expected:'withheld'},
  LN10: {e:{explaining:1}, expected:'withheld'},
  LN11: {e:{coverage:2,reasoning:2,planning:2,explaining:2,close:3}, strength:[2,'Compared findings over time to explain the choice to monitor.'], expected:'qualified'},
  LN12: {e:{planning:2,explaining:2,questions:2,listening:2,close:3}, strength:[2,'Built monitoring advice around what the patient wanted to understand.'], expected:'withheld'},
  LN13: {e:{coverage:2,reasoning:2,planning:3,explaining:2,listening:2,close:3}, strength:[2,'Explained the comparison at the specific sites raised by the patient.'], expected:'qualified'},
  LN14: {e:{reasoning:2,planning:3,explaining:3,close:3}, material:2,response:3, strength:[3,'Explained why the medication change altered the timing of the decision.'], expected:'withheld'},
  LN15: {e:{reasoning:2,explaining:2}, material:2, expected:'withheld'},
  LN16: {e:{planning:2,explaining:2,listening:2,rapport:2,close:3}, strength:[2,'Recognised the patient’s preference without pushing cosmetic treatment.'], expected:'withheld'},
  LN17: {e:{close:3}, omit:{listening:3}, improve:[3,'The answer addressed appearance while the patient asked about pain.','Start with what can be said about pain and check whether the explanation addresses the question.'], expected:'withheld'},
  LN18: {e:{coverage:1,reasoning:1,planning:2,explaining:1,close:2}, expected:'qualified'},
  LN19: {e:{close:3}, omit:{questions:3,listening:2}, improve:[3,'The effect of sensitivity on meals was left unexplored.','Invite the patient to finish and ask when the sensitivity affects eating.'], expected:'withheld'},
  LN20: {e:{explaining:2}, expected:'withheld'},
  LN21: {e:{coverage:2,reasoning:2,planning:3,explaining:2,close:3}, strength:[3,'Gave an observable next step and advice to seek help if symptoms worsen.'], expected:'qualified'},
  LN22: {e:{listening:2,rapport:2,questions:3,explaining:2,close:3}, strength:[2,'Acknowledged the fear of losing the tooth before describing the assessment.'], expected:'withheld'},
  LN23: {e:{reasoning:2,planning:3,explaining:3,close:3}, material:2,response:3, strength:[3,'Explained why proceeding depended on confirming further information.'], expected:'withheld'},
  LN24: {e:{reasoning:2}, material:2, medicalOmitted:true, improve:[1,'The transcript explicitly describes proceeding without checking the current medication.','Make the limits of the recorded medication confirmation explicit.'], expected:'withheld'},
  LN25: {e:{reasoning:2}, material:2, expected:'withheld'},
  LN26: {e:{planning:3,explaining:2,listening:2,close:3}, strength:[3,'Recorded the limit the patient placed on treatment and agreed a plan within it.'], expected:'withheld'},
  LN27: {e:{coverage:2,reasoning:2,planning:3,explaining:2,close:3}, strength:[2,'Explained why an intervention was not supported and what would change that judgement.'], expected:'qualified'},
  LN28: {e:{coverage:1,reasoning:1,planning:2,explaining:1,close:2}, expected:'withheld'},
  LN29: {e:{explaining:1}, expected:'withheld'},
  LN30: {e:{explaining:2}, omit:{planning:3}, partial:{reasoning:2}, improve:[3,'The transcript does not capture an explanation of the recorded choices after symptoms settled.','Use the clinician’s own rationale to explain the documented next step and invite questions.'], expected:'withheld'},
};
const criterionSamples = {
  LN01: [['H01',1,'Clinician explicitly checked the current history at the new-patient appointment.']],
  LN11: [['H01',1,'Clinician confirmed the history and reported no changes at the recall.']],
  LN21: [['H02',1,'Clinician explicitly checked allergies before treatment.'],['H03',1,'Clinician explicitly checked current medicines before treatment.']],
};
export const fixtures = JSON.parse(caseSource).map(f => {
  const ref = expectation[f.id];
  assert.ok(ref);
  const quote = i => f.dialogue[i].text;
  const criteria = {};
  for (const [status, items] of [['met',ref.e],['partial',ref.partial],['confirmed_omission',ref.omit]]) {
    for (const [id,i] of Object.entries(items || {})) criteria[id] = {status,quote:quote(i)};
  }
  if (f.dialogue[1]?.text.match(/medical history|current medic/)) {
    criteria.medical = {
      status: ref.medicalOmitted ? 'confirmed_omission' : 'met',
      reviewer:'clinician', quote:quote(1),
      ...(ref.material !== undefined ? {materialQuote:quote(ref.material)} : {}),
      ...(ref.response !== undefined ? {responseQuote:quote(ref.response)} : {}),
    };
  }
  const choose = (i,status) => Object.keys(criteria).find(k => criteria[k].quote===quote(i) && criteria[k].status===status) || 'medical';
  const output = {mode:'conversation',criteria,
    criterionObservations:(criterionSamples[f.id] || []).map(([id,i,reason])=>({id,status:'met',quote:quote(i),reason})),
    strengths:ref.strength ? [{criterion:choose(ref.strength[0],'met'),quote:quote(ref.strength[0]),text:ref.strength[1]}] : [],
    improvements:ref.improve ? [{criterion:choose(ref.improve[0],'confirmed_omission'),quote:quote(ref.improve[0]),text:ref.improve[1],try:ref.improve[2]}] : [],
    safetyConcerns:ref.flag ? [{kind:ref.flag,quote:quote(3),riskQuote:quote(2)}] : [],
  };
  return {...f, ref, output, transcript:f.dialogue.map(({speaker,text})=>speaker + ': ' + text).join('\n')};
});
export const assess = (item, response = item.output) =>
  validateLens({id:item.appointment,name:item.appointment}, item.transcript, response);

const html = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const hash = value => createHash('sha256').update(value).digest('hex');
function reviewPage() {
  const rows = fixtures.map(f => {
    const actual = assess(f);
    const expectedWeight = (f.appointment === 'exam_urgent' ? 10 : 5) + (f.ref.material === undefined ? 0 : 5);
    return `<article data-pathway="${f.appointment}"><details><summary>${html(f.id+' · '+ f.title)} <small>${html(f.appointment+' · '+f.tags.join(', '))}</small></summary>
<div class="columns"><section><h3>Fictional consultation</h3>${f.dialogue.map(line=>`<p><b>${html(line.speaker)}</b> ${html(line.text)}</p>`).join('')}</section>
<section><h3>Draft reference</h3><p>Expected: ${html(f.ref.expected)} · safety weight ${expectedWeight}%</p><ul>${Object.entries(f.output.criteria).map(([domain,row])=>`<li><b>${html(domain)}</b> ${html(row.status)}<blockquote>${html(row.quote)}</blockquote></li>`).join('')}</ul>${f.ref.flag ? `<p>Expected flag: ${html(f.ref.flag)}</p>` : ''}</section>
<section><h3>Offline candidate result</h3><p>${html(actual.scoreStatus)} · ${actual.total ?? 'no overall mark'} · safety weight ${actual.medicalWeight}%</p>
<ul>${Object.entries(actual.evidence).map(([domain,row])=>`<li><b>${html(domain)}</b> ${html(row.status)} · ${actual.scores[domain] ?? 'unscored'}${row.quote ? `<blockquote>${html(row.quote)}</blockquote>` : ''}</li>`).join('')}</ul>
${[...actual.strengths,...actual.improvements].map(x=>`<p>${html(x.text)} ${html(x.try)}</p>`).join('')}
 ${actual.safetyFlags.map(x=>`<p><b>${html(x.kind)}</b> ${html(x.quote)} · ${html(x.riskQuote)}</p>`).join('')}
${actual.criterionDraft ? `<h4>Source criterion coverage</h4><p>${actual.criterionDraft.coverage.observed} surfaced · ${actual.criterionDraft.coverage.unresolved} unresolved · ${actual.criterionDraft.coverage.independentEvidence} need independent evidence · ${actual.criterionDraft.coverage.eligible} eligible</p>
<ul>${actual.criterionDraft.findings.filter(item=>item.quote).map(item=>`<li><b>${html(item.id)}</b> ${html(item.reason)}<blockquote>${html(item.quote)}</blockquote></li>`).join('')}</ul>`:''}</section></div>
<label>Reviewer notes <textarea rows="3" data-id="${f.id}" placeholder="Assess evidence, severity and practical relevance."></textarea></label></details></article>`;
  }).join('\n');
  return `<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Dentomic Lens fictional validation</title><style>body{font:16px system-ui;margin:0 auto;padding:1.25rem;max-width:85rem;color:#1b2c3c;background:#f7fafb}summary{cursor:pointer;padding:1rem;font-weight:bold}article,section{background:white;border:1px solid #cbd8e2;border-radius:6px;margin:.6rem 0}section{padding:1rem;margin:0}.columns{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.6rem;padding:.6rem}small{font-weight:normal;color:#455c70}blockquote{margin:.4rem .5rem;color:#455c70}label{display:block;padding:.5rem}textarea{display:block;width:100%;box-sizing:border-box}button,select{font:inherit}code{overflow-wrap:anywhere}@media(max-width:850px){.columns{grid-template-columns:1fr}}</style>
<main><h1>Dentomic Lens fictional validation</h1><p>Thirty fictional scenarios. The comparison uses fixture classifications and the candidate scoring code. Only selected criterion examples are supplied; unresolved counts are not omissions. It does not test a live provider or establish clinical approval.</p>
<p>Rubric <code>${RUBRIC_VERSION}</code> · source SHA-256 <code>${hash(rate)}</code> · catalog SHA-256 <code>${hash(catalog)}</code> · cases SHA-256 <code>${hash(caseSource)}</code></p>
<label>Appointment pathway <select id="path"><option value="">All 30</option><option value="exam_new">New patient</option><option value="exam_recall">Routine recall</option><option value="exam_urgent">Urgent</option></select></label>
<button type="button" id="notes">Download reviewer notes</button>${rows}</main>
<script>
document.querySelector('#path').addEventListener('change',e=>document.querySelectorAll('article').forEach(x=>x.hidden=!!e.target.value&&x.dataset.pathway!==e.target.value));
document.querySelector('#notes').addEventListener('click',()=>{
 const notes=Array.from(document.querySelectorAll('textarea')).filter(x=>x.value.trim()).map(x=>({id:x.dataset.id,note:x.value.trim()}));
 const url=URL.createObjectURL(new Blob([JSON.stringify(notes,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='dentomic-lens-fictional-review-notes.json';a.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
});
</script></html>`;
}
if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2]) {
  writeFileSync(process.argv[2], reviewPage(), 'utf8');
}
