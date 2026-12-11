import test from 'node:test';
import assert from 'node:assert/strict';
import {validateStagingReceipt} from './staging_web_preflight.mjs';

test('deployed browser preflight is locked to fictional London staging read-only scope with expiry',()=>{
  const now=Date.parse('2026-12-05T12:00:00Z');
  const receipt={environment:'staging',account:'718376253441',region:'eu-west-2',readOnlyBrowserApproved:true,
    fictionalOnly:true,releaseVerified:true,buildSha256:'a'.repeat(64),origins:['https://staging.dentomic.co.uk'],expiresUtc:'2026-12-05T13:00:00Z'};
  assert.equal(validateStagingReceipt(receipt,now),receipt);
  for(const change of [{origins:['https://app.dentomic.co.uk']},{origins:['http://staging.dentomic.co.uk']},
    {environment:'production'},{account:'797205944334'},{region:'eu-west-1'},{readOnlyBrowserApproved:false},
    {fictionalOnly:false},{expiresUtc:'2026-12-05T12:00:00Z'},{buildSha256:'unknown'}]){
    assert.throws(()=>validateStagingReceipt({...receipt,...change},now));
  }
});
