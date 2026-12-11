const byId=id=>document.getElementById(id);
const status=message=>{byId('status').textContent=message;};
const labels={actions:'Action centre',automations:'Automations',runs:'Run history',notifications:'Notifications',compliance:'Compliance calendar',evidence:'Evidence',policies:'Policies',governance:'Clinical governance',review:'Professional review',overview:'Overview',accounts:'Accounts',finance:'Finance',operations:'Operations',privacy:'Data protection',support:'Support',waiting:'Waiting list',audit:'Audit history'};
const actions={accounts:[['review-account','Queue review']],privacy:[['review-erasure','Queue review']],operations:[['review-incident','Queue review']],
  actions:[['acknowledge-action','Acknowledge'],['assign-action','Assign to me'],['escalate-action','Escalate'],['complete-action','Complete']],
  automations:[['run-check','Run local check']]};
let view='overview',offset=0,latest=0,filter='';
const headers={'content-type':'application/json'};
async function call(path,options={}) {
  const response=await fetch(path,options);
  const data=await response.json();
  if(!response.ok) throw Object.assign(new Error(data.error),{status:response.status});
  return data;
}
function element(type,text) {
  const item=document.createElement(type);
  if(text!==undefined) item.textContent=String(text);
  return item;
}
function signedIn(active) {
  byId('sign-in').hidden=active;
  byId('workspace').hidden=!active;
  byId('logout').hidden=!active;
}
async function review(action,target,button) {
  if(!confirm('Apply this local action? No external message or live system change will occur.')) return;
  button.disabled=true;
  try {
    const requestId=crypto.randomUUID();
    const result=await call('/api/admin/request',{method:'POST',headers,body:JSON.stringify({action,target,requestId,confirmed:true})});
    status(result.status==='queued for review'?'Review requested. No account, financial or infrastructure change was made.':'Local result: '+result.status);
    if(view==='actions'||view==='automations')await load(view,offset);
  } catch(error) {status(error.message);}
  finally {button.disabled=false;}
}
function show(data) {
  const results=byId('results');
  results.replaceChildren();
  if(data.measures) {
    const deck=element('div');deck.className='cards';
    for(const measure of data.measures) {
      const card=element('div');card.className='card';
      card.append(element('span',measure.label),element('strong',measure.value));deck.append(card);
    }
    if(data.attention?.length){
      const panel=element('section');panel.className='card';
      panel.append(element('h2','Needs attention'));
      const list=element('ul');
      for(const item of data.attention)list.append(element('li',item.title+' ('+item.owner+')'));
      const open=element('button','Open action centre');open.addEventListener('click',()=>void load('actions'));
      panel.append(list,open);results.append(panel);
    }
    results.append(deck);
    return;
  }
  if(!data.rows?.length) {results.append(element('p','No results.'));return;}
  const keys=Object.keys(data.rows[0]).filter(k=>!['hash','previousHash'].includes(k));
  const table=element('table'), wrap=element('div');wrap.className='table-wrap';
  const heading=table.createTHead().insertRow();
  for(const key of keys) {const th=element('th',key.replace(/([A-Z])/g,' $1')); th.scope='col';heading.append(th);}
  if(actions[view]) {const th=element('th','Review');th.scope='col';heading.append(th);}
  const body=table.createTBody();
  for(const entry of data.rows) {
    const row=body.insertRow();
    for(const key of keys) row.insertCell().textContent=entry[key]??'—';
    if(actions[view]) {
      const toolbar=element('div');toolbar.className='actions-inline';
      for(const [action,label] of actions[view]){
        const button=element('button',label);button.disabled=entry.state==='completed';
        button.addEventListener('click',()=>review(action,entry.id,button));toolbar.append(button);
      }
      row.insertCell().append(toolbar);
    }
  }
  wrap.append(table);results.append(wrap);
}
async function load(nextView,at=0) {
  const current=++latest;
  view=nextView;offset=at;
  byId('title').textContent=labels[view];
  byId('filters').hidden=['overview','audit'].includes(view);
  byId('results').replaceChildren();
  byId('next').hidden=true;
  document.querySelectorAll('[data-view]').forEach(button=>{
    if(button.dataset.view===view) button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  });
  try {
    const data=await call('/api/admin/'+view+'?'+new URLSearchParams({offset,q:filter}));
    if(current!==latest)return;
    show(data);byId('next').hidden=data.next==null;
  } catch(error) {
    if(current!==latest)return;
    if(error.status===401)signedIn(false);
    status(error.message);
  }
}
byId('preview').addEventListener('click',async()=>{
  try {const session=await call('/preview/session',{method:'POST'});byId('data-basis').textContent=session.basis;signedIn(true);status('');await load('overview');}
  catch(error){status(error.message);}
});
byId('logout').addEventListener('click',async()=>{
  try {await call('/preview/logout',{method:'POST'});latest++;signedIn(false);byId('results').replaceChildren();status('Signed out.');}
  catch(error){status(error.message);}
});
document.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>{
  filter='';byId('search').value='';status('');void load(button.dataset.view);byId('title').focus();
}));
byId('filters').addEventListener('submit',event=>{event.preventDefault();filter=byId('search').value;void load(view);});
byId('next').addEventListener('click',()=>void load(view,offset+20));
