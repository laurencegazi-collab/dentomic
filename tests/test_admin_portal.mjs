import test from 'node:test';
import assert from 'node:assert/strict';
import {createAdminService,createFictionalRepository} from '../inputs/application/admin-portal/service.mjs';
import {createAdminGateway} from '../inputs/application/admin-portal/gateway.mjs';
import {fixtures} from '../inputs/application/admin-portal/fixtures.mjs';

const now=Date.UTC(2026,11,5,12), scope='fictional', audience='admin-app';
const owner={subject:'owner-1',role:'owner',mfa:true,audience,scope,expiresAt:now+200000,lastSeen:now-1000,authAt:now-1000};
function setup(update={}) {
  const repository=createFictionalRepository(fixtures);
  return createAdminService({scope,audience,clock:()=>now,repository,identity:{verify:async()=>({...owner,...update})}});
}
const read=(view,query)=>({method:'GET',path:'/api/admin/'+view,session:'fixture',query});
const write={method:'POST',path:'/api/admin/request',session:'fixture',originValid:true,body:{action:'review-account',target:'account-001',requestId:'case-1',confirmed:true}};

test('administrator service rejects unsuitable identity and enforces roles', async()=>{
  for(const change of [{mfa:false},{scope:'production'},{audience:'subscriber'},{revoked:true},{expiresAt:now},{lastSeen:now-301000}])
    assert.equal((await setup(change)(read('accounts'))).status,401);
  assert.equal((await setup({role:'subscriber'})(read('accounts'))).status,403);
  assert.equal((await setup({role:'support'})(read('finance'))).status,403);
  assert.equal((await setup({role:'finance'})(read('finance'))).status,200);
  assert.equal((await setup()({...read('accounts'),session:null})).status,401);
});

test('directory supports bounded search; arbitrary API and financial operations are rejected',async()=>{
  const handle=setup();
  const result=await handle(read('accounts',new URLSearchParams({q:'therapist'})));
  assert.deepEqual(result.body.rows.map(r=>r.id),['account-002']);
  assert.equal((await handle(read('accounts',new URLSearchParams({offset:'-1'})))).status,400);
  assert.equal((await handle({...write,body:{...write.body,action:'refund'}})).status,400);
  assert.equal((await handle(read('raw-logs'))).status,403);
});

test('confirmed reviews require same origin and recent login; deduplicate and log auditable outcomes',async()=>{
  const handle=setup();
  assert.equal((await handle({...write,originValid:false})).status,403);
  assert.equal((await handle({...write,body:{...write.body,confirmed:false}})).status,400);
  assert.equal((await setup({authAt:now-181000})(write)).status,403);
  assert.equal((await handle({...write,body:{...write.body,target:'missing-record'}})).status,404);
  const first=await handle(write), repeated=await handle(write);
  assert.equal(first.status,201);
  assert.deepEqual(repeated.body,first.body);
  assert.equal((await handle({...write,body:{...write.body,target:'account-002'}})).status,409);
  const second=await handle({...write,body:{...write.body,requestId:'case-2'}});
  assert.equal(second.status,201);
  const audit=(await handle(read('audit'))).body.rows;
  assert.equal(audit.length,2);
  assert.equal(audit[0].previousHash,audit[1].hash);
});

test('dedicated gateway rejects subscriber issuers and ignores caller-selected roles',async()=>{
  const issuer='https://issuer.example.invalid/admin';
  const gateway=createAdminGateway({issuer,audience,scope,origin:'https://admin.example.invalid',clock:()=>now,
    identityStore:{readSession:async()=>({...owner,role:'support'})},repository:createFictionalRepository(fixtures)});
  const event={rawPath:'/api/admin/finance',requestContext:{http:{method:'GET'},authorizer:{jwt:{claims:{iss:issuer,aud:audience,
    token_use:'id',sub:owner.subject,jti:'fictional-session',exp:String(now/1000+300),role:'owner'}}}}};
  assert.equal((await gateway(event)).statusCode,403);
  assert.equal((await gateway({...event,rawPath:'/api/admin/accounts'})).statusCode,200);
  event.requestContext.authorizer.jwt.claims.iss='https://issuer.example.invalid/subscriber';
  assert.equal((await gateway(event)).statusCode,401);
});

test('SQLite review requests and audit hashes persist across a new repository connection', async()=>{
  const {createLocalRepository}=await import('../inputs/application/admin-portal/local-repository.mjs');
  const {mkdtemp}=await import('node:fs/promises');
  const {tmpdir}=await import('node:os');
  const {join}=await import('node:path');
  const path=join(await mkdtemp(join(tmpdir(),'dentomic-admin-test-')),'fixture.sqlite');
  const request={actor:'fixture-admin',requestId:'case-1',target:'account-001',action:'review-account',scope};
  const first=createLocalRepository(path,fixtures);
  const created=first.submit(request,now);
  assert.equal(created.status,201);
  first.close();
  const again=createLocalRepository(path,fixtures);
  assert.deepEqual(again.submit(request,now).body,created.body);
  assert.equal(again.audit(10).length,1);
  again.close();
});

test('local control calendar, retries, missed job, inbox deduplication and audit are functional',async()=>{
  const {createLocalRepository}=await import('../inputs/application/admin-portal/local-repository.mjs');
  const repository=createLocalRepository(':memory:',fixtures,now);
  const handle=()=>createAdminService({scope,audience,clock:()=>now,repository,identity:{verify:async()=>owner}});
  assert.equal((await handle()(read('compliance'))).body.rows[0].state,'overdue');
  assert.equal((await handle()(read('evidence'))).body.rows[0].status,'version changed');
  const escalation={...write,body:{action:'escalate-action',target:'fixture-incident',requestId:'escalation-1',confirmed:true}};
  assert.equal((await handle()(escalation)).body.status,'escalated');
  assert.equal((await handle()(escalation)).status,200);
  assert.equal((await handle()(read('notifications'))).body.total,1);
  const scheduled=now+24*3600000+6*60000;
  repository.tick(scheduled);
  assert.equal(repository.list('runs',scheduled).find(r=>r.job==='deletion-evidence').state,'retry pending');
  repository.tick(scheduled+60000);
  repository.tick(scheduled+180000);
  assert.equal(repository.list('runs',scheduled).find(r=>r.job==='deletion-evidence').state,'needs evidence');
  const inbox=repository.list('notifications',scheduled);
  assert.equal(new Set(inbox.map(r=>r.id)).size,inbox.length);
  assert.ok(inbox.some(r=>r.title.includes('missed its expected execution')));
  assert.ok(inbox.some(r=>r.title.includes('Deletion assurance')));
  repository.close();
});

test('professional review shows only the applicable role assignment',async()=>{
  const result=await setup({role:'clinical'})(read('review'));
  assert.equal(result.status,200);
  assert.deepEqual(result.body.rows.map(r=>r.owner),['Clinical']);
  assert.equal((await setup({role:'clinical'})(read('accounts'))).status,403);
});

test('fictional owner controls persist state, revoke old sessions and audit before and after',async()=>{
  const {createLocalRepository}=await import('../inputs/application/admin-portal/local-repository.mjs');
  const repository=createLocalRepository(':memory:',fixtures,now);
  const previewScope='fictional-preview';
  const admin=(role,scopeName=previewScope)=>createAdminService({scope:scopeName,audience,clock:()=>now,repository,
    identity:{verify:async()=>({...owner,scope:scopeName,role})}});
  const req={...write,body:{action:'suspend-customer',target:'account-001',requestId:'suspend-1',confirmed:true}};
  assert.equal(repository.verifyCustomerSession('account-001',0),true);
  assert.equal((await admin('support')(req)).status,403);
  assert.equal((await admin('owner','staging')(req)).status,403);
  const result=await admin('owner')(req);
  assert.equal(result.status,201);
  assert.equal((await admin('owner')(req)).status,200);
  assert.equal(repository.verifyCustomerSession('account-001',0),false);
  assert.equal(repository.list('accounts')[0].state,'Suspended');
  const reactivation={...req,body:{...req.body,action:'reactivate-customer',requestId:'reactivate-1'}};
  assert.equal((await admin('owner')(reactivation)).status,201);
  assert.equal(repository.verifyCustomerSession('account-001',0),false);
  assert.equal(repository.verifyCustomerSession('account-001',2),true);
  assert.deepEqual(repository.audit(20).map(r=>[r.before,r.after]),[['Suspended','Active'],['Active','Suspended']]);
  repository.close();
});

test('Stripe-shaped test snapshots map authorised prices and fail closed on conflicts',async()=>{
  const {accountBilling,subscriptionView}=await import('../inputs/application/admin-portal/billing-projection.mjs');
  const sample=fixtures.subscriptions[0];
  assert.equal(subscriptionView({...sample,livemode:true}),null);
  assert.equal(subscriptionView({...sample,priceId:'unexpected-price'}),null);
  assert.equal(accountBilling(fixtures.accounts,fixtures.subscriptions,now)[0].plan,'Premium');
  assert.equal(accountBilling(fixtures.accounts,fixtures.subscriptions,now)[1].plan,'Free');
  assert.equal(accountBilling(fixtures.accounts,[sample,{...sample,id:'different'}],now)[0].billingStatus,'unconfirmed');
});

test('cached daily cost records are scoped, idempotent and show unknown pending separately',async()=>{
  const {DatabaseSync}=await import('node:sqlite');
  const {dailyCostCache}=await import('../inputs/application/admin-portal/daily-cost-cache.mjs');
  const db=new DatabaseSync(':memory:'), cache=dailyCostCache(db);
  const seed={scope:'fictional-preview',day:'2026-12-05',postedMinor:60,pendingMinor:null,currency:'GBP',source:'screened-fixture'};
  assert.equal(cache.ingest(seed),true);
  assert.equal(cache.ingest({...seed,postedMinor:80}),false);
  assert.equal(cache.read('production-readback',now),null);
  assert.equal(cache.read(seed.scope,now).postedMinor,60);
  assert.equal(cache.read(seed.scope,now).pendingMinor,null);
  assert.equal(cache.read(seed.scope,now+86400000).freshness,'stale');
  assert.throws(()=>cache.ingest({...seed,source:'https://example.invalid/secret'}));
  db.close();
});


test('active and trial entitlements expire during a running administrator session',async()=>{
  const {createLocalRepository}=await import('../inputs/application/admin-portal/local-repository.mjs');
  const expiry=Date.UTC(2026,11,5,13);
  const data={...fixtures,subscriptions:[{...fixtures.subscriptions[0],status:'trialing',periodEnd:new Date(expiry).toISOString()}]};
  const repository=createLocalRepository(':memory:',data,now);
  try {
    assert.equal(repository.list('accounts',expiry-1)[0].plan,'Premium');
    assert.equal(repository.list('subscriptions',expiry-1)[0].status,'trialing');
    assert.equal(repository.list('accounts',expiry)[0].billingStatus,'expired');
    assert.equal(repository.list('accounts',expiry)[0].plan,'Free');
    assert.equal(repository.list('subscriptions',expiry)[0].status,'expired');
  } finally { repository.close(); }
});

test('missing, malformed and contradictory sandbox billing records grant no entitlement',async()=>{
  const {accountBilling,subscriptionView}=await import('../inputs/application/admin-portal/billing-projection.mjs');
  const sample=fixtures.subscriptions[0];
  for(const periodEnd of ['', '2027-02-30', '2027-01-02T12:00:00']) {
    const output=subscriptionView({...sample,periodEnd},now);
    assert.equal(output.status,'unconfirmed');
    assert.equal(output.plan,'Free');
  }
  const conflict={...sample,id:'conflicting',priceId:'unexpected-price'};
  assert.equal(accountBilling(fixtures.accounts,[sample,conflict],now)[0].billingStatus,'unconfirmed');
  assert.equal(accountBilling(fixtures.accounts,[conflict,sample],now)[0].plan,'Free');
});

test('Professional day pass monitoring is role scoped and distinguishes active, expired and revoked passes',async()=>{
  const {createLocalRepository}=await import('../inputs/application/admin-portal/local-repository.mjs');
  const pass=fixtures.dayPasses[0];
  const data={...fixtures,dayPasses:[pass,{...pass,id:'pass-revoked',revoked:true},{...pass,id:'pass-live',livemode:true}]};
  const repository=createLocalRepository(':memory:',data,now);
  const admin=role=>createAdminService({scope,audience,clock:()=>now,repository,identity:{verify:async()=>({...owner,role})}});
  try {
    assert.equal((await admin('support')(read('day-passes'))).status,403);
    const result=await admin('finance')(read('day-passes'));
    assert.deepEqual(result.body.rows.map(row=>[row.id,row.status]),[['pass-fixture-01','active'],['pass-revoked','revoked']]);
    assert.equal(repository.list('day-passes',Date.parse(pass.expiresAt))[0].status,'expired');
  } finally { repository.close(); }
});

test('usage accounting preserves unknowns and prevents duplicate or conflicting daily counting',async()=>{
  const {DatabaseSync}=await import('node:sqlite');
  const {createUsageAccounting}=await import('../inputs/application/admin-portal/usage-accounting.mjs');
  const db=new DatabaseSync(':memory:');
  try {
    const accounting=createUsageAccounting(db);
    const seed=fixtures.usageSnapshots[1];
    assert.equal(accounting.ingest({...seed,transcript:'fictional content to exclude'}),'recorded');
    assert.equal(accounting.ingest(seed),'duplicate');
    assert.equal(accounting.ingest({...seed,audioSeconds:5000}),'conflict');
    const [stored]=createUsageAccounting(db).list();
    assert.equal(stored.inputTokens,null);
    assert.equal(stored.audioSeconds,900);
    assert.ok(!Object.hasOwn(stored,'transcript'));
    assert.throws(()=>accounting.ingest({...seed,scope:'staging'}));
  } finally { db.close(); }
});

test('usage accounting is available to finance and denied to support',async()=>{
  assert.equal((await setup({role:'support'})(read('usage'))).status,403);
  const {createLocalRepository}=await import('../inputs/application/admin-portal/local-repository.mjs');
  const repository=createLocalRepository(':memory:',fixtures,now);
  const finance=createAdminService({scope,audience,clock:()=>now,repository,identity:{verify:async()=>({...owner,role:'finance'})}});
  try {
    const result=await finance(read('usage',new URLSearchParams({q:'account-002'})));
    assert.equal(result.status,200);
    assert.equal(result.body.rows.length,1);
    assert.equal(result.body.rows[0].inputTokens,null);
  } finally { repository.close(); }
});

test('owner can issue and revoke one overlapping fictional day pass with an audit trail',async()=>{
  const {createLocalRepository}=await import('../inputs/application/admin-portal/local-repository.mjs');
  const repository=createLocalRepository(':memory:',{...fixtures,dayPasses:[]},now);
  let clock=now;
  const get=(role,scope)=>createAdminService({scope,audience,clock:()=>clock,repository,
    identity:{verify:async()=>({...owner,role,scope,expiresAt:clock+200000,lastSeen:clock,authAt:clock})}});
  const local=get('owner','fictional-preview');
  const request={...write,body:{...write.body,action:'issue-professional-pass',target:'account-001',requestId:'pass-issue-1'}};
  try {
    assert.equal((await get('finance','fictional-preview')(request)).status,403);
    assert.equal((await get('owner','staging')(request)).status,403);
    assert.equal((await local(request)).status,201);
    assert.equal((await local(request)).status,200);
    assert.equal((await local({...request,body:{...request.body,requestId:'pass-issue-2'}})).status,409);
    const [pass]=(await local(read('day-passes'))).body.rows.filter(row=>row.managed);
    assert.equal(pass.status,'active');
    clock=Date.parse(pass.expiresAt)-1;
    assert.equal(repository.list('day-passes',clock)[0].status,'active');
    assert.equal(repository.list('day-passes',clock+1)[0].status,'expired');
    const revoke={...request,body:{...request.body,action:'revoke-professional-pass',target:pass.id,requestId:'pass-revoke-1'}};
    assert.equal((await local(revoke)).status,201);
    assert.equal(repository.list('day-passes',clock)[0].status,'revoked');
    assert.deepEqual(repository.audit(20).map(row=>row.action),['revoke-professional-pass','issue-professional-pass']);
  } finally { repository.close(); }
});


test('administrator SQLite audit refuses to display a modified record or broken page link', async()=>{
  const {createLocalRepository}=await import('../inputs/application/admin-portal/local-repository.mjs');
  const {DatabaseSync}=await import('node:sqlite');
  const {createHash}=await import('node:crypto');
  const {mkdtemp,rm}=await import('node:fs/promises');
  const {tmpdir}=await import('node:os');
  const {join}=await import('node:path');
  const dir=await mkdtemp(join(tmpdir(),'dentomic-admin-audit-'));
  const file=join(dir,'fictional.sqlite');
  const repository=createLocalRepository(file,fixtures,now);
  const editor=new DatabaseSync(file);
  const request={actor:'owner-1',scope:'fictional-preview',action:'review-account',target:'account-001',requestId:'audit-one'};
  try {
    assert.equal(repository.submit(request,now).status,201);
    assert.equal(repository.submit({...request,requestId:'audit-two'},now+1).status,201);
    const [latest,older]=repository.audit(2);
    assert.equal(latest.previousHash,older.hash);
    editor.prepare('UPDATE review_requests SET audit=? WHERE request_id=?')
      .run(JSON.stringify({...latest,outcome:'modified outcome'}),'audit-two');
    assert.throws(()=>repository.audit(1),/integrity check failed/);

    const {hash,...broken}=latest;
    broken.previousHash=null;
    const revised=createHash('sha256').update(JSON.stringify(broken)).digest('hex');
    editor.prepare('UPDATE review_requests SET audit=?,audit_hash=? WHERE request_id=?')
      .run(JSON.stringify({...broken,hash:revised}),revised,'audit-two');
    assert.throws(()=>repository.audit(1),/audit link check failed/);
  } finally {
    editor.close();
    repository.close();
    await rm(dir,{recursive:true,force:true});
  }
});
