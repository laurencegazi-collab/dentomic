"""Offline, read-only due-date report. No AWS, notifications or external calls."""
import argparse, calendar, csv
from datetime import date, timedelta
from pathlib import Path

def add_months(d,n):
    y,m=divmod(d.year*12+d.month-1+n,12)
    return date(y,m+1,min(d.day,calendar.monthrange(y,m+1)[1]))

def assess(r,today):
    if r['applicability']=='Not applicable': return 'NOT APPLICABLE',''
    if r['applicability']!='Applicable': return 'CONFIRM APPLICABILITY',''
    if r['mode']=='event': return 'EVENT TRIGGER / MANUAL REVIEW',''
    if r['mode']=='fixed':
        if not r['next_fixed_due_date']: return 'DATE REQUIRED',''
        due=date.fromisoformat(r['next_fixed_due_date'])
    else:
        if not r['last_completed_date'] or not r['last_evidence_id']: return 'BASELINE CHECK REQUIRED',''
        last=date.fromisoformat(r['last_completed_date'])
        if last>today: return 'INVALID FUTURE COMPLETION',''
        n=int(r['interval'])
        if n<=0: raise ValueError('interval must be positive')
        if r['mode']=='days': due=last+timedelta(days=n)
        elif r['mode']=='months': due=add_months(last,n)
        else: raise ValueError('unknown mode')
    days=(due-today).days
    status='OVERDUE' if days<0 else 'DUE TODAY' if days==0 else 'DUE WITHIN 30 DAYS' if days<=30 else 'SCHEDULED'
    return status,due.isoformat()

def main():
    p=argparse.ArgumentParser();p.add_argument('--as-of',type=date.fromisoformat,default=date.today());a=p.parse_args()
    path=Path(__file__).resolve().parents[1]/'compliance/working/recurring-register.csv'
    print(f'Dentomic recurring compliance | {a.as_of} | dates only; not proof of compliance')
    with path.open(encoding='utf-8-sig',newline='') as f:
        for r in csv.DictReader(f):
            try: status,due=assess(r,a.as_of)
            except (ValueError,KeyError) as e: status,due='INVALID REGISTER ROW',''
            print(f"{r['id']} | {status} | {due or '-'} | {r['task']} | {r['owner']}")
if __name__=='__main__': main()
