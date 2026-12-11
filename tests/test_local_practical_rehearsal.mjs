import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.DENTOMIC_PLAYWRIGHT);
const port=Number(process.argv[2]||4193);
const origin='http://127.0.0.1:'+port;
const browser=await chromium.launch({executablePath:process.env.DENTOMIC_EDGE,headless:true,chromiumSandbox:true,
  args:['--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    '--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
try{
  const context=await browser.newContext({permissions:['microphone'],serviceWorkers:'block'});
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  const page=await context.newPage();
  await page.goto(origin);
  await page.evaluate(()=>window.dentomicAuth.ready());
  await page.waitForFunction(()=>document.querySelector('#recLabel')?.textContent?.includes('Ready'));
  const sessions=page.locator('#tbSessions');
  await sessions.click({timeout:7000});
  try{await page.locator('#recStart').click({timeout:4500});}
  catch(error){
    const ui=await page.evaluate(()=>{
      const hidden=[];
      for(let node=document.querySelector('#recStart');node;node=node.parentElement){
        if(node.hidden||getComputedStyle(node).display==='none')hidden.push(node.id||node.className);
      }
      return {hidden,buttons:[...document.querySelectorAll('button')]
        .filter(button=>button.getClientRects().length).slice(0,20).map(button=>[button.id,button.textContent.trim()])};
    });
    throw new Error(JSON.stringify(ui),{cause:error});
  }
  await page.waitForFunction(()=>rec.state==='recording',null,{timeout:10000});
  await page.waitForTimeout(500);
  await page.locator('#recPause').click({timeout:7000});
  await page.waitForFunction(()=>rec.state==='paused');
  await page.waitForTimeout(250);
  await page.locator('#recStart').click({timeout:7000});
  await page.waitForFunction(()=>rec.state==='recording');
  await page.locator('#recStop').click({timeout:7000});
  const panel=page.locator('#recordingDraftPanel');
  await panel.waitFor();
  assert.match(await panel.locator('[name=transcript]').inputValue(),/patient is undecided/);
  await panel.getByRole('button',{name:'Generate note and referral'}).click();
  await panel.getByText('Drafts ready for clinician review.').waitFor();
  await panel.locator('[name=note]').fill('Fictional edited note');
  await panel.locator('[name=referral]').fill('Fictional edited referral');
  await panel.getByRole('button',{name:'Save edits'}).click();
  await panel.getByText('Edits saved.').waitFor();
  await page.reload();
  await page.evaluate(()=>window.dentomicAuth.ready());
  if(!(await panel.isVisible()))await sessions.click({timeout:7000});
  await panel.getByRole('button',{name:'Reopen drafts'}).click();
  await panel.getByText('Saved content reopened.').waitFor();
  assert.equal(await panel.locator('[name=note]').inputValue(),'Fictional edited note');
  assert.equal(await panel.locator('[name=referral]').inputValue(),'Fictional edited referral');
  page.once('dialog',dialog=>dialog.accept());
  await panel.getByRole('button',{name:'Delete recording and drafts'}).click();
  await panel.waitFor({state:'hidden'});
  await page.reload();
  await panel.waitFor({state:'hidden'});
  console.log('PASS: browser recording, pause/resume, final transcript, mock generation, separate edits, save, reload, reopen and deletion');
}finally{await browser.close();}
