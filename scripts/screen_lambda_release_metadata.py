"""Validate a field-only Lambda release export, resolve active routes and emit exact IAM scope."""
import argparse
from datetime import datetime
import json
from pathlib import Path
import re

from compare_deployed_versions import FUNCTIONS, sha256

ACCOUNT = '797205944334'
REGION = 'eu-west-2'
ARN = re.compile(rf'arn:aws:lambda:{REGION}:{ACCOUNT}:function:[A-Za-z0-9_-]{{1,64}}')
VERSION = re.compile(r'[1-9][0-9]*|\$LATEST')
ALIAS = re.compile(r'(?![0-9]+$)[A-Za-z0-9_-]{1,128}')


def fields(value, keys):
    if not isinstance(value, dict) or set(value) != set(keys.split()):
        raise ValueError('Unexpected or missing fields')


def scope(mapping):
    fields(mapping, ' '.join(FUNCTIONS))
    arns = [mapping[function] for function in FUNCTIONS]
    if any(not ARN.fullmatch(arn) for arn in arns) or len(set(arns)) != len(FUNCTIONS):
        raise ValueError('Four distinct exact London function ARNs are required')
    return arns


def timestamp(value):
    if not isinstance(value, str) or datetime.fromisoformat(value.replace('Z', '+00:00')).utcoffset() is None:
        raise ValueError('Timestamp with UTC offset required')
    return value


def version(value, published=False):
    if not VERSION.fullmatch(value) or (published and value == '$LATEST'):
        raise ValueError('Invalid version')
    return value


def normalise(export):
    fields(export, 'collected_at environment frontend_sha256 functions')
    timestamp(export['collected_at'])
    if not re.fullmatch(r'[A-Za-z0-9_-]{1,40}', export['environment']):
        raise ValueError('Invalid environment label')
    sha256(export['frontend_sha256'])
    functions = export['functions']
    fields(functions, ' '.join(FUNCTIONS))
    for fn in functions.values():
        fields(fn, 'arn active_qualifier versions aliases')
    scope({name: fn['arn'] for name, fn in functions.items()})
    result = {k: export[k] for k in ('environment', 'frontend_sha256', 'collected_at')}
    result['lambda'] = {}
    for name in FUNCTIONS:
        fn = functions[name]
        versions = {}
        for item in fn['versions']:
            fields(item, 'version code_sha256 last_modified')
            key = version(item['version'])
            if key in versions:
                raise ValueError('Duplicate version')
            sha256(item['code_sha256'])
            timestamp(item['last_modified'])
            versions[key] = item
        aliases = {}
        for item in fn['aliases']:
            fields(item, 'name primary weights')
            alias = item['name']
            if not ALIAS.fullmatch(alias) or alias in aliases:
                raise ValueError('Invalid or duplicate alias')
            primary = version(item['primary'], published=True)
            weights = item['weights']
            if not isinstance(weights, dict) or primary in weights:
                raise ValueError('Invalid weighted targets')
            for target, weight in weights.items():
                version(target, published=True)
                if type(weight) not in (float, int) or not 0 < weight < 1:
                    raise ValueError('Invalid weight')
            remaining = 1 - sum(weights.values())
            if remaining <= 0:
                raise ValueError('Invalid primary weight')
            aliases[alias] = {primary: remaining, **weights}
        qualifier = fn['active_qualifier']
        active = aliases[qualifier] if qualifier in aliases else {version(qualifier): 1}
        result['lambda'][name] = [dict(versions[target], weight=weight) for target, weight in active.items()]
    return result


def iam(mapping, action):
    return {'Version': '2012-10-17', 'Statement': [{
        'Effect': 'Allow', 'Action': action, 'Resource': scope(mapping),
        'Condition': {'StringEquals': {'aws:RequestedRegion': REGION}},
    }]}


def collect_aliases(mapping):
    from aws_configuration import run_cli, verify_identity

    arns = scope(mapping)
    verify_identity(run_cli)
    collected = {}
    for name, arn in zip(FUNCTIONS, arns):
        state, _, rows = run_cli([
            'lambda', 'list-aliases', '--function-name', arn,
            '--query', 'Aliases[].{name:Name,primary:FunctionVersion,weights:RoutingConfig.AdditionalVersionWeights}',
        ], REGION)
        if state != 'observed' or not isinstance(rows, list):
            raise ValueError('Alias metadata unavailable')
        for item in rows:
            fields(item, 'name primary weights')
            if not ALIAS.fullmatch(item['name']):
                raise ValueError('Invalid alias metadata')
            version(item['primary'], published=True)
            if item['weights'] is None:
                item['weights'] = {}
            if not isinstance(item['weights'], dict):
                raise ValueError('Invalid routing metadata')
            for target, weight in item['weights'].items():
                version(target, published=True)
                if type(weight) not in (float, int) or not 0 < weight < 1:
                    raise ValueError('Invalid routing weight')
        collected[name] = rows
    return collected


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input', type=Path)
    parser.add_argument('--output', type=Path, required=True)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--iam', choices=('aliases', 'temporary-export'))
    mode.add_argument('--collect-aliases', action='store_true', help='Explicitly run the scoped AWS alias-only check')
    args = parser.parse_args()
    try:
        raw = json.loads(args.input.read_bytes())
        if args.iam:
            action = 'lambda:ListAliases' if args.iam == 'aliases' else 'lambda:ListVersionsByFunction'
            output = iam(raw, action)
        elif args.collect_aliases:
            output = collect_aliases(raw)
        else:
            output = normalise(raw)
        with args.output.open('x', encoding='utf-8') as handle:
            json.dump(output, handle, indent=2, allow_nan=False)
            handle.write('\n')
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        print('Screening failed. Use an unused output path and an exact field-only export.')
        return 2
    print('Screened output written.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
