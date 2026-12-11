"""Operator-only staging fixture preparation. Never executes a change set or invokes Lambda."""
import argparse
from datetime import datetime, timedelta, timezone
import hashlib
import json
import os
from pathlib import Path
import re

import bootstrap_dentomic_staging as staging
import build_staging_fixture as fixture


def configure_execution_role(apply):
    name = staging.ROLE
    role = staging.call('iam', 'get-role', '--role-name', name)['Role']
    trust = staging.trust('cloudformation.amazonaws.com')
    if (role['Arn'] != staging.ROLE_ARN or role.get('PermissionsBoundary')
            or staging.canonical(role['AssumeRolePolicyDocument']) != staging.canonical(trust)
            or staging.call('iam', 'list-attached-role-policies', '--role-name', name)['AttachedPolicies']
            or staging.call('iam', 'list-role-policies', '--role-name', name)['PolicyNames'] != ['DentomicBootstrap']):
        raise ValueError('Execution role has unexpected permissions or trust')
    baseline = staging.document(staging.allow('cloudformation:DescribeStacks', staging.STACK))
    wanted = fixture.execution_policy()
    actual = staging.call('iam', 'get-role-policy', '--role-name', name,
                          '--policy-name', 'DentomicBootstrap')['PolicyDocument']
    previous = (staging.canonical(baseline), staging.canonical(fixture.execution_policy(legacy=True)))
    if staging.canonical(actual) in previous and apply:
        staging.call('iam', 'put-role-policy', '--role-name', name, '--policy-name', 'DentomicBootstrap',
                     '--policy-document', json.dumps(wanted))
        actual = staging.call('iam', 'get-role-policy', '--role-name', name,
                              '--policy-name', 'DentomicBootstrap')['PolicyDocument']
    if staging.canonical(actual) not in (*previous, staging.canonical(wanted)):
        raise ValueError('Execution policy differs from the reviewed bootstrap or fixture policy')
    return staging.canonical(actual) == staging.canonical(wanted)


def inspect_change(change, stack, expiry):
    stack_prefix = staging.STACK.removesuffix('*')
    change_prefix = f'arn:aws:cloudformation:{staging.REGION}:{staging.ACCOUNT}:changeSet/'
    if (not re.fullmatch(re.escape(stack_prefix) + r'[a-f0-9-]+', stack)
            or not re.fullmatch(re.escape(change_prefix) + r'DentomicStaging-Fixture-[A-Za-z0-9-]+/[a-f0-9-]+', change)):
        raise ValueError('Exact Dentomic fixture change set and stack IDs required')
    row = staging.call('cloudformation', 'describe-change-set', '--change-set-name', change,
                       '--stack-name', stack)
    resource_changes = {r['ResourceChange']['LogicalResourceId']: (r['ResourceChange']['Action'],
                        r['ResourceChange']['ResourceType']) for r in row['Changes']}
    expected = {key: ('Add', value['Type']) for key, value in fixture.template()['Resources'].items()}
    if (row['Status'] != 'CREATE_COMPLETE' or row['ExecutionStatus'] != 'AVAILABLE'
            or row['StackId'] != stack or row['ChangeSetId'] != change or resource_changes != expected
            or {p['ParameterKey']: p['ParameterValue'] for p in row['Parameters']} != {'ExpiryEpoch': str(expiry)}):
        raise ValueError('Live change set differs from the reviewed fixture')
    body = staging.call('cloudformation', 'get-template', '--change-set-name', change,
                        '--template-stage', 'Original', '--query', 'TemplateBody')
    if (json.loads(body) if isinstance(body, str) else body) != fixture.template():
        raise ValueError('Live original template differs from reviewed fixture')
    result = staging.call('cloudformation', 'describe-stacks', '--stack-name', stack, '--query',
                          'Stacks[0].{status:StackStatus,role:RoleARN,protected:EnableTerminationProtection}')
    if result != {'status': 'REVIEW_IN_PROGRESS', 'role': staging.ROLE_ARN, 'protected': False}:
        raise ValueError('Expected unexecuted, deletable fixture stack with the reviewed service role')
    return sorted(resource_changes)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--change-set', required=True)
    parser.add_argument('--stack', required=True)
    parser.add_argument('--expiry', required=True, type=int)
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--output', required=True, type=Path)
    args = parser.parse_args()
    os.umask(0o077)
    staging.verify_identity()
    expiry = datetime.fromtimestamp(args.expiry, timezone.utc)
    evidence = {'account': staging.ACCOUNT, 'region': staging.REGION,
                'change_set_id': args.change_set, 'stack_id': args.stack,
                'expiry_utc': expiry.isoformat(), 'paid_testing_enabled': False,
                'automatic_teardown_verified': False, 'exclusive_guarded_invocation_verified': False}
    with args.output.open('x', encoding='utf-8') as output:
        try:
            if not timedelta(minutes=30) <= expiry - datetime.now(timezone.utc) <= timedelta(hours=24):
                raise ValueError('Expiry needs at least 30 minutes and at most 24 hours remaining')
            bundle = Path(__file__).resolve().parent
            payer = json.loads((bundle / 'AWS-STG-BUDGET-03.json').read_bytes())
            if (payer.get('target_account') != staging.ACCOUNT
                    or payer.get('budget_and_destinations_verified') is not True
                    or payer.get('reserved_window_gross_gbp') != 1.92):
                raise ValueError('Verified payer evidence and the existing reservation are required')
            evidence['budget_evidence_sha256'] = hashlib.sha256(
                (bundle / 'AWS-STG-BUDGET-03.json').read_bytes()).hexdigest()
            evidence['resources'] = inspect_change(args.change_set, args.stack, args.expiry)
            evidence['network_counts'] = staging.check_network()
            if any(evidence['network_counts'].values()):
                raise ValueError('Existing staging network connectivity requires review')
            # Arm cleanup ahead of adding provisioning privileges.
            evidence['expiry_schedule_readback'] = staging.arm_expiry(args.stack, expiry.isoformat(), args.apply)
            if args.apply and not evidence['expiry_schedule_readback']:
                raise ValueError('Automatic deletion schedule must be readable before role provisioning')
            evidence['runtime_role_verified'] = staging.ensure_role(
                fixture.RUNTIME.split('/')[-1], staging.trust('lambda.amazonaws.com'),
                fixture.runtime_policy(), args.apply)
            evidence['execution_role_verified'] = configure_execution_role(args.apply)
        except (ValueError, OSError, KeyError) as error:
            evidence['stopped'] = str(error)
            raise SystemExit(f'Preparation stopped: {error}') from None
        finally:
            evidence['utc'] = datetime.now(timezone.utc).isoformat()
            json.dump(evidence, output, indent=2)
            output.write('\n')
    print('Preparation evidence written. Change set execution and Lambda invocation remain disabled.')


if __name__ == '__main__':
    main()
