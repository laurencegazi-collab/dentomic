import { createOperations } from './operations.mjs';
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';

export function createLocalRepository(path, data, startedAt=Date.now()) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS review_requests(
      actor TEXT NOT NULL, request_id TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL,
      result_id TEXT NOT NULL, timestamp INTEGER NOT NULL, audit TEXT NOT NULL, audit_hash TEXT NOT NULL,
      PRIMARY KEY(actor,request_id)
    );
    CREATE INDEX IF NOT EXISTS review_actor_timestamp ON review_requests(actor,timestamp);`);
  const existing=db.prepare('SELECT action,target,result_id,audit FROM review_requests WHERE actor=? AND request_id=?');
  const recent=db.prepare('SELECT count(*) AS count FROM review_requests WHERE actor=? AND timestamp>?');
  const previous=db.prepare('SELECT audit_hash FROM review_requests ORDER BY rowid DESC LIMIT 1');
  const insert=db.prepare('INSERT INTO review_requests VALUES(?,?,?,?,?,?,?,?)');
  const audit=db.prepare('SELECT audit FROM review_requests ORDER BY rowid DESC LIMIT ?');
  const operations=createOperations(db,data,startedAt);
  return {
    localOperations:true,
    tick:now=>operations.tick(now),
    list:(view,now=Date.now())=>operations.list(view,now)||data[view]||[],
    overview:(now=Date.now())=>({...data.overview,attention:operations.list('actions',now)
      .filter(row=>row.state!=='completed' && ['critical','high'].includes(row.priority))
      .slice(0,3).map(({title,priority,owner})=>({title,priority,owner}))}),
    audit:limit=>audit.all(limit).map(row=>JSON.parse(row.audit)),
    close:()=>db.close(),
    submit(request,now){
      db.exec('BEGIN IMMEDIATE');
      try {
        const entry=existing.get(request.actor,request.requestId);
        let response;
        if(entry) response=entry.action===request.action && entry.target===request.target
          ? {status:200,body:{id:entry.result_id,status:JSON.parse(entry.audit).outcome}}
          : {status:409,body:{error:'Request identifier already used'}};
        else if(recent.get(request.actor,now-60000).count>=10) response={status:429,body:{error:'Review request limit reached'}};
        else {
          const operation=request.action==='run-check' || request.action.endsWith('-action');
          const outcome=operation ? operations.apply(request.action,request.target,request.actor,now) : 'queued for review';
          if(!outcome){db.exec('COMMIT');return {status:409,body:{error:'Action is no longer available'}};}
          const id=randomUUID(), record={id,actor:request.actor,action:request.action,target:request.target,scope:request.scope,
            utc:new Date(now).toISOString(),outcome,previousHash:previous.get()?.audit_hash||null};
          const hash=createHash('sha256').update(JSON.stringify(record)).digest('hex');
          insert.run(request.actor,request.requestId,request.action,request.target,id,now,JSON.stringify({...record,hash}),hash);
          response={status:201,body:{id,status:record.outcome}};
        }
        db.exec('COMMIT');
        return response;
      } catch(error) {db.exec('ROLLBACK');throw error;}
    },
  };
}
