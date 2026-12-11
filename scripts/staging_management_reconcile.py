"""Management CloudShell operator checkpoint for the existing staging permission set."""
import argparse
import hashlib
import json
import os
from datetime import datetime, timezone
from decimal import Decimal, ROUND_UP
from pathlib import Path
import time

from bootstrap_dentomic_staging import ACCOUNT, REGION, call, canonical, operator_policy
from bootstrap_dentomic_staging_management import MANAGEMENT, verify_scps
from testing_budget import allowance, exposure


INSTANCE = 'arn:aws:sso:::instance/ssoins-7535df96b4a0e463'
PERMISSION_SET = 'arn:aws:sso:::permissionSet/ssoins-7535df96b4a0e463/ps-7535aeebd62aafd3'
PRINCIPAL = 'd6c2f274-a021-7076-9fc5-7abfb764f153'
BASE = ('--instance-arn', INSTANCE, '--permission-set-arn', PERMISSION_SET)
HERE = Path(__file__).resolve().parent


def sso(operation, *args):
    return call('sso-admin', operation, *BASE, *args)


def policy_state(addition):
    item = sso('describe-permission-set', '--query', 'PermissionSet.{name:Name,duration:SessionDuration}')
    if item != {'name': 'DentomicStagingExecution', 'duration': 'PT1H'}:
        raise ValueError('Unexpected permission set or session duration')
    for operation, field in (
        ('list-managed-policies-in-permission-set', 'AttachedManagedPolicies'),
        ('list-customer-managed-policy-references-in-permission-set', 'CustomerManagedPolicyReferences'),
    ):
        if sso(operation, '--query', field):
            raise ValueError('Unexpected managed policies on staging permission set')
    targets = sso('list-accounts-for-provisioned-permission-set', '--query', 'AccountIds')
    assignees = sso('list-account-assignments', '--account-id', ACCOUNT, '--query',
                    'AccountAssignments[].{id:PrincipalId,type:PrincipalType}')
    if targets != [ACCOUNT] or assignees != [{'id': PRINCIPAL, 'type': 'USER'}]:
        raise ValueError('Unexpected permission set account or principal scope')
    old = operator_policy()
    proposed = dict(old, Statement=old['Statement'] + addition['Statement'])
    current = json.loads(sso('get-inline-policy-for-permission-set', '--query', 'InlinePolicy'))
    if canonical(current) not in (canonical(old), canonical(proposed)):
        raise ValueError('Current inline policy differs from both reviewed states')
    return old, proposed, current


def provision(policy):
    sso('put-inline-policy-to-permission-set', '--inline-policy', json.dumps(policy))
    result = sso('provision-permission-set', '--target-type', 'AWS_ACCOUNT', '--target-id', ACCOUNT)
    request = result['PermissionSetProvisioningStatus']['RequestId']
    for _ in range(40):
        status = call('sso-admin', 'describe-permission-set-provisioning-status', '--instance-arn', INSTANCE,
                      '--provision-permission-set-request-id', request,
                      '--query', 'PermissionSetProvisioningStatus.Status')
        if status == 'SUCCEEDED':
            if canonical(json.loads(sso('get-inline-policy-for-permission-set', '--query', 'InlinePolicy'))) != canonical(policy):
                raise ValueError('Provisioned policy read-back differs')
            return
        if status != 'IN_PROGRESS':
            break
        time.sleep(3)
    raise ValueError('Identity Center provisioning did not return verified success')


def payer_snapshot():
    result = call('ce', 'get-cost-and-usage', '--time-period', 'Start=2026-12-04,End=2026-12-05',
                  '--granularity', 'DAILY', '--metrics', 'UnblendedCost', '--no-paginate', '--filter',
                  json.dumps({'Dimensions': {'Key': 'LINKED_ACCOUNT', 'Values': [ACCOUNT]}}),
                  '--query', '{days:ResultsByTime[].{estimate:Estimated,amount:Total.UnblendedCost.Amount,'
                  'unit:Total.UnblendedCost.Unit},more:NextPageToken!=`null`}', region='us-east-1')
    days = result['days']
    if result['more'] or len(days) != 1 or days[0]['unit'] != 'USD' or days[0]['amount'] is None:
        return {'status': 'incomplete', 'staging_usd': None, 'unreported_pending_verified': False}
    value = Decimal(days[0]['amount'])
    if not value.is_finite() or value < 0:
        raise ValueError('Unexpected payer amount; leave reservation unchanged')
    gross = (value / Decimal('1.25') * Decimal('1.20')).quantize(Decimal('.01'), rounding=ROUND_UP)
    return {'status': 'provisional' if days[0]['estimate'] else 'reported',
            'staging_usd': str(value), 'gross_planning_gbp': str(gross),
            'staging_day_complete': not days[0]['estimate'] and value > 0,
            'unreported_pending_verified': False}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--rollback', action='store_true')
    args = parser.parse_args()
    os.umask(0o077)
    if call('sts', 'get-caller-identity', '--query', 'Account') != MANAGEMENT:
        raise ValueError('Run only in management-account CloudShell')
    addition = json.loads((HERE / 'staging-diagnostics-iam-addition.json').read_bytes())
    info = {'account': MANAGEMENT, 'staging_account': ACCOUNT, 'region': REGION,
            'utc': datetime.now(timezone.utc).isoformat(), 'paid_testing_enabled': False}
    with args.output.open('x', encoding='utf-8') as output:
        try:
            info['scps'] = verify_scps(['p-uzgruov9', 'p-r7ohsvwn'])
            old, proposed, current = policy_state(addition)
            desired = old if args.rollback else proposed
            print(json.dumps(addition, indent=2))
            if canonical(current) != canonical(desired):
                token = 'RESTORE-STAGING-READS' if args.rollback else 'APPLY-STAGING-READS'
                if input(f'Type {token} to confirm the displayed staging-only change: ') == token:
                    if canonical(policy_state(addition)[2]) != canonical(current):
                        raise ValueError('Permission set changed during review')
                    provision(desired)
                    info['policy_changed'] = True
            info['inline_policy_sha256'] = hashlib.sha256(json.dumps(
                canonical(policy_state(addition)[2]), sort_keys=True).encode()).hexdigest()
            current_accounts = sso('list-accounts-for-provisioned-permission-set',
                                   '--provisioning-status', 'LATEST_PERMISSION_SET_PROVISIONED',
                                   '--query', 'AccountIds')
            info['diagnostics_provisioned'] = (canonical(policy_state(addition)[2]) == canonical(proposed)
                                               and current_accounts == [ACCOUNT])
            ledger = HERE / 'testing-expenditure.csv'
            entries, total, _ = exposure(ledger)
            info['ledger_gross_gbp'] = str(total)
            if not args.rollback and entries.get('AWS-B02-initial-window') == ('AWS', 'B02', 'committed', Decimal('1.92')):
                if allowance(ledger, Decimal('.01'))[0] == 'WITHIN_LIMIT' and input(
                    'Type READ-PAYER-ONE-PAGE to authorise one GBP 0.01 planning charge against the held allowance: '
                ) == 'READ-PAYER-ONE-PAGE':
                    info['diagnostic_charge_pending_gross_gbp'] = '0.01'
                    info['payer'] = payer_snapshot()
        except (ValueError, OSError, KeyError) as error:
            info['stopped'] = str(error)
        finally:
            json.dump(info, output, indent=2)
            output.write('\n')
    print(json.dumps(info, indent=2))
    if info.get('stopped'):
        raise SystemExit('Review screened checkpoint before retrying')


if __name__ == '__main__':
    main()
