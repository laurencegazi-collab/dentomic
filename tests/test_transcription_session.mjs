import assert from 'node:assert/strict';
import test from 'node:test';
import {startTranscriptionSession} from '../inputs/application/local-development/frontend/js/transcription-session.mjs';

const sessionId='fictional-session';
const policy={sessionId,purpose:'consultation',mode:'realtime',provider:'soniox',model:'stt-rt-v6',region:'eu',revision:'reviewed-1'};
const base={sessionId,purpose:'consultation',getPolicy:async()=>policy,issueGrant:async()=>policy};
const controller={done:Promise.resolve({complete:true}),finish(){},cancel(){},pause(){return true;},resume(){return true;}};

test('server policy binds the stream, emissions and completion to one session and model',async()=>{
  const emitted=[];
  const result=await startTranscriptionSession({...base,emit:event=>emitted.push(event),startSoniox:async({getGrant,emit})=>{
    assert.equal((await getGrant()).revision,policy.revision);
    await assert.rejects(getGrant(),/recording_grant_unavailable/);
    emit({type:'final',text:'Fictional',sessionId:'uncorrelated'});
    return controller;
  }});
  assert.equal(emitted[0].sessionId,sessionId);
  assert.equal((await result.done).provider,'soniox');
  assert.equal(result.plan.model,'stt-rt-v6');
});

test('permission changes and provider failure do not silently send audio to an alternative',async()=>{
  let fallbacks=0;
  await assert.rejects(startTranscriptionSession({...base,issueGrant:async()=>({...policy,provider:'speechmatics'}),
    startSpeechmatics:()=>{fallbacks++;},startSoniox:async({getGrant})=>getGrant()}),/recording_grant_scope_changed/);
  await assert.rejects(startTranscriptionSession({...base,startSpeechmatics:()=>{fallbacks++;},
    startSoniox:async()=>{throw new Error('connection_interrupted');}}),/connection_interrupted/);
  assert.equal(fallbacks,0);
});

test('separate server-controlled Perio Precision policy can select the Speechmatics EU1 adapter',async()=>{
  const alternative={...policy,purpose:'perio',provider:'speechmatics',model:'enhanced',region:'eu1'};
  const result=await startTranscriptionSession({...base,purpose:'perio',getPolicy:async()=>alternative,
    issueGrant:async()=>alternative,startSoniox:()=>assert.fail('not selected for Perio'),
    startSpeechmatics:async({getGrant})=>{await getGrant();return controller;}});
  assert.equal(result.plan.purpose,'perio');
  assert.equal(result.plan.provider,'speechmatics');
});
