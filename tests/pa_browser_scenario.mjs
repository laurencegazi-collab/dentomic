import assert from 'node:assert/strict';

// Existing packaged-browser harness supplies intercepted provider routes and approved local assets.
export async function exerciseProactiveDocuments(page) {
  const result = await page.evaluate(async () => {
    const transcript = document.querySelector('#transcript');
    const referral = 'I recommend referring you to an endodontist';
    const risk = 'Postoperative pain is a risk of this treatment';
    const option = 'Waiting and monitoring is another possible option';
    const previous = {
      askJSON, planAllows: window.planAllows, planUsed: window.planUsed,
      transcript:transcript.value, save:downloads.save, state:rec.state,
    };
    const count = {letter:0,consent:0};
    const pdf = {};
    const until = async (check, description) => {
      const deadline=Date.now()+5500;
      while(!check()){
        if(Date.now()>deadline)throw new Error('Timed out: '+description);
        await new Promise(resolve=>setTimeout(resolve,20));
      }
    };
    try {
      rec.state='ready';
      window.planAllows=()=>true;
      window.planUsed=()=>{};
      note={template:'exam_recall',fields:{},text:'Treatment plan: UR6: root canal treatment',createdAt:new Date().toISOString()};
      consentLoad(null);
      transcript.value='Dentist: '+referral+'\nDentist: '+risk+'\nDentist: '+option;
      askJSON=async (prompt, opts)=>{
        if(opts.feature==='letter'){
          count.letter++;
          return {documents:[{type:'referral',quote:referral,draft:'Referral for assessment of the discussed tooth.'}]};
        }
        if(opts.feature==='consent'){
          count.consent++;
          const uid=prompt.match(/\[form ([^\]]+)\]/)?.[1];
          return {forms:[{uid,specific:[{text:risk,quote:risk}],alternatives:[{text:option,quote:option}]}]};
        }
        throw new Error('Unexpected simulated provider request');
      };
      downloads.save=async ({filename,data})=>{
        const body=await data.text();
        pdf[filename]={format:body.slice(0,4), branded:body.includes('/Subtype /Image')};
      };
      document.querySelector('#anticipateAuto').checked=true;
      rec.state='recording';
      window.dnAnticipateAfterDraft();
      const recording={requests:count.letter+count.consent,state:document.querySelector('#dnDocStatus').textContent};
      rec.state='ready';
      const draftingStart = performance.now();
      window.dnAnticipateAfterDraft();
      window.dnAnticipateAfterDraft();
      await until(()=>note.anticipate?.length && note.consent?.some(form=>form.pers),'session-linked personalised consent and referral');
      const draftingMs = Math.round(performance.now() - draftingStart);
      window.dnAnticipateAfterDraft();
      const card=document.querySelector('#anticipateDocs .dn-draft');
      const proposed=card.querySelector('select').value;
      card.querySelector('button').click();
      const pdfStart = performance.now();
      [...card.querySelectorAll('button')].find(button=>button.textContent==='Save draft PDF').click();
      document.querySelector('#cfPdf').click();
      await until(()=>pdf['referral-draft.pdf'] && Object.keys(pdf).some(filename=>filename.startsWith('consent-forms-')),'branded draft PDFs');
      const pdfMs = Math.round(performance.now() - pdfStart);
      const discussion=note.consent[0];
      const recipient=note.anticipate[0].draft.split('\n')[0];

      note.text='Treatment plan: defer root canal treatment pending reassessment';
      window.dnAnticipateRefresh();
      const stale={
        correspondence: note.anticipateNeedsReview && !document.querySelector('#anticipateDocs .dn-draft'),
        consent: note.consent.every(form=>form.sourceChanged) && document.querySelector('#cfPdf').disabled,
      };
      return {
        timings:{draftingMs,pdfMs}, count, proposed, recipient, stale, recording,
        discussed:discussion.sp.some(point=>point.t===risk) && discussion.alt.some(point=>point.t===option),
        pdf: Object.values(pdf),
      };
    } finally {
      askJSON=previous.askJSON;
      window.planAllows=previous.planAllows;
      window.planUsed=previous.planUsed;
      downloads.save=previous.save;
      transcript.value=previous.transcript;
      rec.state=previous.state;
      note=null;
      consentLoad(null);
      window.dnAnticipateRefresh();
    }
  });
  const {timings, ...observations} = result;
  assert.deepEqual(observations, {
    count:{letter:1,consent:1}, recording:{requests:0,state:"Preparing consultation source"},
    proposed:'Fictional Referral Clinic',recipient:'To: Fictional Referral Clinic',
    stale:{correspondence:true,consent:true},discussed:true,
    pdf:[{format:'%PDF',branded:true},{format:'%PDF',branded:true}],
  });
  return timings;
}
