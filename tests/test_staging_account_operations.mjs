import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createStagingAccountOperations} from '../inputs/application/admin-portal/staging-account-operations.mjs';

test('staging disablement is scoped, audited, verified and never automatically repeated',async()=>{
  const pool='eu-west-2_clinician',subject='11111111-1111-4111-8111-111111111111';
  const rows=new Map(),events=[];
  let enabled=true;
  const adapter=createStagingAccountOperations({account:'718376253441',region:'eu-west-2',mode:'fictional-staging',
    pool,adminPool:'eu-west-2_admin',registry:id=>id==='only-clinician'?{pool,subject,fictional:true,entitlement:'Essential'}:null,
    access:{setEnabled:async(id,state)=>{assert.equal(id,subject);events.push(state?'access_enabled':'access_blocked');},revokeSessions:async()=>events.push('cutoff')},
    identity:{
      get:async input=>{assert.deepEqual(input,{pool,subject});return {enabled};},
      disable:async()=>{enabled=false;events.push('disabled');},
      signOut:async()=>events.push('revoked'),
      enable:async()=>{throw Error('ambiguous');},
    },
    journal:{
      begin:async input=>{
        const key=input.actor+':'+input.requestId,found=rows.get(key);
        if(found)return found.action!==input.action||found.target!==input.target?{state:'conflict'}:found;
        const created={...input,key,state:'created'};rows.set(key,created);return created;
      },
      complete:async(attempt,result)=>rows.set(attempt.key,{...attempt,state:'complete',result}),
      uncertain:async(attempt)=>rows.set(attempt.key,{...attempt,state:'uncertain'}),
    }});
  const request={actor:'admin',scope:'fictional-staging',target:'only-clinician',action:'suspend-customer',requestId:'one'};
  assert.equal((await adapter.submit({...request,target:'elsewhere'},1)).status,404);
  assert.equal((await adapter.submit(request,1)).body.state,'Suspended');
  assert.equal((await adapter.submit(request,2)).status,200);
  assert.deepEqual(events,['access_blocked','disabled','revoked']);
  assert.equal((await adapter.status(request.target)).entitlement,'Essential');
  const recovery={...request,action:'reactivate-customer',requestId:'two'};
  assert.equal((await adapter.submit(recovery,3)).status,503);
  assert.equal((await adapter.submit(recovery,4)).status,409);
});
