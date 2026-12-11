"""Report repeated fictional clinical observations by exact release/model/prompt."""
import argparse
from collections import Counter
import csv
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
HASH = re.compile(r'[0-9a-fA-F]{64}')
SAFE_ID = re.compile(r'[A-Za-z0-9._:+/-]{1,180}')
OUTCOMES = {'Pass', 'Non-critical fail', 'Critical fail'}


def report(cases, results):
    counts, critical, secondary, seen = Counter(), [], [], set()
    for result in results:
        case, run, outcome = (result[key] for key in ('case','run_id','outcome'))
        if case not in cases or not SAFE_ID.fullmatch(run) or (case, run) in seen:
            raise ValueError('Unknown case or duplicate/invalid run identifier')
        if outcome not in OUTCOMES or not SAFE_ID.fullmatch(result['reviewer_ref']) or not SAFE_ID.fullmatch(result['evidence_ref']):
            raise ValueError('Each result requires an outcome and neutral reviewer and evidence references')
        seen.add((case, run))
        counts[case] += 1
        if outcome == 'Critical fail':
            critical.append(case)
        if outcome == 'Non-critical fail':
            secondary.append(case)
    missing = {case: count-counts[case] for case,count in cases.items() if counts[case]<count}
    return {'observations':sum(counts.values()), 'critical':sorted(set(critical)),
            'other_failures':sorted(set(secondary)), 'missing':missing}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--results',type=Path)
    p.add_argument('--build-sha')
    p.add_argument('--model')
    p.add_argument('--prompt-sha')
    a=p.parse_args()
    with (ROOT/'compliance'/'working'/'CLINICAL-REVIEW-DATASET-v0.2.csv').open(encoding='utf-8-sig',newline='') as f:
        cases={row['Case']:int(row['Minimum repeats']) for row in csv.DictReader(f)}
    if not a.results:
        print(f'{len(cases)} cases; {sum(cases.values())} planned repeats per exact build/model/prompt; no observations supplied.')
        return 0
    if not (HASH.fullmatch(a.build_sha or '') and HASH.fullmatch(a.prompt_sha or '') and SAFE_ID.fullmatch(a.model or '')):
        p.error('Recorded results require exact build and prompt SHA-256 and a safe model identifier.')
    try:
        with a.results.open(encoding='utf-8-sig',newline='') as f:
            group=[r for r in csv.DictReader(f) if (r['build_sha'],r['model'],r['prompt_sha'])==(a.build_sha,a.model,a.prompt_sha)]
        stats=report(cases,group)
    except (OSError,ValueError,KeyError) as e:
        p.error(f'Observation data rejected: {type(e).__name__}')
    print(f"{stats['observations']} recorded; {sum(stats['missing'].values())} required observations missing")
    if stats['critical']:
        print('BLOCKED by critical failures:', ', '.join(stats['critical']))
    elif stats['other_failures'] or stats['missing']:
        print('PENDING review: incomplete repeats or non-critical failures.')
    else:
        print('Observed repeat floor met with no failures; professional approval remains required.')
    return int(bool(stats['critical'] or stats['missing'] or stats['other_failures']))


if __name__=='__main__':
    raise SystemExit(main())
