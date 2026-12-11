"""Local, offline operational report; no deployment, credentials or network."""
import argparse, csv
from datetime import date
from pathlib import Path
from recurring_report import assess
ROOT=Path(__file__).resolve().parents[1]

def read_rows(path):
    with path.open(encoding='utf-8-sig',newline='') as f:
        return list(csv.DictReader(f))

def due_status(row,today):
    try:
        status,due=assess(row,today)
        if status=='SCHEDULED' and row['mode']=='fixed':
            days=(date.fromisoformat(due)-today).days
            if days<=60: status='DUE WITHIN 60 DAYS'
            elif days<=90: status='DUE WITHIN 90 DAYS'
        return status,due
    except (ValueError,KeyError,TypeError):
        return 'INVALID REGISTER ROW',''

def gate_blockers(rows,version,expected):
    errors=[]
    if not version.strip(): errors.append('Candidate version required')
    ids=[r.get('id','') for r in rows]
    if not expected or set(ids)!=set(expected) or len(ids)!=len(set(ids)):
        errors.append('Missing, unexpected or duplicate release checks')
    for r in rows:
        i=r.get('id','?')
        if r.get('candidate_version')!=version: errors.append(f'{i}: candidate version mismatch')
        if r.get('status') not in ('Pass','Not applicable'): errors.append(f'{i}: test not passed')
        if not r.get('evidence_id','').strip() or not r.get('reviewed_by','').strip(): errors.append(f'{i}: evidence/reviewer missing')
        if r.get('status')=='Not applicable' and not r.get('na_reason','').strip(): errors.append(f'{i}: applicability rationale missing')
    return errors

def main():
    p=argparse.ArgumentParser();p.add_argument('--as-of',type=date.fromisoformat,default=date.today());p.add_argument('--gate',type=Path);p.add_argument('--version',default='');a=p.parse_args()
    print(f'Dentomic operations | {a.as_of} | local register review, not live verification')
    if a.gate:
        expected=[r['id'] for r in read_rows(ROOT/'operations/templates/release-gate.csv')]
        blockers=gate_blockers(read_rows(a.gate),a.version,expected)
        print('\n'.join(blockers) if blockers else 'Checklist fields complete; human release approval still required.')
        return 1 if blockers else 0
    for name in ('compliance/working/recurring-register.csv','operations/working/maintenance-register.csv'):
        print('\n'+name)
        for r in read_rows(ROOT/name):
            s,d=due_status(r,a.as_of);print(f"{r['id']} | {s} | {d or '-'} | {r['task']} | {r['owner']}")
    for name in ('issue-register.csv','incident-register.csv'):
        print('\n'+name)
        for r in read_rows(ROOT/'operations/working'/name):
            if r['status'] not in ('Closed','Resolved'):
                print(f"{r['id']} | {r.get('priority',r.get('severity',''))} | {r['status']} | {r.get('due_date') or 'DATE REQUIRED'} | {r['owner']} | {r['next_action']}")
    return 0
if __name__=='__main__': raise SystemExit(main())
