import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFile, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAdminService } from './service.mjs';
import { createLocalRepository } from './local-repository.mjs';
import { fixtures } from './fixtures.mjs';

if (!process.argv.includes('--fictional-local')) throw new Error('This launcher is for explicit fictional loopback preview only');
const portFlag=process.argv.indexOf('--port');
const port=portFlag===-1?4188:Number(process.argv[portFlag+1]);
if(!Number.isInteger(port)||port<1024||port>65535) throw new Error('Invalid loopback preview port');
const host='127.0.0.1', origin=`http://${host}:${port}`;
const scope='fictional-preview', audience='dentomic-admin-preview';
const sessions=new Map();
const registerFlag=process.argv.indexOf('--workspace-registers');
if(registerFlag!==-1){
  const report=JSON.parse(await readFile(process.argv[registerFlag+1],'utf8'));
  for(const name of ['compliance','policies','evidence','review']) fixtures[name]=report[name];
}
const repository=createLocalRepository(join(await mkdtemp(join(tmpdir(),'dentomic-admin-')),'fictional.sqlite'),fixtures);
const timer=setInterval(()=>{try{repository.tick(Date.now());}catch{console.error('Local automation tick failed');}},60000);
timer.unref();
const service=createAdminService({
  scope,audience,repository,
  identity:{verify(token) {
    const session=sessions.get(token);
    if (!session || Date.now()>=session.expiresAt || Date.now()-session.lastSeen>=300000) {
      sessions.delete(token);
      return null;
    }
    const previous={...session};
    session.lastSeen=Date.now();
    return previous;
  }},
});
const files={'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css'],'/brand.css':['brand.css','text/css']};
const json=(res,status,data)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data));};
const server=createServer(async(req,res)=>{
  res.setHeader('cache-control','no-store');
  res.setHeader('x-content-type-options','nosniff');
  res.setHeader('referrer-policy','no-referrer');
  res.setHeader('content-security-policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
  if(req.headers.host!==`${host}:${port}`) return json(res,403,{error:'Loopback preview only'});
  try {
    const url=new URL(req.url,origin);
    if(req.method==='GET' && url.pathname==='/preview/health') return json(res,200,{service:'dentomic-admin-preview',mode:'fictional',revision:3,registers:registerFlag!==-1?'workspace metadata':'fictional'});
    const local=req.headers.origin===origin && req.headers['sec-fetch-site']==='same-origin';
    const token=(req.headers.cookie||'').match(/(?:^|; )dentomic_demo=([a-f0-9]{64})(?:;|$)/)?.[1];
    if(req.method==='POST' && url.pathname==='/preview/session' && local) {
      if(sessions.size>=100) {
        for (const [id,s] of sessions) if(Date.now()>s.expiresAt || Date.now()-s.lastSeen>=300000) sessions.delete(id);
      }
      if(sessions.size>=100) return json(res,429,{error:'Preview session limit reached'});
      if(token) sessions.delete(token);
      const id=randomBytes(32).toString('hex'), now=Date.now();
      sessions.set(id,{scope,audience,subject:'fictional-owner',role:'owner',mfa:true,authAt:now,lastSeen:now,expiresAt:now+900000});
      res.setHeader('set-cookie',`dentomic_demo=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=900`);
      return json(res,200,{basis:registerFlag===-1?'Fictional data - local session':'Screened workspace registers - other sections fictional'});
    }
    if(req.method==='POST' && url.pathname==='/preview/logout' && local) {
      sessions.delete(token);
      res.setHeader('set-cookie','dentomic_demo=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
      return json(res,200,{ok:true});
    }
    if(url.pathname.startsWith('/api/admin/')) {
      let body;
      if(req.method==='POST') {
        if(!local || req.headers['content-type']!=='application/json') return json(res,403,{error:'Same-origin JSON required'});
        let raw='';
        for await(const chunk of req) {
          raw+=chunk;
          if(Buffer.byteLength(raw)>2048) return json(res,413,{error:'Request too large'});
        }
        try{body=JSON.parse(raw);}catch{return json(res,400,{error:'Invalid JSON'});}
      }
      const result=await service({method:req.method,path:url.pathname,query:url.searchParams,session:token,originValid:local,body});
      return json(res,result.status,result.body);
    }
    if(req.method==='GET' && Object.hasOwn(files,url.pathname)) {
      const [file,type]=files[url.pathname];
      res.writeHead(200,{'content-type':type+'; charset=utf-8'});
      return res.end(await readFile(new URL('./public/'+file,import.meta.url)));
    }
    return json(res,404,{error:'Page unavailable'});
  } catch { if(!res.headersSent) return json(res,500,{error:'Preview temporarily unavailable'}); res.end(); }
});
server.on('error', error => {
  console.error(error.code === 'EADDRINUSE'
    ? 'Port '+port+' is occupied. The launcher can reuse an existing verified Dentomic preview only.'
    : 'Could not bind the fictional administration preview: ' + (error.code || error.name));
  process.exitCode = 1;
});
server.listen(port,host,()=>console.log(origin));
