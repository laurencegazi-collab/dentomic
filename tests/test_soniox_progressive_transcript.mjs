import test from 'node:test';
import assert from 'node:assert/strict';
import {createSonioxDictation} from '../inputs/application/local-development/frontend/js/soniox-dictation.mjs';

function setup(){
  let send, finish, stopped=0;
  const frames=[], final=[], requests=[];
  const done=new Promise(resolve=>{finish=resolve;});
  const dict=createSonioxDictation({
    request:async(op,_id,data)=>{requests.push([op,data]);return {};},
    start:async options=>{send=options.emit;return {done,finish:()=>{stopped++;return done;},pause:()=>true,resume:()=>true,cancel:()=>{}};},
    uuid:()=> '11111111-1111-4111-8111-111111111111',
  });
  dict.onProgress(value=>frames.push(value));
  dict.onFinal(value=>final.push(value.text));
  return {dict,frames,final,requests,send:event=>send(event),finish,result:()=>stopped};
}

test('interim replacements, exact confirmed spacing, and finalisation during stop',async()=>{
  const {dict,frames,final,requests,send,finish,result}=setup();
  await dict.start();
  send({type:'partial',text:'UR6'});
  send({type:'partial',text:'UR7'});
  assert.deepEqual(frames.at(-1),{confirmed:'',provisional:'UR7',active:true});
  send({type:'final',text:'UR7'});
  send({type:'partial',text:' assess'});
  assert.deepEqual(frames.at(-1),{confirmed:'UR7',provisional:' assess',active:true});
  dict.pause();
  await dict.start();
  send({type:'final',text:'. No swelling.'});
  send({type:'partial',text:''});
  assert.deepEqual(frames.at(-1),{confirmed:'UR7. No swelling.',provisional:'',active:true});
  const pending=dict.stop();
  assert.equal(result(),1);
  assert.equal(requests.length,0);
  finish({text:'UR7. No swelling.',complete:true,reason:null});
  await pending;
  assert.deepEqual(final,['UR7. No swelling.']);
  assert.deepEqual(frames.at(-1),{confirmed:'UR7. No swelling.',provisional:'',active:false});
  assert.deepEqual(requests[0],['finalise',{purpose:'consultation',text:'UR7. No swelling.',complete:true}]);
});

test('long stream displays accumulated confirmed words, removes provisional tail on disconnect and preserves prefix',async()=>{
  const {dict,frames,final,requests,send,finish}=setup();
  await dict.start();
  for(let n=0;n<1800;n++){
    send({type:'final',text:' word'});
    send({type:'partial',text:n%2?' recalculated':' unclear'});
  }
  assert.equal(frames.at(-1).confirmed.length,9000);
  assert.equal(frames.at(-1).provisional,' recalculated');
  const text=' word'.repeat(1800);
  finish({text,complete:false,reason:'connection_interrupted'});
  await dict.stop();
  assert.deepEqual(final,[text]);
  assert.equal(frames.at(-1).provisional,'');
  assert.equal(dict.interrupted,true);
  assert.deepEqual(requests[0],['finalise',{purpose:'consultation',text,complete:false}]);
});
