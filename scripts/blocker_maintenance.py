"""Run existing workspace assurance tools locally and print a review heartbeat."""
import argparse
from datetime import date, datetime, timezone
import json
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]


def commands(mode, day):
    stamp = day.isoformat()
    scripts = ['launch_management_report.py', 'recurring_report.py', 'operations_report.py']
    if mode in {'monthly', 'release'}:
        scripts.append('policy_report.py')
    return [[sys.executable, '-B', str(ROOT / 'scripts' / script), '--as-of', stamp] for script in scripts]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--mode', choices=['daily', 'weekly', 'monthly', 'renewal', 'release'], required=True)
    parser.add_argument('--as-of', type=date.fromisoformat, required=True)
    parser.add_argument('--heartbeat', type=Path, help='Write a new local success record after the reports pass')
    args = parser.parse_args()
    failed = 0
    for command in commands(args.mode, args.as_of):
        print(f'>>> {Path(command[2]).name}', flush=True)
        failed += subprocess.run(command, cwd=ROOT, check=False).returncode != 0
    if args.mode == 'weekly':
        print('Weekly collection requires a distinct authorised AWS CLI batch; only the recorded evidence was read.')
    if args.mode == 'renewal':
        print('Date report only. Independently verify any source renewal dates before creating reminders.')
    if args.mode == 'release':
        print('Workspace report only. Apply the existing gate to the exact candidate and its evidence.')
    if args.heartbeat and not failed:
        with args.heartbeat.open('x',encoding='utf-8') as stream:
            json.dump({'generated_utc':datetime.now(timezone.utc).isoformat(),
                       'as_of':args.as_of.isoformat(),'mode':args.mode,'status':'generated'},stream)
        print('Heartbeat records report generation only, not service health.')
    print(f'Local report heartbeat | {args.as_of.isoformat()} | {args.mode} | {"failed" if failed else "generated"}')
    return int(bool(failed))


if __name__ == '__main__':
    raise SystemExit(main())
