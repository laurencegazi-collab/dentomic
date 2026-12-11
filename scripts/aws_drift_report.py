"""Offline comparison of screened AWS snapshots against an approved baseline."""

import argparse
from collections import Counter
from datetime import date, datetime
import hashlib
import json
from pathlib import Path


VOLATILE = {'Earliest', 'Latest', 'Points'}


def key(row):
    return tuple(row['command'][:2]), row['region'], row['resource']


def configuration(value):
    """Ignore advancing restore and delivery times, while retaining configuration."""
    if isinstance(value, list):
        return sorted((configuration(v) for v in value), key=lambda v: json.dumps(v, sort_keys=True))
    if isinstance(value, dict):
        return {k: configuration(v) for k, v in value.items() if k not in VOLATILE}
    return value


def approved_snapshot(file, scope):
    record = json.loads(file.read_text(encoding='utf-8'))
    if not all(record.get(k) for k in ('snapshot', 'sha256', 'approved_by', 'approved_date', 'scope')):
        raise ValueError('Baseline requires dated approval, scope, snapshot and SHA-256.')
    date.fromisoformat(record['approved_date'])
    if record['scope'] != scope:
        raise ValueError('Approved baseline scope differs from the requested scope.')
    path = file.parent / record['snapshot']
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != record['sha256'].lower():
        raise ValueError('Approved baseline snapshot checksum mismatch.')
    return json.loads(raw)


def compare(snapshot, baseline, as_of, max_age):
    current_date = datetime.fromisoformat(snapshot['utc']).date()
    if current_date > as_of:
        raise ValueError('Snapshot date is later than the report date.')
    if baseline and any(snapshot.get(k) != baseline.get(k)
                        for k in ('account_suffix', 'role', 'profile')):
        raise ValueError('Baseline concerns a different audit identity.')
    previous = {key(row): row for row in baseline['checks']} if baseline else {}
    seen = set()
    for row in snapshot['checks']:
        ref = key(row)
        seen.add(ref)
        prior = previous.get(ref)
        state = row['status']
        if state == 'inaccessible':
            result = 'inaccessible'
        elif state not in ('observed', 'absent'):
            result = 'unavailable'
        elif (as_of - current_date).days > max_age:
            result = 'outdated'
        elif not prior or prior['status'] not in ('observed', 'absent'):
            result = 'review required'
        elif state != prior['status'] or configuration(row.get('configuration')) != configuration(prior.get('configuration')):
            result = 'failed: drift'
        else:
            result = 'passed: matches baseline'
        yield ref, result
    for ref in sorted(previous.keys() - seen, key=str):
        yield ref, 'overdue: baseline check missing'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('snapshot', type=Path)
    parser.add_argument('--baseline-approval', type=Path)
    parser.add_argument('--amplify', action='store_true', help='Review Amplify in a screened CloudShell snapshot')
    parser.add_argument('--release-receipt', type=Path, help='Screened CI/deployment receipt for Amplify')
    parser.add_argument('--source-candidate', type=Path, help='Reviewed source candidate archive fingerprint record')
    parser.add_argument('--access-diagnostics', type=Path, help='Supplemental read-only failure diagnostics for this snapshot')
    parser.add_argument('--scope', default='Dentomic Phase 4 metadata')
    parser.add_argument('--as-of', required=True, type=date.fromisoformat)
    parser.add_argument('--max-age-days', required=True, type=int,
                        help='Use the cadence approved for this review scope')
    args = parser.parse_args()
    if args.max_age_days < 0:
        parser.error('Maximum age must be non-negative.')
    if bool(args.release_receipt) != bool(args.source_candidate) or (args.release_receipt and not args.amplify):
        parser.error('Supply both Amplify release receipt and source candidate in Amplify mode.')
    try:
        current = json.loads(args.snapshot.read_bytes())
        baseline = approved_snapshot(args.baseline_approval, args.scope) if args.baseline_approval else None
        if args.amplify:
            from amplify_maintenance import compare_amplify
            receipt = json.loads(args.release_receipt.read_bytes()) if args.release_receipt else None
            source = json.loads(args.source_candidate.read_bytes()) if args.source_candidate else None
            rows = list(compare_amplify(current, baseline, args.as_of, args.max_age_days, receipt, source))
            for check, result in rows:
                print(f'Amplify | {check} | {result}')
            return int(any(not result.startswith(('passed:', 'documented:')) for _, result in rows))
        if baseline and not baseline.get('identity_verified'):
            raise ValueError('Baseline identity was not verified.')
        if not current.get('identity_verified'):
            raise ValueError('Snapshot identity was not verified.')
        if args.access_diagnostics:
            diagnostics = json.loads(args.access_diagnostics.read_bytes())
            if not diagnostics.get('identity_verified') or datetime.fromisoformat(diagnostics['utc']) < datetime.fromisoformat(current['utc']):
                raise ValueError('Access diagnostics are unverified or predate the snapshot.')
            revisions = {key({**r, 'resource': r.get('resource')}): r for r in diagnostics['checks']
                         if r['status'] in ('inaccessible', 'unavailable')}
            for row in current['checks']:
                if row['status'] in ('inaccessible', 'unavailable') and (diagnostic := revisions.get(key(row))):
                    row['status'], row['reason'] = diagnostic['status'], diagnostic['reason']
        rows = list(compare(current, baseline, args.as_of, args.max_age_days))
    except (KeyError, OSError, TypeError, ValueError) as error:
        parser.exit(2, f'Drift report unavailable: {type(error).__name__}.\n')
    for (operation, region, resource), state in rows:
        print(f"{' '.join(operation)} | {region} | {resource or 'scope'} | {state}")
    print(dict(Counter(state for _, state in rows)))
    return int(any(state.startswith(('failed', 'overdue')) for _, state in rows))


if __name__ == '__main__':
    raise SystemExit(main())
