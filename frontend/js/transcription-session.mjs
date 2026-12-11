import {startSonioxMicrophone} from './soniox-realtime.mjs';

const SESSION = /^[A-Za-z0-9_-]{1,100}$/;
const REVISION = /^[A-Za-z0-9._-]{1,80}$/;
const PURPOSES = new Set(['consultation','perio']);

// The approved staging API supplies the policy and grant. This module has no provider selection UI,
// can operate alongside the existing Speechmatics path and never retries or switches suppliers.
export async function startTranscriptionSession({sessionId,purpose,getPolicy,issueGrant,
  startSpeechmatics,startSoniox=startSonioxMicrophone,emit=()=>{},signal,constraints}) {
  if (!SESSION.test(sessionId||'') || !PURPOSES.has(purpose) || typeof getPolicy!=='function' ||
      typeof issueGrant!=='function' || signal?.aborted) throw new Error('recording_scope_invalid');
  const policy=await getPolicy({sessionId,purpose,signal});
  if (signal?.aborted) throw new Error('recording_cancelled');
  if (policy?.sessionId!==sessionId || policy.purpose!==purpose || policy.mode!=='realtime' ||
      !REVISION.test(policy.revision||'') || !['soniox','speechmatics'].includes(policy.provider) ||
      !REVISION.test(policy.model||'') || typeof policy.region!=='string' ||
      (policy.provider==='soniox' && (policy.region!=='eu' || policy.model!=='stt-rt-v6')) ||
      (policy.provider==='speechmatics' && policy.region!=='eu1')) throw new Error('recording_policy_invalid');
  const {provider,model,region,revision}=policy;
  const plan=Object.freeze({sessionId,purpose,provider,model,region,revision,mode:'realtime'});
  const starter=provider==='soniox'?startSoniox:startSpeechmatics;
  if (typeof starter!=='function') throw new Error('recording_provider_unavailable');
  let requested=false;
  const session=await starter({constraints,signal,
    emit:event=>{ if (!signal?.aborted) emit({...event,...plan}); },
    getGrant:async()=>{
      if (signal?.aborted || requested) throw new Error('recording_grant_unavailable');
      requested=true;
      const grant=await issueGrant({...plan,signal});
      if (signal?.aborted || grant?.sessionId!==sessionId || grant.purpose!==purpose ||
          grant.revision!==revision || grant.provider!==provider || grant.model!==model || grant.region!==region) {
        throw new Error('recording_grant_scope_changed');
      }
      return grant;
    },
  });
  return Object.freeze({plan,done:session.done.then(result=>({...result,...plan})),
    finish:()=>session.finish(),cancel:()=>session.cancel(),pause:()=>session.pause(),resume:()=>session.resume()});
}
