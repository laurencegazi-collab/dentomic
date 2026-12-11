import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import {SONIOX_EU_STREAM,openSonioxRealtime,startSonioxMicrophone} from '../inputs/application/local-development/frontend/js/soniox-realtime.mjs';

const now=()=>Date.parse('2026-12-08T20:00:00Z');
const grant={provider:'soniox',region:'eu',model:'stt-rt-v6',credentialType:'temporary',
  usageType:'transcribe_websocket',singleUse:true,maxSessionSeconds:3,temporaryKey:'fictional-single-use',
  expiresAt:'2026-12-08T20:01:00Z'};

function mockSocket(){
  let socket;
  class Socket extends EventTarget {
    readyState=0;
    bufferedAmount=0;
    sent=[];
    constructor(url,protocols){super(); Object.assign(this,{url,protocols}); socket=this;}
    open(){this.readyState=1;this.dispatchEvent(new Event('open'));}
    send(data){this.sent.push(data);}
    close(){this.readyState=3;this.dispatchEvent(new Event('close'));}
    reply(data){this.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(data)}));}
  }
  return {Socket,get:()=>socket};
}

test('fixed Soniox EU route, capped credential and server-owned context without a fallback',async()=>{
  const {Socket,get}=mockSocket();
  assert.throws(()=>openSonioxRealtime({grant:{...grant,region:'us'},sampleRate:24000,WebSocketClass:Socket,now}), /invalid_transcription_grant/);
  assert.throws(()=>openSonioxRealtime({grant:{...grant,credentialType:'permanent'},sampleRate:24000,WebSocketClass:Socket,now}), /invalid_transcription_grant/);
  assert.throws(()=>openSonioxRealtime({grant:{...grant,expiresAt:'2026-12-08T19:59:59Z'},sampleRate:24000,WebSocketClass:Socket,now}), /invalid_transcription_grant/);
  assert.equal(get(),undefined);
  const session=openSonioxRealtime({grant:{...grant,context:{terms:['furcation']},endpoint:'wss://untrusted.invalid'},sampleRate:24000,WebSocketClass:Socket,now});
  const socket=get();
  assert.equal(socket.url,SONIOX_EU_STREAM);
  assert.deepEqual(socket.protocols,['soniox-api-key','fictional-single-use']);
  socket.open();
  assert.equal(await session.ready,true);
  const setup=JSON.parse(socket.sent[0]);
  assert.deepEqual(setup.context,{terms:['furcation']});
  assert.ok(!('api_key' in setup));
  assert.ok(!('enable_reconnect' in setup));
  session.cancel();
  assert.equal((await session.done).reason,'recording_cancelled');
});

test('partials are replaced; final coordinates, speaker and negation survive completion',async()=>{
  const {Socket,get}=mockSocket();
  const events=[];
  const session=openSonioxRealtime({grant,sampleRate:24000,WebSocketClass:Socket,now,emit:event=>events.push(event)});
  const socket=get();
  socket.open();
  assert.equal(session.pushAudio(new ArrayBuffer(480)),true);
  socket.reply({tokens:[{text:'Confirm',is_final:false}]});
  const final={text:'No swelling',start_ms:0,end_ms:80,speaker:'2',is_final:true,confidence:0.99};
  socket.reply({tokens:[final,{text:' revised ?',is_final:false}]});
  socket.reply({tokens:[final]});
  assert.equal(events.filter(event=>event.type==='final').length,1);
  const finishing=session.finish();
  assert.equal(socket.sent.at(-1),'');
  socket.reply({tokens:[],finished:true,total_audio_proc_ms:10});
  const result=await finishing;
  assert.equal(result.complete,true);
  assert.equal(result.text,'No swelling');
  assert.deepEqual(result.tokens,[{text:'No swelling',startMs:0,endMs:80,speaker:'2',confidence:0.99}]);
  assert.equal(result.audioMs,10);
});

test('disconnect preserves a partial prefix and an acknowledged budget stop completes',async()=>{
  const {Socket,get}=mockSocket();
  const interrupted=openSonioxRealtime({grant,sampleRate:8000,WebSocketClass:Socket,now});
  get().open();
  get().reply({tokens:[{text:'Fictional prefix',is_final:true}]});
  get().close();
  const partial=await interrupted.done;
  assert.equal(partial.complete,false);
  assert.equal(partial.reason,'connection_interrupted');
  assert.equal(partial.text,'Fictional prefix');
  const capped=openSonioxRealtime({grant:{...grant,maxSessionSeconds:1},sampleRate:8000,WebSocketClass:Socket,now});
  get().open();
  assert.equal(capped.pushAudio(new ArrayBuffer(16000)),true);
  assert.equal(capped.pushAudio(new ArrayBuffer(2)),false);
  assert.equal(get().sent.at(-1),'');
  get().reply({tokens:[{text:'Final words',is_final:true}],finished:true});
  const result=await capped.done;
  assert.equal(result.reason,null);
  assert.equal(result.complete,true);
  assert.equal(result.reachedLimit,true);
  assert.equal(result.text,'Final words');
});

test('duration timer leaves a drain window and keeps an unacknowledged cap partial',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const {Socket,get}=mockSocket();
  const capped=openSonioxRealtime({grant:{...grant,maxSessionSeconds:32},sampleRate:8000,WebSocketClass:Socket,now});
  get().open();
  get().reply({tokens:[{text:'Confirmed prefix',is_final:true},{text:' provisional',is_final:false}]});
  t.mock.timers.tick(30_799);
  assert.notEqual(get().sent.at(-1),'');
  t.mock.timers.tick(1);
  assert.equal(get().sent.at(-1),'');
  assert.equal(capped.pushAudio(new ArrayBuffer(2)),false);
  get().reply({error_type:'temp_api_key_session_expired'});
  const result=await capped.done;
  assert.equal(result.complete,false);
  assert.equal(result.reachedLimit,true);
  assert.equal(result.reason,'session_limit');
  assert.equal(result.text,'Confirmed prefix');
});

test('duration timer commits final tokens only after a clean Soniox acknowledgement',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const {Socket,get}=mockSocket();
  const capped=openSonioxRealtime({grant:{...grant,maxSessionSeconds:32},sampleRate:8000,WebSocketClass:Socket,now});
  get().open();
  t.mock.timers.tick(30_800);
  assert.equal(get().sent.at(-1),'');
  get().reply({tokens:[{text:'Final clause',is_final:true}],finished:true});
  const result=await capped.done;
  assert.equal(result.complete,true);
  assert.equal(result.reachedLimit,true);
  assert.equal(result.text,'Final clause');
});

test('no token issuance when browser microphone access is refused',async()=>{
  const mediaDevices={getUserMedia:async()=>{throw new DOMException('blocked','NotAllowedError');}};
  await assert.rejects(startSonioxMicrophone({mediaDevices,AudioContextClass:class{},AudioWorkletNodeClass:class{},
    getGrant:()=>assert.fail('must not issue a credential')}), /microphone_permission_required/);
});

test('microphone waits for flush acknowledgement before finalising and then stops tracks',async()=>{
  let worklet, closed=0, stopped=0, finish=0, done;
  const stream={getTracks:()=>[{stop(){stopped++;}}]};
  const completed=new Promise(resolve=>{done=resolve;});
  const fakeTransport={ready:Promise.resolve(true),done:completed,cancel(){},pause(){return true;},resume(){return true;},
    pushAudio(){return true;},finish(){finish++;done({complete:true});return completed;}};
  class AudioContextClass {
    state='running'; sampleRate=24000;
    audioWorklet={addModule:async url=>assert.match(url.pathname,/soniox-pcm-worklet.mjs$/)};
    async resume(){}
    async close(){closed++;this.state='closed';}
    createMediaStreamSource(){return {connect(){},disconnect(){}};}
  }
  class AudioWorkletNodeClass {
    constructor(){this.port={postMessage:message=>{this.sent=message;}};worklet=this;}
    connect(){} disconnect(){}
  }
  const session=await startSonioxMicrophone({getGrant:async()=>grant,mediaDevices:{getUserMedia:async()=>stream},
    AudioContextClass,AudioWorkletNodeClass,openRealtime:()=>fakeTransport});
  const result=session.finish();
  assert.equal(worklet.sent,'flush');
  assert.equal(finish,0);
  worklet.port.onmessage({data:'flushed'});
  assert.deepEqual(await result,{complete:true});
  assert.equal(finish,1);
  assert.equal(stopped,1);
  assert.equal(closed,1);
});

test('audio worklet serialises little-endian PCM, flushes before pause and never emits paused audio',()=>{
  let Processor;
  const sent=[];
  vm.runInNewContext(readFileSync(new URL('../inputs/application/local-development/frontend/js/soniox-pcm-worklet.mjs',import.meta.url),'utf8'),{
    AudioWorkletProcessor:class{constructor(){this.port={postMessage:(...args)=>sent.push(args)};}},
    registerProcessor(name,classRef){assert.equal(name,'dentomic-soniox-pcm');Processor=classRef;},
  });
  const instance=new Processor();
  instance.process([[new Float32Array([-1,0,1])]]);
  instance.port.onmessage({data:'pause'});
  const pcm=new DataView(sent[0][0]);
  assert.equal(pcm.byteLength,6);
  assert.deepEqual([0,2,4].map(offset=>pcm.getInt16(offset,true)),[-32768,0,32767]);
  assert.equal(sent[1][0],'paused');
  instance.process([[new Float32Array([1,1])]]);
  instance.port.onmessage({data:'flush'});
  assert.equal(sent[2][0],'flushed');
  assert.equal(sent.length,3);
});
