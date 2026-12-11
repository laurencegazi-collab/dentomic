import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../operations/working/integrated-staging/admin.mjs', import.meta.url), 'utf8');
const origin = 'https://staging.d2dvlr7pc0v6ys.amplifyapp.com';
const config = {origin, authDomain:'https://auth.example.invalid',clientId:'fixture',apiUrl:'https://api.example.invalid'};
const overview = {
  environment:'staging',provider:'simulated',clinicalValidation:false,mutationEnabled:false,
  usage:{scope:'this-staging-deployment',admittedRequests:63,requestLimit:200},
  health:{admissionStore:'reachable',expiryUtc:'2026-12-08T22:28:44Z'}
};

async function initialise({search='?code=fixture&state=accepted',result=overview,status=200}={}) {
  const controls = Object.fromEntries(['sign-in','sign-out','state','workspace','refresh','usage','health','expiry']
    .map(id => [id,{hidden:['workspace','sign-out'].includes(id),textContent:''}]));
  const requests = [];
  let apiStatus=status;
  const mockResponse = (code, body) => ({status:code,ok:code>=200&&code<300,json:async()=>body});
  const context = {
    URLSearchParams,
    document:{querySelector: selector=>controls[selector.slice(1)]},
    location:{origin, search, assign: url=>requests.push(url)},
    history:{replaceState(){}},
    sessionStorage:{getItem:()=>JSON.stringify({state:'accepted',verifier:'fixture'}),removeItem(){}},
    async fetch(url,options) {
      requests.push(url);
      if (url==='/runtime.json') return mockResponse(200,config);
      if (url===config.authDomain+'/oauth2/token') return mockResponse(200,{access_token:'fictional-token'});
      assert.equal(url,config.apiUrl+'/admin/overview');
      assert.equal(options.headers.authorization,'Bearer fictional-token');
      assert.equal(options.cache,'no-store');
      return mockResponse(apiStatus,result);
    }
  };
  await runInNewContext('(async()=>{'+source+'})()',context);
  return {controls,requests,expire:()=>{apiStatus=401;}};
}

test('signed-out browser does not fetch administrator data',async()=>{
  const {controls,requests}=await initialise({search:''});
  assert.deepEqual(requests,['/runtime.json']);
  assert.equal(controls.workspace.hidden,true);
});

test('verified overview shows live usage and expiry and hides it on session expiry',async()=>{
  const {controls,expire}=await initialise();
  assert.equal(controls.workspace.hidden,false);
  assert.equal(controls.usage.textContent,'63 of 200 staging requests admitted');
  assert.equal(controls.expiry.textContent,'2026-12-08 22:28:44 UTC');
  expire();
  await controls.refresh.onclick();
  assert.equal(controls.workspace.hidden,true);
  assert.equal(controls['sign-in'].hidden,false);
});

test('unexpected mutable API response and inconsistent OAuth state fail closed',async()=>{
  const unexpected=await initialise({result:{...overview,mutationEnabled:true}});
  assert.equal(unexpected.controls.workspace.hidden,true);
  const wrongState=await initialise({search:'?code=fixture&state=wrong'});
  assert.deepEqual(wrongState.requests,['/runtime.json']);
  assert.equal(wrongState.controls.workspace.hidden,true);
});
