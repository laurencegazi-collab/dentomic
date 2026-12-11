const DAY=86400000;
const MINUTE=60000;
export const jobs=[
  {id:'service-health',name:'Service health',purpose:'Check screened application, provider and Lambda indicators',minutes:60,owner:'Engineering'},
  {id:'deletion-evidence',name:'Deletion assurance',purpose:'Check recorded audio purge and supplier cleanup outcomes',minutes:1440,owner:'Engineering'},
  {id:'backup-evidence',name:'Backup and recovery evidence',purpose:'Check recorded backup settings and recovery exercise due dates',minutes:1440,owner:'Security'},
  {id:'register-review',name:'Compliance evidence freshness',purpose:'Check verified deadlines and version-bound evidence',minutes:1440,owner:'DPO'},
  {id:'billing-evidence',name:'Financial reconciliation',purpose:'Check screened budget, Stripe and supplier reconciliation evidence',minutes:1440,owner:'Finance'},
  {id:'release-evidence',name:'Release and dependency evidence',purpose:'Check screened release, dependency and clinical review evidence',minutes:1440,owner:'Engineering'},
];
const order={critical:0,high:1,normal:2};
const today=now=>new Date(now).toISOString().slice(0,10);
export function deadlineStatus(record, now) {
  if(record.state==='verified' || record.state==='not applicable') return record.state;
  if(!record.due) return record.state;
  return record.due<today(now)?'overdue':record.state;
}
export function evidenceStatus(record, now) {
  if(record.status==='integrity mismatch')return record.status;
  if(record.currentVersion && record.version!==record.currentVersion)return 'version changed';
  if(record.reviewBy && record.reviewBy<today(now))return 'stale';
  return record.status;
}
export function createOperations(db, data, initial = Date.now()) {
  db.exec(`CREATE TABLE IF NOT EXISTS operations_state(id TEXT PRIMARY KEY, payload TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS automation_runs(id TEXT PRIMARY KEY, payload TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS notification_outbox(id TEXT PRIMARY KEY, payload TEXT NOT NULL);`);
  const get=db.prepare('SELECT payload FROM operations_state WHERE id=?');
  const upsert=db.prepare('INSERT INTO operations_state VALUES (?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload');
  const getRun=db.prepare('SELECT payload FROM automation_runs WHERE id=?');
  const putRun=db.prepare('INSERT INTO automation_runs VALUES (?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload');
  const allRuns=db.prepare('SELECT payload FROM automation_runs ORDER BY rowid DESC LIMIT 100');
  const putNotice=db.prepare('INSERT OR IGNORE INTO notification_outbox VALUES (?,?)');
  const notices=db.prepare('SELECT payload FROM notification_outbox ORDER BY rowid DESC LIMIT 100');
  const decode=row=>row?JSON.parse(row.payload):null;
  const transactional=fn=>{db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result;}catch(error){db.exec('ROLLBACK');throw error;}};
  function notice(id,title,kind,now){
    putNotice.run(id,JSON.stringify({id,title,kind,utc:new Date(now).toISOString(),delivery:'Local inbox only'}));
  }
  function items(now){
    const review=(data.compliance||[]).filter(row=>deadlineStatus(row,now)==='overdue').map(row=>({
      id:'due-'+row.id,title:row.title,category:'Compliance',priority:'high',owner:row.owner,due:row.due,
    }));
    return [...(data.actions||[]),...review].map(item=>({...item,state:'open',...decode(get.get(item.id))}))
      .sort((a,b)=>(order[a.priority]??2)-(order[b.priority]??2)||String(a.due||'9999').localeCompare(String(b.due||'9999')));
  }
  function recordedJobs(now){
    const runs=allRuns.all().map(decode);
    return jobs.map(job=>{
      const latest=runs.find(run=>run.job===job.id);
      const next=(latest?.scheduledAt??initial)+job.minutes*MINUTE;
      const missed=now>next+5*MINUTE;
      return {...job,schedule:`Every ${job.minutes} minutes (review configuration)`,state:missed?'missed':latest?.state||'no execution recorded',
        last:latest?.utc||'',next:new Date(next).toISOString(),retries:latest?.retries||0,durationMs:latest?.durationMs??'',
        evidence:latest?.evidence||'',cost:'No external calls in preview'};
    });
  }
  function run(job,now,manual=false){
    const slot=Math.floor(now/(job.minutes*MINUTE))*job.minutes*MINUTE;
    const id=job.id+'-'+slot;
    const existing=decode(getRun.get(id));
    if(existing && (existing.state!=='retry pending' || existing.retryAt>now))return existing;
    const retries=existing?existing.retries+1:0;
    const start=performance.now();
    const source=data.automationEvidence?.[job.id];
    const state=source?.outcome==='observed' && source.evidence ? 'verified fixture' :
      source?.outcome==='temporary failure' && retries<2 ? 'retry pending' : 'needs evidence';
    const result={id,job:job.id,name:job.name,state,retries,scheduledAt:slot,utc:new Date(now).toISOString(),
      durationMs:Math.round(performance.now()-start),evidence:source?.evidence||'',trigger:manual?'confirmed local run':'local tick',
      retryAt:state==='retry pending'?now+MINUTE*2**retries:null};
    putRun.run(id,JSON.stringify(result));
    if(state==='needs evidence')notice(id,job.name+' needs evidence','Automation',now);
    return result;
  }
  return {
    list(view,now){
      if(view==='actions')return items(now);
      if(view==='automations')return recordedJobs(now);
      if(view==='runs')return allRuns.all().map(decode);
      if(view==='notifications')return notices.all().map(decode);
      if(view==='compliance')return (data.compliance||[]).map(row=>({...row,state:deadlineStatus(row,now)}));
      if(view==='evidence')return (data.evidence||[]).map(row=>({...row,status:evidenceStatus(row,now)}));
      return null;
    },
    tick(now){return transactional(()=>{
      const missed=recordedJobs(now).filter(job=>job.state==='missed');
      for(const job of missed) notice('missed-'+job.id+'-'+job.next,job.name+' missed its expected execution','Automation',now);
      for(const row of data.compliance||[]){
        if(!row.due || ['verified','not applicable'].includes(row.state))continue;
        const days=Math.round((Date.parse(row.due)-Date.parse(today(now)))/DAY);
        if([90,60,30,14,7,1,0].includes(days)||days<0)
          notice('deadline-'+row.id+'-'+row.due+'-'+Math.max(-1,days),row.title,'Deadline',now);
      }
      const due=jobs.filter(job=>now>=initial+job.minutes*MINUTE);
      return due.map(job=>run(job,now));
    });},
    apply(action,target,actor,now){
      if(action==='run-check'){
        const job=jobs.find(item=>item.id===target);
        return job?run(job,now,true).state:null;
      }
      const item=items(now).find(entry=>entry.id===target);
      if(!item||item.state==='completed')return null;
      const states={'acknowledge-action':'acknowledged','complete-action':'completed','escalate-action':'escalated','assign-action':'assigned'};
      if(!Object.hasOwn(states,action))return null;
      const state=states[action];
      upsert.run(target,JSON.stringify({state,assigned:action==='assign-action'?actor:item.assigned||'',changedAt:new Date(now).toISOString()}));
      if(action==='escalate-action')notice('escalate-'+target,item.title,'Escalation',now);
      return state;
    }
  };
}
