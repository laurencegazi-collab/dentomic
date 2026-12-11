import { createHash, randomUUID } from 'node:crypto';

const roles = {
  owner: ['overview','accounts','finance','operations','privacy','support','waiting','audit','request','actions','automations','runs','notifications','compliance','evidence','policies','governance','review'],
  support: ['accounts','support'],
  finance: ['finance','review'],
  operations: ['operations','automations','runs'],
  privacy: ['privacy','compliance','evidence','policies','review'],
  clinical: ['governance','review'],
  legal: ['policies','review'],
  reporting: ['overview'],
};
const views = {
  actions:['id','title','category','priority','owner','due','state','assigned','changedAt'],
  automations:['id','name','purpose','state','schedule','last','next','durationMs','retries','owner','cost','evidence'],
  runs:['id','name','state','utc','durationMs','retries','evidence'],
  notifications:['id','title','kind','utc','delivery'],
  compliance:['id','title','state','owner','due','basis','source','evidence','trigger'],
  evidence:['id','controls','environment','utc','status','sha256','version'],
  policies:['id','title','version','state','owner','lastReview','due','trigger'],
  governance:['id','feature','state','reference','restriction'],
  review:['id','title','owner','state','evidence'],
  accounts: ['id','name','email','role','state','verified','plan','practices'],
  finance: ['id','period','metric','value','basis'],
  operations: ['id','service','state','detail'],
  privacy: ['id','kind','phase','state'],
  support: ['id','category','priority','state'],
  waiting: ['id','joined','invitation'],
};
const commands = {
  'acknowledge-action':['actions','local action acknowledgement'],
  'assign-action':['actions','local self-assignment'],
  'complete-action':['actions','local task completion'],
  'escalate-action':['actions','local escalation'],
  'run-check':['automations','local evidence check'],
  'review-account': ['accounts','account review'],
  'review-erasure': ['privacy','erasure review'],
  'review-incident': ['operations','incident review'],
};
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const response = (status, body) => ({status,body});
const shortId = /^[a-z0-9-]{1,64}$/;
const project = (row, keys) => Object.fromEntries(keys.filter(k => Object.hasOwn(row,k)).map(k => [k,row[k]]));
const pageSize = 20;

export function createAdminService({identity, repository, clock=Date.now, audience, scope}) {
  if (!identity || !repository || !audience || !scope) throw new TypeError('Explicit identity, data source and deployment scope required');
  return async ({method,path,query=new URLSearchParams(),session,originValid=false,body}) => {
    const principal = session ? await identity.verify(session) : null;
    const now = clock();
    if (!principal || principal.revoked || principal.mfa !== true || principal.audience !== audience ||
        principal.scope !== scope || !principal.subject || !Number.isFinite(principal.expiresAt) ||
        principal.expiresAt <= now || principal.expiresAt > now+900000 ||
        !Number.isFinite(principal.lastSeen) || principal.lastSeen > now || now-principal.lastSeen >= 300000) {
      return response(401,{error:'Administrator session required'});
    }
    const allowed = roles[principal.role];
    if (!Array.isArray(allowed)) return response(403,{error:'Administrator role required'});
    const view = path.split('/').at(-1);
    if (method==='GET' && path===`/api/admin/${view}` && allowed.includes(view) && view!=='request') {
      if (view==='overview') return response(200,await repository.overview(now));
      if (view==='audit') return response(200,{rows:await repository.audit(20)});
      const offset = Number(query.get('offset')||0);
      const search = (query.get('q')||'').trim().toLowerCase();
      if (!Number.isSafeInteger(offset) || offset<0 || offset>10000 || search.length>100) return response(400,{error:'Invalid filter'});
      const subjects={clinical:'Clinical',legal:'Legal',privacy:'DPO',finance:'Finance'};
      const rows = (await repository.list(view,now)).filter(row=>view!=='review' || principal.role==='owner' || row.owner===subjects[principal.role]).filter(row=>!search || views[view].some(key=>String(row[key]??'').toLowerCase().includes(search)));
      return response(200,{rows:rows.slice(offset,offset+pageSize).map(row=>project(row,views[view])),
        next:offset+pageSize<rows.length ? offset+pageSize : null,total:rows.length});
    }
    if (method==='POST' && path==='/api/admin/request') {
      if (!allowed.includes('request') || !originValid) return response(403,{error:'Request forbidden'});
      if (!Number.isFinite(principal.authAt) || now-principal.authAt>180000 || principal.authAt>now) return response(403,{error:'Recent reauthentication required'});
      const {action,target,requestId,confirmed}=body||{};
      if (typeof action!=='string' || !Object.hasOwn(commands,action) || typeof target!=='string' || !shortId.test(target) || typeof requestId!=='string' || !shortId.test(requestId) || confirmed!==true ||
          Object.keys(body).some(k=>!['action','target','requestId','confirmed'].includes(k))) return response(400,{error:'Invalid review request'});
      if ((action==='run-check' || action.endsWith('-action')) && repository.localOperations!==true) return response(403,{error:'Local workflow required'});
      const [section,kind]=commands[action];
      if (!(await repository.list(section,now)).some(row=>row.id===target)) return response(404,{error:'Target unavailable'});
      const request={actor:principal.subject,scope,action,target,requestId,kind};
      return repository.submit(request,now);
    }
    return response(403,{error:'Operation is outside the administrator role'});
  };
}

export function createFictionalRepository(data) {
  const records=[], byId=new Map();
  return {
    list:view=>data[view]||[],
    overview:()=>data.overview,
    audit:limit=>records.slice(-limit).reverse(),
    submit(request,now) {
      const key=request.actor+':'+request.requestId;
      const previous=byId.get(key);
      if(previous) return previous.request.action===request.action && previous.request.target===request.target
        ? response(200,previous.result) : response(409,{error:'Request identifier already used'});
      if(records.filter(row=>row.actor===request.actor && now-Date.parse(row.utc)<60000).length>=10) return response(429,{error:'Review request limit reached'});
      const result={id:randomUUID(),status:'queued for review'};
      const entry={id:result.id,actor:request.actor,action:request.action,target:request.target,scope:request.scope,
        utc:new Date(now).toISOString(),outcome:result.status,previousHash:records.at(-1)?.hash||null};
      records.push(Object.freeze({...entry,hash:digest(entry)}));
      byId.set(key,{request,result});
      return response(201,result);
    },
  };
}
