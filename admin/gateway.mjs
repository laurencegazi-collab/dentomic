import { createAdminService } from './service.mjs';

const reject = (statusCode,error) => ({statusCode,headers:{'content-type':'application/json','cache-control':'no-store'},body:JSON.stringify({error})});

// Deploy only behind the dedicated administration JWT authorizer. No public function URL.
export function createAdminGateway({issuer,audience,scope,origin,identityStore,repository,clock=Date.now}) {
  if(!issuer || !origin?.startsWith('https://') || !identityStore || !repository) throw new TypeError('Explicit administrator gateway configuration required');
  return async event => {
    const claims=event.requestContext?.authorizer?.jwt?.claims;
    const method=event.requestContext?.http?.method;
    const path=event.rawPath;
    const now=clock();
    if(claims?.iss!==issuer || claims?.aud!==audience || claims?.token_use!=='id' ||
       !/^[a-z0-9-]{1,100}$/i.test(claims?.sub||'') || !/^[a-z0-9-]{1,100}$/i.test(claims?.jti||'') ||
       !/^\d+$/.test(claims?.exp||'') || Number(claims.exp)*1000<=now) return reject(401,'Administrator authentication required');
    if(!path?.startsWith('/api/admin/')) return reject(404,'Administration route unavailable');
    let body;
    if(method==='POST') {
      if (event.isBase64Encoded || typeof event.body!=='string' || Buffer.byteLength(event.body)>2048) return reject(400,'Invalid request body');
      try{body=JSON.parse(event.body);}catch{return reject(400,'Invalid JSON');}
      if(!body || Array.isArray(body) || typeof body!=='object') return reject(400,'Invalid request body');
    }
    try{
      const service=createAdminService({
        audience,scope,repository,clock,
        identity:{verify:async key=>{
          const verified=await identityStore.readSession(key);
          if(!verified || verified.revoked || verified.subject!==claims.sub || verified.scope!==scope ||
             verified.audience!==audience || verified.expiresAt>Number(claims.exp)*1000) return null;
          return verified;
        }},
      });
      const response=await service({method,path,query:new URLSearchParams(event.rawQueryString||''),session:claims.jti,
        originValid:event.headers?.origin===origin,body});
      return {statusCode:response.status,headers:{'content-type':'application/json','cache-control':'no-store'},body:JSON.stringify(response.body)};
    }catch{return reject(503,'Administration service unavailable');}
  };
}
