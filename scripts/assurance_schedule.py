"""Offline evidence freshness, heartbeat and verified-date reminder report."""
import argparse
import csv
from datetime import date, datetime, timedelta, timezone
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]


def reminder_windows(due, as_of):
    days=(due-as_of).days
    if days < 0:
        return 'OVERDUE'
    return next((f'WITHIN {n} DAYS' for n in (0,30,60,90) if days<=n),'OUTSIDE 90 DAYS')


def freshness(stamp, as_of, maximum_days):
    if stamp is None:
        return 'NOT RECORDED'
    days=(as_of-stamp).days
    if days < 0:
        return 'DATE CONFLICT'
    return 'STALE' if days>maximum_days else 'WITHIN REVIEW WINDOW'


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--as-of',type=date.fromisoformat,required=True)
    p.add_argument('--heartbeat',type=Path,help='Optional local JSON with a UTC generated_utc timestamp')
    args=p.parse_args()
    work=ROOT/'compliance'/'working'
    evidence=ROOT/'compliance'/'evidence'
    snapshots=sorted(evidence.glob('aws-configuration-*.json'))
    recent=json.loads(snapshots[-1].read_bytes()) if snapshots else {}
    stamp=date.fromisoformat(recent['utc'][:10]) if recent.get('identity_verified') else None
    print('Weekly scoped AWS audit evidence:',freshness(stamp,args.as_of,7))
    print('Daily drift baseline: review pending; no approved equality is inferred')
    pulse=None
    if args.heartbeat:
        stamp_text=json.loads(args.heartbeat.read_bytes())['generated_utc']
        pulse=datetime.fromisoformat(stamp_text).astimezone(timezone.utc).date()
    print('Local report heartbeat:',freshness(pulse,args.as_of,1))
    reminders=0
    with (work/'VERIFIED-RENEWAL-DATES.csv').open(encoding='utf-8-sig',newline='') as f:
        for r in csv.DictReader(f):
            if not (r['status']=='Verified' and r['evidence_id'] and r['due_date']):
                continue
            due=date.fromisoformat(r['due_date'])
            result=reminder_windows(due,args.as_of)
            if result!='OUTSIDE 90 DAYS':
                reminders+=1
                print(f"{r['id']} | {result} | {due.isoformat()}")
    print(f'{reminders} verified renewal reminders in scope. Unverified dates are excluded.')
    print('Local reporting only. No notification was sent.')


if __name__=='__main__':
    main()
