import {startSonioxMicrophone} from './soniox-realtime.mjs';
import {startTranscriptionSession} from './transcription-session.mjs';

function localCapture({emit,signal,grant}){
  let samples=0,paused=false,ended=false;
  let resolve;
  const done=new Promise(finished=>{resolve=finished;});
  const stop=complete=>{
    if(!ended){
      ended=true;clearTimeout(timer);signal?.removeEventListener('abort',cancel);
      resolve({text:samples?'Simulated consultation: clinician recommended endodontic assessment for UR7. The patient is undecided.':'',
        complete,reason:complete?null:'microphone_interrupted'});
    }
    return done;
  };
  const cancel=()=>stop(false);
  const timer=setTimeout(cancel,grant.maxSessionSeconds*1000);
  signal?.addEventListener('abort',cancel,{once:true});
  return {ready:Promise.resolve(true),done,pushAudio(data){
    if(paused||ended)return false;
    samples+=data.byteLength/2;return true;
  },pause:()=>{paused=true;return true;},resume:()=>{paused=false;return true;},
  finish:()=>stop(true),cancel,interrupt:cancel};
}

export function startLocalRecording(options){
  return startTranscriptionSession({...options,startSoniox:settings=>startSonioxMicrophone({...settings,openRealtime:localCapture})});
}
