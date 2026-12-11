"""Project existing Dentomic register metadata for the local administration preview."""
import csv
from datetime import date
import hashlib
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / 'compliance' / 'working'
EVIDENCE = ROOT / 'compliance' / 'evidence'
OUT = EVIDENCE / 'admin-workspace-registers.json'

def rows(name):
    with (WORK / name).open(newline='', encoding='utf-8-sig') as stream:
        return list(csv.DictReader(stream))

def day(value):
    try:
        return date.fromisoformat(value or '').isoformat()
    except ValueError:
        return ''

def label(text):
    text = ' '.join((text or '').split())
    return '[Withheld from administration projection]' if re.search(r'@|https?://|arn:|[A-Z]:\\|\d{10,}',text,re.I) else text[:160]

def state(value):
    return {'not assessed':'not started','pending':'awaiting evidence','documented':'awaiting evidence',
            'verified':'verified','human approval required':'awaiting professional review',
            'failed':'in progress','closed for defined scope':'scoped closure only'}.get((value or '').lower(),'awaiting evidence')

def evidence_status(item):
    target=(ROOT / item['path']).resolve()
    if not target.is_relative_to(EVIDENCE) or not target.is_file() or not re.fullmatch(r'[a-f0-9]{64}',item['sha256'] or ''):
        return 'source reference only'
    with target.open('rb') as stream:
        actual=hashlib.file_digest(stream,'sha256').hexdigest()
    return 'hash matched' if actual==item['sha256'] else 'integrity mismatch'

def main():
    compliance=[]
    for n,row in enumerate(rows('control-register.csv'),1):
        compliance.append({'id':f'd-{n}','title':f"{label(row['control_id'])} {label(row['subsection'])}".strip(),
            'owner':label(row['owner']),'state':state(row['current_status']),'due':'','basis':'Control register',
            'source':'control-register.csv','evidence':'Refer to scoped working evidence'})
    for row in rows('recurring-register.csv'):
        compliance.append({'id':label(row['id']).lower(),'title':label(row['task']),'owner':label(row['owner']),
            'state':'awaiting evidence','due':day(row['next_fixed_due_date']),'basis':label(row['basis']),
            'source':'recurring-register.csv','evidence':label(row['last_evidence_id']),'trigger':label(row['event_trigger'])})
    for row in rows('VERIFIED-RENEWAL-DATES.csv'):
        compliance.append({'id':'renewal-'+label(row['id']).lower(),'title':label(row['scope']),
            'state':state(row['status']),'due':day(row['due_date']),'basis':'Verified renewal register',
            'source':'VERIFIED-RENEWAL-DATES.csv','evidence':label(row['evidence_id'])})
    policies=[{'id':label(r['policy_id']),'title':label(r['title']),'version':label(r['version']),'state':label(r['status']),
              'owner':label(r['owner']),'lastReview':day(r['last_review']),'due':day(r['next_review']),'trigger':label(r['triggers'])}
              for r in rows('policy-register.csv')]
    evidence=[{'id':label(r['evidence_id']),'controls':label(r['control_id']),'environment':label(r['environment']),
        'utc':label(r['utc']),'status':evidence_status(r),'sha256':r['sha256'] if re.fullmatch(r'[a-f0-9]{64}',r['sha256'] or '') else '',
        'version':label(r['version'])} for r in rows('evidence-register.csv')]
    review=[{'id':label(r['batch']),'title':label(r['scope']),'owner':label(r['owner']),'state':label(r['state']),
        'evidence':label(r['current_evidence'])} for r in rows('EXECUTION-REGISTER.csv')]
    report={'compliance':compliance,'policies':policies,'evidence':evidence,'review':review}
    OUT.write_text(json.dumps(report,indent=2)+'\n',encoding='utf8')
    print({k:len(v) for k,v in report.items()})

if __name__=='__main__':
    main()
