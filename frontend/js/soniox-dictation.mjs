import {startTranscriptionSession} from './transcription-session.mjs';

// Existing Dentomic dictation contract. The normal recording controls own this
// adapter, and a disconnected stream never opens a second paid connection.
export function createSonioxDictation({request,start=startTranscriptionSession,uuid=()=>crypto.randomUUID(),constraints,purpose=()=> 'consultation',onResult=()=>{}}){
  const callbacks={state:()=>{},partial:()=>{},final:()=>{},liveFinal:()=>{},issue:()=>{},level:()=>{},progress:()=>{}};
  let active,opening,controller,identifier,ending,paused=false,outcome;
  const signalCall=(operation,id,body)=>request(operation,id,body);
  async function begin(){
    if(paused&&active){
      if(!active.resume())throw new Error('recording_resume_unavailable');
      paused=false;callbacks.state({state:'listening'});return;
    }
    if(opening||active)throw new Error('recording_busy');
    const id=uuid();
    const selected=purpose();
    const abort=new AbortController();
    identifier=id;controller=abort;outcome=undefined;
    let confirmed='', provisional='';
    function renderProgress(){
      callbacks.progress({confirmed,provisional,active:true});
    }
    renderProgress();
    opening=start({sessionId:id,purpose:selected,constraints:constraints?.(),signal:abort.signal,
      getPolicy:()=>signalCall('policy',id,{purpose:selected}),
      issueGrant:()=>signalCall('grant',id,{purpose:selected}),
      emit:event=>{
        if(identifier!==id||abort.signal.aborted)return;
        if(event.type==='final'){confirmed+=event.text;
          // Confirmed words as they arrive, for perio voice charting (it needs them live, not at the end).
          const conf=(event.tokens||[]).map(t=>t?.confidence).filter(Number.isFinite);
          if(event.text&&event.text.trim())callbacks.liveFinal({text:event.text,confidence:conf.length?Math.min(...conf):undefined});}
        if(event.type==='partial'){
          provisional=event.text;
          renderProgress();
          callbacks.partial(event);
        }
        if(event.type==='level')callbacks.level(event);
      }});
    try{
      active=await opening;
      if(abort.signal.aborted){active.cancel();active=undefined;return;}
      callbacks.state({state:'listening'});
      ending=active.done.then(async result=>{
        if(identifier!==id||abort.signal.aborted)return;
        outcome={text:result.text,complete:result.complete};
        if(result.text)callbacks.final({text:result.text});
        callbacks.progress({confirmed:result.text,provisional:'',active:false});
        active=undefined;paused=false;
        try{
          await signalCall('finalise',id,{purpose:selected,...outcome});
          if(identifier===id&&!abort.signal.aborted)onResult(id,outcome);
        }
        catch{if(identifier===id)callbacks.issue({code:'recording_save_failed'});}
        if(identifier===id&&!abort.signal.aborted)callbacks.state({state:'idle',reason:result.reason});
        return outcome;
      });
    }catch(error){
      callbacks.progress({confirmed:'',provisional:'',active:false});
      throw error;
    }finally{opening=undefined;}
  }
  return {
    protectedRecording:true,
    get sessionId(){return identifier;},
    get interrupted(){return outcome?.complete===false;},
    onState:fn=>{callbacks.state=fn;},onPartial:fn=>{callbacks.partial=fn;},
    onFinal:fn=>{callbacks.final=fn;},onLiveFinal:fn=>{callbacks.liveFinal=fn;},onIssue:fn=>{callbacks.issue=fn;},onLevel:fn=>{callbacks.level=fn;},
    onProgress:fn=>{callbacks.progress=fn;},
    start:begin,
    pause(){if(active&&!paused)paused=active.pause()===true;},
    async stop(){
      if(opening){controller?.abort();callbacks.progress({confirmed:'',provisional:'',active:false});return;}
      if(active)await active.finish();
      await ending;
    },
    newSession(){
      controller?.abort();active?.cancel();paused=false;active=undefined;identifier=undefined;outcome=undefined;ending=undefined;
      callbacks.progress({confirmed:'',provisional:'',active:false});
    },
  };
}
