import {readFile, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';

const approvedOrigins = new Set(['https://staging.dentomic.co.uk','https://admin-staging.dentomic.co.uk']);
export function validateStagingReceipt(receipt,now=Date.now()){
  if(!receipt || receipt.environment!=='staging' || receipt.account!=='718376253441' || receipt.region!=='eu-west-2' ||
     receipt.readOnlyBrowserApproved!==true || receipt.fictionalOnly!==true || receipt.releaseVerified!==true ||
     !/^[a-f0-9]{64}$/.test(receipt.buildSha256||'') || !Array.isArray(receipt.origins) ||
     !receipt.origins.length || receipt.origins.length>approvedOrigins.size ||
     new Set(receipt.origins).size!==receipt.origins.length || receipt.origins.some(origin=>!approvedOrigins.has(origin)) ||
     !Number.isFinite(Date.parse(receipt.expiresUtc)) || Date.parse(receipt.expiresUtc)<=now) {
    throw new Error('An active screened London staging approval and identified build are required');
  }
  return receipt;
}

if(process.argv.includes('--run')){
  const [, , mode, receiptFile, evidenceFile]=process.argv;
  if(mode!=='--run'||!receiptFile||!evidenceFile)throw new Error('Provide a staging receipt and a new evidence path');
  const receipt=validateStagingReceipt(JSON.parse(await readFile(receiptFile,'utf8')));
  const require=createRequire(import.meta.url);
  const {chromium}=require(process.env.DENTOMIC_PLAYWRIGHT);
  const browser=await chromium.launch({executablePath:process.env.DENTOMIC_EDGE,headless:true,chromiumSandbox:true});
  const results=[];
  try{
    for(const origin of receipt.origins)for(const width of [1280,768,390]){
      const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',ignoreHTTPSErrors:false});
      try{
        await context.route('**/*',route=>{
          const url=new URL(route.request().url());
          return url.origin===origin && ['GET','HEAD'].includes(route.request().method())
            ? route.continue() : route.abort();
        });
        const page=await context.newPage();
        try{
          const response=await page.goto(origin,{waitUntil:'domcontentloaded',timeout:15000});
          results.push({origin,width,status:response?.status()??null,expectedOrigin:new URL(page.url()).origin===origin});
        }catch{results.push({origin,width,status:null,expectedOrigin:false});}
      }finally{await context.close();}
    }
  }finally{await browser.close();}
  await writeFile(evidenceFile,JSON.stringify({utc:new Date().toISOString(),environment:'staging',account:'718376253441',
    region:'eu-west-2',buildSha256:receipt.buildSha256,source:'Unauthenticated browser shell; no service mutations, provider calls or clinical data',
    results},null,2)+'\n',{flag:'wx'});
  if(results.some(row=>!row.expectedOrigin || !((row.status>=200 && row.status<400) || [401,403].includes(row.status)))) process.exitCode=1;
}
