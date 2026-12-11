export const SONIOX_EU_STREAM = 'wss://stt-rt.eu.soniox.com/transcribe-websocket';
const MODEL = 'stt-rt-v6';
const MAX_BUFFER_BYTES = 256_000;
const MAX_AUDIO_FRAME_BYTES = 65_536;
const SAFE_TOKEN = /^[A-Za-z0-9._~+-]{8,2048}$/;

function readGrant(grant, now) {
  const expires = Date.parse(grant?.expiresAt);
  if (grant?.provider !== 'soniox' || grant.region !== 'eu' || grant.model !== MODEL ||
      grant.credentialType !== 'temporary' || grant.usageType !== 'transcribe_websocket' ||
      grant.singleUse !== true || !Number.isInteger(grant.maxSessionSeconds) ||
      grant.maxSessionSeconds < 1 || grant.maxSessionSeconds > 7200 ||
      !Number.isFinite(expires) || expires <= now() || expires > now()+600_000 ||
      typeof grant.temporaryKey !== 'string' || !SAFE_TOKEN.test(grant.temporaryKey)) {
    throw new Error('invalid_transcription_grant');
  }
  const terms = grant.context?.terms;
  if (terms !== undefined && (!Array.isArray(terms) || terms.length > 232 ||
      terms.some(term => typeof term !== 'string' || !term.trim() || term.length > 120) ||
      new TextEncoder().encode(JSON.stringify(terms)).byteLength > 9500)) {
    throw new Error('invalid_transcription_context');
  }
  return {expires, terms, maxSeconds:grant.maxSessionSeconds};
}

function normaliseToken(token) {
  if (typeof token?.text !== 'string' || !token.text || token.text.length > 4096 ||
      /^<[^>]+>$/.test(token.text) || token.translation_status === 'translation') return null;
  const start = token.start_ms, end = token.end_ms;
  const timed = Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end >= start;
  return Object.freeze({text:token.text, startMs:timed ? start : null, endMs:timed ? end : null,
    speaker: typeof token.speaker === 'string' && /^[A-Za-z0-9_.-]{1,32}$/.test(token.speaker) ? token.speaker : null,
    confidence: Number.isFinite(token.confidence) && token.confidence >= 0 && token.confidence <= 1 ? token.confidence : null});
}

// Leave time for the provider to acknowledge end of audio before the key's hard stop.
const FINALISATION_LEAD_MS = 1200;

export function openSonioxRealtime({grant, sampleRate, emit=()=>{}, signal,
  WebSocketClass=globalThis.WebSocket, now=Date.now}) {
  if (signal?.aborted) throw new Error('recording_cancelled');
  const {expires, terms, maxSeconds}=readGrant(grant,now);
  if (!Number.isInteger(sampleRate) || sampleRate<8000 || sampleRate>48000 || typeof WebSocketClass !== 'function') {
    throw new Error('unsupported_recording_format');
  }
  const config={model:MODEL,audio_format:'pcm_s16le',sample_rate:sampleRate,num_channels:1,
    language_hints:['en'],enable_speaker_diarization:true};
  if (terms?.length) config.context={terms:[...terms]};
  // The provider enforces scope and single-use on the issuer's key. The client never retries it.
  const socket=new WebSocketClass(SONIOX_EU_STREAM, ['soniox-api-key',grant.temporaryKey]);
  let state='opening', audioBytes=0, firstFinalAt=null, processedMs=null, clipped=false, startedAt=null;
  let resolveReady, resolveDone;
  const ready=new Promise(resolve=>{resolveReady=resolve;});
  const done=new Promise(resolve=>{resolveDone=resolve;});
  const finals=[], seen=new Set();
  let finishTimer, limitTimer, pauseTimer;
  const openTimer=setTimeout(()=>terminate('connection_timeout'),Math.min(8000,expires-now()));

  function terminate(reason) {
    if (state==='closed') return;
    state='closed';
    clearTimeout(openTimer); clearTimeout(limitTimer); clearTimeout(finishTimer); clearInterval(pauseTimer);
    signal?.removeEventListener('abort',cancel);
    const result={provider:'soniox',model:MODEL,complete:reason===null,reason,reachedLimit:clipped,audioMs:audioBytes*500/sampleRate,
      sessionElapsedMs:startedAt===null ? 0 : Math.max(0,now()-startedAt),
      processedMs,firstFinalAt,tokens:finals.slice(),text:finals.map(token=>token.text).join('')};
    resolveReady(false);
    resolveDone(result);
    try { if (socket.readyState<2) socket.close(); } catch { /* Already closed. */ }
    emit({type:'partial',text:'',tokens:[]});
    emit({type:'end',...result});
  }

  function finish() {
    if (state==='opening') terminate('connection_not_ready');
    if (state!=='streaming' && state!=='paused') return done;
    state='finishing';
    clearInterval(pauseTimer);
    finishTimer=setTimeout(()=>terminate('finalisation_timeout'),8000);
    try { socket.send(''); } catch { terminate('connection_interrupted'); }
    return done;
  }

  function cancel() { terminate('recording_cancelled'); }

  socket.addEventListener('open',()=>{
    if (state!=='opening') return;
    if (now()>=expires) { terminate('credential_expired'); return; }
    clearTimeout(openTimer);
    try { socket.send(JSON.stringify(config)); } catch { terminate('connection_interrupted'); return; }
    state='streaming';
    startedAt=now();
    const limitMs=maxSeconds*1000;
    const leadMs=Math.min(FINALISATION_LEAD_MS,Math.floor(limitMs/4));
    limitTimer=setTimeout(()=>{
      if (state!=='streaming' && state!=='paused') return;
      clipped=true;
      void finish();
    },limitMs-leadMs);
    resolveReady(true);
    emit({type:'ready',provider:'soniox',model:MODEL});
  });
  socket.addEventListener('error',()=>terminate('connection_interrupted'));
  socket.addEventListener('close',()=>terminate('connection_interrupted'));
  socket.addEventListener('message',event=>{
    if (state==='closed') return;
    let data;
    try {
      if (typeof event.data !== 'string' || event.data.length>1_000_000) throw new Error();
      data=JSON.parse(event.data);
    } catch { terminate('invalid_provider_response'); return; }
    if (!data || typeof data!=='object' || Array.isArray(data)) { terminate('invalid_provider_response'); return; }
    if (data.error_type || data.error_code) {
      terminate(data.error_type==='temp_api_key_session_expired'?'session_limit':'provider_rejected'); return;
    }
    if (!Array.isArray(data.tokens) || data.tokens.length>2000) { terminate('invalid_provider_response'); return; }
    if (Number.isFinite(data.total_audio_proc_ms) && data.total_audio_proc_ms >= 0) processedMs=data.total_audio_proc_ms;
    const partial=[], added=[];
    for (const source of data.tokens) {
      const token=normaliseToken(source);
      if (!token) continue;
      if (source.is_final!==true) { partial.push(token); continue; }
      // Only exact duplicates with both audio coordinates can safely be suppressed.
      const key=token.startMs===null ? null : JSON.stringify([token.startMs,token.endMs,token.speaker,token.text]);
      if (key!==null && seen.has(key)) continue;
      if (key!==null) seen.add(key);
      firstFinalAt ??= now();
      added.push(token); finals.push(token);
    }
    if (added.length) emit({type:'final',text:added.map(token=>token.text).join(''),tokens:added});
    emit({type:'partial',text:partial.map(token=>token.text).join(''),tokens:partial});
    if (data.finished===true) {
      terminate(state==='finishing' && partial.length===0 ? null : 'incomplete_finalisation');
    }
  });
  signal?.addEventListener('abort',cancel,{once:true});

  return Object.freeze({ready,done,finish,cancel,interrupt:()=>terminate('microphone_interrupted'),
    pushAudio(chunk){
      if (state!=='streaming') return false;
      const bytes=chunk instanceof ArrayBuffer ? chunk.byteLength : -1;
      if (bytes<2 || bytes%2 || bytes>MAX_AUDIO_FRAME_BYTES) { terminate('invalid_audio_frame'); return false; }
      if (audioBytes+bytes>sampleRate*2*maxSeconds) { clipped=true; void finish(); return false; }
      if (socket.bufferedAmount>MAX_BUFFER_BYTES) { terminate('connection_backpressure'); return false; }
      try { socket.send(chunk); } catch { terminate('connection_interrupted'); return false; }
      audioBytes+=bytes;
      return true;
    },
    pause(){
      if (state!=='streaming') return false;
      state='paused';
      pauseTimer=setInterval(()=>{
        try { socket.send('{"type":"keepalive"}'); } catch { terminate('connection_interrupted'); }
      },5000);
      return true;
    },
    resume(){
      if (state!=='paused') return false;
      clearInterval(pauseTimer);
      state='streaming';
      return true;
    },
  });
}

// A caller may attach independently authorised audio retention to its own recording flow.
// This capture path writes no browser storage and does not re-submit audio on interruption.
export async function startSonioxMicrophone({getGrant,emit,signal,constraints=true,
  mediaDevices=globalThis.navigator?.mediaDevices, AudioContextClass=globalThis.AudioContext,
  AudioWorkletNodeClass=globalThis.AudioWorkletNode, openRealtime=openSonioxRealtime}={}) {
  if (signal?.aborted) throw new Error('recording_cancelled');
  if (typeof getGrant!=='function' || !mediaDevices?.getUserMedia || !AudioContextClass || !AudioWorkletNodeClass) {
    throw new Error('microphone_capture_unavailable');
  }
  let stream, context, source, worklet, transport, captureStopped=false, interruptionTimer;
  const listeners=[];
  const listen=(target,name,handler)=>{
    if (typeof target?.addEventListener!=='function') return;
    target.addEventListener(name,handler);
    listeners.push(()=>target.removeEventListener(name,handler));
  };
  const stopCapture=async()=>{
    if (captureStopped) return;
    captureStopped=true;
    clearTimeout(interruptionTimer);
    listeners.forEach(remove=>remove());
    if (worklet) { worklet.port.onmessage=null; worklet.disconnect(); }
    source?.disconnect();
    stream?.getTracks().forEach(track=>track.stop());
    if (context && context.state!=='closed') await context.close().catch(()=>{});
  };
  try {
    // Request permission and confirm hardware support before issuing a billable stream grant.
    stream=await mediaDevices.getUserMedia({audio:constraints,video:false});
    if (signal?.aborted) throw new Error('recording_cancelled');
    context=new AudioContextClass({sampleRate:24000});
    await context.resume();
    await context.audioWorklet.addModule(new URL('./soniox-pcm-worklet.mjs',import.meta.url));
    source=context.createMediaStreamSource(stream);
    worklet=new AudioWorkletNodeClass(context,'dentomic-soniox-pcm',{channelCount:1,channelCountMode:'explicit',numberOfOutputs:1});
    if (signal?.aborted) throw new Error('recording_cancelled');
    transport=openRealtime({grant:await getGrant({signal}),sampleRate:context.sampleRate,emit,signal});
    void transport.done.then(stopCapture);
    const interrupt=()=>transport.interrupt ? transport.interrupt() : transport.cancel();
    for (const track of stream.getTracks()) {
      listen(track,'ended',interrupt);
      if (track.readyState==='ended') interrupt();
    }
    listen(context,'statechange',()=>{
      clearTimeout(interruptionTimer);
      if (context.state==='suspended' || context.state==='interrupted') interruptionTimer=setTimeout(interrupt,1500);
    });
    if (!await transport.ready) throw new Error('transcription_connection_unavailable');
    let finishing=false, paused=false, waitingForPause=false, flushTimer;
    worklet.port.onmessage=({data})=>{
      if (data instanceof ArrayBuffer) {
        if(transport.pushAudio(data)){
          const samples=new DataView(data);
          let squares=0;
          for(let offset=0;offset<samples.byteLength;offset+=2)squares+=(samples.getInt16(offset,true)/32768)**2;
          emit?.({type:'level',rms:Math.sqrt(squares/(samples.byteLength/2))});
        }
      }
      else if (data==='flushed' && finishing) { clearTimeout(flushTimer); void transport.finish(); }
      else if (data==='paused' && waitingForPause) {
        waitingForPause=false;
        paused=transport.pause();
      }
    };
    source.connect(worklet);
    // The processor supplies silence to destination and sends only PCM to its message port.
    worklet.connect(context.destination);
    return Object.freeze({done:transport.done,cancel:transport.cancel,
      finish(){
        if (!finishing) {
          finishing=true;
          worklet.port.postMessage('flush');
          flushTimer=setTimeout(transport.cancel,1000);
          void transport.done.then(()=>clearTimeout(flushTimer));
        }
        return transport.done;
      },
      pause(){
        if (waitingForPause || paused || finishing) return false;
        waitingForPause=true;
        worklet.port.postMessage('pause');
        return true;
      },
      resume(){
        if (!paused || finishing || !transport.resume()) return false;
        paused=false;
        worklet.port.postMessage('resume');
        return true;
      },
    });
  } catch(error) {
    transport?.cancel();
    await stopCapture();
    throw new Error(['NotAllowedError','SecurityError'].includes(error?.name)?'microphone_permission_required':
      error?.message==='recording_cancelled'?'recording_cancelled':'microphone_or_transcription_unavailable');
  }
}
