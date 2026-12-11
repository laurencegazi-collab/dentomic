"""Display recorded launch and operations status without calling external services."""

import argparse
from collections import Counter
import csv
from datetime import date
import json
from pathlib import Path

from operations_report import due_status


ROOT = Path(__file__).resolve().parents[1]


def rows(path):
    with (ROOT / path).open(encoding='utf-8-sig', newline='') as stream:
        return list(csv.DictReader(stream))


def output(as_of):
    checks = sorted((ROOT / 'compliance/evidence').glob('aws-configuration-*.json'))
    snapshot = json.loads(checks[-1].read_bytes()) if checks else None
    yield f'Dentomic operational review | {as_of}'
    yield 'Overall service health: Unknown; no verified uptime feed in this workspace.'
    yield 'Technical recommendation: Not ready for real-patient use; see LAUNCH-READINESS.md.'
    if snapshot:
        yield f"Last recorded AWS configuration collection: {snapshot['utc']}"
        yield f"Configuration responses at collection: {dict(Counter(c['status'] for c in snapshot['checks']))}"
        diagnostics = sorted((ROOT / 'compliance/evidence').glob('aws-phase4-access-diagnostics-*.json'))
        if diagnostics:
            diagnostic = json.loads(diagnostics[-1].read_bytes())
            if diagnostic['utc'] >= snapshot['utc'] and diagnostic.get('identity_verified'):
                yield f"Follow-up access results: {dict(Counter(c['status'] for c in diagnostic['checks']))}"
    else:
        yield 'Last AWS configuration collection: Not Checked.'
    yield 'Backup/restore, deletion and monitoring delivery: configuration evidence only; functional verification open.'
    yield 'Deployment, supplier changes, actual costs and renewal evidence: Unknown unless supported by separate approved records.'
    for path in ('compliance/working/recurring-register.csv', 'operations/working/maintenance-register.csv'):
        week = rows(path)
        grouped = Counter(due_status(row, as_of)[0] for row in week)
        yield f'{Path(path).name}: {dict(grouped)}'
        for row in week:
            status, due = due_status(row, as_of)
            if due and (status.startswith('DUE') or status == 'OVERDUE'):
                yield f"  {row['id']} | {status} | {due} | {row['task']}"
    risk = rows('compliance/working/risk-register.csv')
    yield f"Recorded non-closed risks: {sum(row['status'] not in ('Closed', 'Resolved') for row in risk)}"
    for row in rows('operations/working/issue-register.csv'):
        if row['status'] not in ('Closed', 'Resolved'):
            yield f"{row['id']} | {row['priority']} | {row['status']} | {row['title']}"
    releases = rows('operations/working/release-register.csv')
    if releases:
        last = releases[-1]
        yield f"Latest release-register entry: {last['release_id']} | {last['intake_status']}"
    yield f"Policies by status: {dict(Counter(r['status'] for r in rows('compliance/working/policy-register.csv')))}"
    yield 'Owner and professional decisions: see FOUNDER-DECISIONS-AND-APPROVALS.md.'


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--as-of', required=True, type=date.fromisoformat)
    print('\n'.join(output(parser.parse_args().as_of)))
