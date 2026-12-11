"""Management CloudShell bootstrap. Upload alongside bootstrap_dentomic_staging.py."""
import argparse
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
import hashlib
import json
import os
from pathlib import Path
import re
import time

from bootstrap_dentomic_staging import ACCOUNT, canonical, call, configure_local, operator_policy
from bootstrap_dentomic_staging import require_account


MANAGEMENT = '110106167909'
PRODUCTION = '797205944334'
NAME = 'DentomicStagingExecution'
AUDIT_NAME = 'DentomicComplianceAudit'
AUDIT_USER = 'dentomic-audit'
BUDGET = 'Dentomic-Staging-Initial-Test-OneOff'
RECIPIENT = 'hello@dentomic.co.uk'
AUDIT_ACTIONS = frozenset("""
sts:GetCallerIdentity
s3:ListAllMyBuckets s3:GetBucketLocation s3:GetEncryptionConfiguration
s3:GetBucketPublicAccessBlock s3:GetBucketPolicyStatus s3:GetLifecycleConfiguration
s3:GetBucketVersioning s3:GetReplicationConfiguration
dynamodb:ListTables dynamodb:DescribeTable dynamodb:DescribeTimeToLive
dynamodb:DescribeContinuousBackups dynamodb:ListBackups
logs:DescribeLogGroups logs:DescribeSubscriptionFilters logs:DescribeAccountPolicies
bedrock:ListInferenceProfiles bedrock:GetInferenceProfile bedrock:GetModelInvocationLoggingConfiguration
backup:ListBackupPlans backup:ListBackupVaults backup:ListProtectedResources
cloudformation:ListStacks cloudformation:ListStackResources cloudformation:DescribeStackResources
cloudtrail:ListTrails cloudtrail:DescribeTrails cloudtrail:GetTrail cloudtrail:GetTrailStatus cloudtrail:GetEventSelectors
events:ListRules events:DescribeRule events:ListTargetsByRule
cloudwatch:DescribeAlarms cloudwatch:ListMetrics cloudwatch:GetMetricStatistics cloudwatch:GetMetricData
lambda:ListAliases lambda:GetAlias
sns:ListTopics sns:ListSubscriptionsByTopic
iam:GetAccountSummary
""".lower().split())


def audit_policy_digest(inline):
    """Accept explicit metadata actions only. Wildcards, NotAction and external policies fail closed."""
    doc = json.loads(inline)
    statements = doc.get('Statement')
    if isinstance(statements, dict):
        statements = [statements]
    if not isinstance(statements, list) or not statements:
        raise ValueError('Production audit inline policy must contain reviewed metadata grants')
    seen = set()
    for row in statements:
        if row.get('Effect') == 'Deny':
            continue
        if row.get('Effect') != 'Allow' or 'NotAction' in row or 'NotResource' in row:
            raise ValueError('Production audit policy does not use explicit allow statements')
        actions = row.get('Action')
        if isinstance(actions, str):
            actions = [actions]
        if not isinstance(actions, list) or not actions or not all(isinstance(action, str) for action in actions):
            raise ValueError('Production audit policy contains an invalid action')
        seen.update(action.lower() for action in actions)
    if not seen or not seen <= AUDIT_ACTIONS:
        raise ValueError('Production audit policy includes actions outside the explicit metadata allowlist')
    return hashlib.sha256(json.dumps(canonical(doc), sort_keys=True).encode()).hexdigest()


def verify_audit(sso, instance_args, arn):
    audit = [*instance_args, '--permission-set-arn', arn]
    if (sso('list-managed-policies-in-permission-set', *audit, '--query', 'AttachedManagedPolicies')
            or sso('list-customer-managed-policy-references-in-permission-set', *audit,
                   '--query', 'CustomerManagedPolicyReferences')):
        raise ValueError('Production audit policy has managed attachments that this check cannot attest')
    provisioned = sso('list-accounts-for-provisioned-permission-set', *audit, '--query', 'AccountIds')
    current = sso('list-accounts-for-provisioned-permission-set', *audit, '--provisioning-status',
                  'LATEST_PERMISSION_SET_PROVISIONED', '--query', 'AccountIds')
    if set(provisioned) != {PRODUCTION} or set(current) != {PRODUCTION}:
        raise ValueError('Production audit permission set scope or provisioned policy version is unverified')
    return audit_policy_digest(sso('get-inline-policy-for-permission-set', *audit, '--query', 'InlinePolicy'))


def validate_shared_assignments(rows, audit_arn, staging_arn):
    pairs = {(row['account'], row['set']) for row in rows}
    allowed = {(PRODUCTION, audit_arn)}
    if staging_arn:
        allowed.add((ACCOUNT, staging_arn))
    if (PRODUCTION, audit_arn) not in pairs or not pairs <= allowed:
        raise ValueError('Audit identity must have only the verified production audit and approved staging assignments')


def decimal_arg(value):
    try:
        result = Decimal(value)
    except InvalidOperation:
        raise argparse.ArgumentTypeError('enter a verified decimal amount; an unset shell variable is empty') from None
    if not result.is_finite():
        raise argparse.ArgumentTypeError('enter a finite decimal amount')
    return result


def budget_input(file, fx, vat, ledger_ref):
    data = json.loads(file.read_bytes())
    budget = data['Budget']
    maximum = min(Decimal('35'), Decimal('10') * (1 + vat))
    amount = Decimal(budget['BudgetLimit']['Amount'])
    valid_types = {'IncludeTax': False, 'IncludeCredit': False, 'IncludeRefund': False}
    expected_keys = {'BudgetName', 'BudgetType', 'TimeUnit', 'TimePeriod', 'BudgetLimit', 'CostFilters', 'CostTypes'}
    if (set(budget) != expected_keys or budget['BudgetName'] != BUDGET or budget['BudgetType'] != 'COST'
            or budget['TimeUnit'] != 'MONTHLY' or budget['BudgetLimit']['Unit'] != 'USD'
            or budget['CostFilters'] != {'LinkedAccount': [ACCOUNT]} or budget['CostTypes'] != valid_types
            or not fx.is_finite() or fx <= 0 or not vat.is_finite() or not 0 <= vat <= 1
            or not amount.is_finite() or amount <= 0 or amount / fx * (1 + vat) > maximum
            or not ledger_ref.strip() or set(data) != {'Budget', 'NotificationsWithSubscribers'}):
        raise ValueError('Budget differs from the approved staging-only amount, scope or reconciliation')
    start, end = [datetime.fromisoformat(budget['TimePeriod'][k].replace('Z', '+00:00')) for k in ('Start', 'End')]
    if not start <= datetime.now(timezone.utc) < end or not 1 <= (end - start).days <= 31:
        raise ValueError('A current, one-billing-month budget is required')
    expected = [
        {'Notification': {'NotificationType': kind, 'ComparisonOperator': 'GREATER_THAN',
                          'Threshold': limit, 'ThresholdType': 'PERCENTAGE'},
         'Subscribers': [{'SubscriptionType': 'EMAIL', 'Address': RECIPIENT}]}
        for kind, limit in [('ACTUAL', 50), ('ACTUAL', 80), ('ACTUAL', 100), ('FORECASTED', 100)]]
    if canonical(data['NotificationsWithSubscribers']) != canonical(expected):
        raise ValueError('Budget notification settings differ')
    return data


def verify_scps(scps):
    account = call('organizations', 'describe-account', '--account-id', ACCOUNT, '--query',
                   'Account.{id:Id,name:Name,state:State}')
    if account != {'id': ACCOUNT, 'name': 'dentomic-staging', 'state': 'ACTIVE'}:
        raise ValueError('Expected active dentomic-staging member')
    if len(set(scps)) != 2 or any(not re.fullmatch(r'p-[A-Za-z0-9]+', item) for item in scps):
        raise ValueError('Supply the two distinct approved SCP IDs')
    target = ACCOUNT
    found = {}
    while target:
        policies = call('organizations', 'list-policies-for-target', '--target-id', target, '--filter',
                        'SERVICE_CONTROL_POLICY', '--query', 'Policies[].{id:Id,name:Name}')
        for row in policies:
            if row['id'] in scps and row['id'] not in found:
                found[row['id']] = {'id': row['id'], 'attachment': 'direct' if target == ACCOUNT else 'inherited',
                                    'expected_staging_name': row['name'] == 'dentomic-staging-guardrails'}
        if target.startswith('r-'):
            break
        parents = call('organizations', 'list-parents', '--child-id', target, '--query', 'Parents[].Id')
        if len(parents) != 1:
            raise ValueError('Cannot verify the staging organisation ancestry')
        target = parents[0]
    if set(found) != set(scps) or not any(item['expected_staging_name'] for item in found.values()):
        raise ValueError('Both requested SCPs and the staging guardrails name must be verified')
    return list(found.values())


def identity_center(args):
    # IAM Identity Center may be hosted outside London; only this administration API uses that region.
    if not re.fullmatch(r'[a-z]{2}(?:-[a-z]+)+-[0-9]+', args.identity_center_region):
        raise ValueError('Invalid IAM Identity Center home region')

    def sso(operation, *extra, **options):
        return call('sso-admin', operation, *extra, region=args.identity_center_region, **options)

    instances = sso('list-instances', '--query', 'Instances[].{arn:InstanceArn,store:IdentityStoreId,owner:OwnerAccountId}')
    instance, = [row for row in instances if row['owner'] == MANAGEMENT]
    instance_args = ['--instance-arn', instance['arn']]
    user_id = args.user_id
    if args.reuse_dentomic_audit:
        alternate = {'UniqueAttribute': {'AttributePath': 'userName', 'AttributeValue': AUDIT_USER}}
        user_id = call('identitystore', 'get-user-id', '--identity-store-id', instance['store'],
                       '--alternate-identifier', json.dumps(alternate), '--query', 'UserId',
                       region=args.identity_center_region)
    if not re.fullmatch(r'(?:[a-f0-9]{10}-)?[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}', user_id or '', re.I):
        raise ValueError('Supply the immutable dedicated staging user ID')

    def user_groups():
        return call('identitystore', 'list-group-memberships-for-member',
                    '--identity-store-id', instance['store'], '--member-id', f'UserId={user_id}',
                    '--query', 'GroupMemberships[].GroupId', region=args.identity_center_region)

    def assignments(principal, kind):
        return sso('list-account-assignments-for-principal', *instance_args, '--principal-id', principal,
                   '--principal-type', kind, '--query', 'AccountAssignments[].{account:AccountId,set:PermissionSetArn}')

    groups = user_groups()
    if groups and not args.reuse_dentomic_audit:
        raise ValueError('Dedicated staging identity must have no inherited group assignments')
    previous = assignments(user_id, 'USER')
    for group in groups:
        previous.extend(assignments(group, 'GROUP'))
    if not args.reuse_dentomic_audit and any(entry['account'] != ACCOUNT for entry in previous):
        raise ValueError('Dedicated identity already has access to another account')
    matches = []
    audit_matches = []
    for arn in sso('list-permission-sets', *instance_args, '--query', 'PermissionSets'):
        item = sso('describe-permission-set', *instance_args, '--permission-set-arn', arn, '--query', 'PermissionSet')
        if item['Name'] == NAME:
            matches.append(item)
        elif item['Name'] == AUDIT_NAME and args.reuse_dentomic_audit:
            audit_matches.append(arn)
    if len(matches) > 1:
        raise ValueError('Staging permission-set name is ambiguous')
    if args.reuse_dentomic_audit:
        if len(audit_matches) != 1:
            raise ValueError('Expected exactly one existing DentomicComplianceAudit permission set')
        audit_arn = audit_matches[0]
        validate_shared_assignments(previous, audit_arn, matches[0]['PermissionSetArn'] if matches else None)
        original_digest = verify_audit(sso, instance_args, audit_arn)
        args.audit_exception_evidence = {
            'identity': AUDIT_USER, 'production_policy_sha256_before': original_digest,
            'direct_and_group_assignments_checked': True, 'production_policy_preserved': False,
        }
    elif previous and (not matches or any(entry['set'] != matches[0]['PermissionSetArn'] for entry in previous)):
        raise ValueError('Dedicated user has another staging permission set')
    if not matches and args.apply:
        item = sso('create-permission-set', *instance_args, '--name', NAME, '--session-duration', 'PT1H')
        matches.append(item['PermissionSet'])
    if not matches:
        return False
    item, = matches
    arn = item['PermissionSetArn']
    common = [*instance_args, '--permission-set-arn', arn]
    if (sso('list-managed-policies-in-permission-set', *common, '--query', 'AttachedManagedPolicies')
            or sso('list-customer-managed-policy-references-in-permission-set', *common,
                   '--query', 'CustomerManagedPolicyReferences')
            or item['SessionDuration'] != 'PT1H'):
        raise ValueError('Existing permission set has additional policies or the wrong duration')
    accounts = sso('list-accounts-for-provisioned-permission-set', *common, '--query', 'AccountIds')
    if any(target != ACCOUNT for target in accounts):
        raise ValueError('Permission set is provisioned outside staging')
    listing = ('list-account-assignments', *common, '--account-id', ACCOUNT, '--query',
               'AccountAssignments[].{id:PrincipalId,type:PrincipalType}')
    expected_assignment = {'id': user_id, 'type': 'USER'}
    entries = sso(*listing)
    if any(entry != expected_assignment for entry in entries):
        raise ValueError('Unexpected principal already assigned to the permission set')
    inline = sso('get-inline-policy-for-permission-set', *common, '--query', 'InlinePolicy')
    expected = operator_policy()
    if not inline and (entries or accounts):
        raise ValueError('Existing staging assignment lacks a verified inline policy')
    if not inline and args.apply:
        sso('put-inline-policy-to-permission-set', *common, '--inline-policy', json.dumps(expected))
        inline = sso('get-inline-policy-for-permission-set', *common, '--query', 'InlinePolicy')
    if not inline:
        return False
    if canonical(json.loads(inline)) != canonical(expected):
        raise ValueError('Existing inline policy differs; left unchanged')
    if not entries and args.apply:
        create = sso('create-account-assignment', *common, '--target-id', ACCOUNT, '--target-type', 'AWS_ACCOUNT',
                     '--principal-id', user_id, '--principal-type', 'USER')
        request = create['AccountAssignmentCreationStatus']['RequestId']
        for _ in range(30):
            state = sso('describe-account-assignment-creation-status', *instance_args,
                        '--account-assignment-creation-request-id', request,
                        '--query', 'AccountAssignmentCreationStatus.Status')
            if state == 'SUCCEEDED':
                break
            if state == 'FAILED':
                raise ValueError('Identity Center assignment failed')
            time.sleep(2)
        entries = sso(*listing)
    if entries:
        current = sso('list-accounts-for-provisioned-permission-set', *common, '--provisioning-status',
                      'LATEST_PERMISSION_SET_PROVISIONED', '--query', 'AccountIds')
        if set(current) != {ACCOUNT}:
            raise ValueError('Latest restricted staging policy has not been verified as provisioned')
    if args.reuse_dentomic_audit:
        final = assignments(user_id, 'USER')
        for group in user_groups():
            final.extend(assignments(group, 'GROUP'))
        validate_shared_assignments(final, audit_arn, arn)
        final_digest = verify_audit(sso, instance_args, audit_arn)
        if final_digest != original_digest:
            raise ValueError('Production audit policy changed during verification')
        args.audit_exception_evidence['production_policy_preserved'] = True
    return entries == [expected_assignment]


def configure_budget(data, apply):
    read = ('budgets', 'describe-budget', '--account-id', MANAGEMENT, '--budget-name', BUDGET, '--query', 'Budget')
    existing = call(*read, missing='NotFoundException')
    if existing is None and apply:
        call('budgets', 'create-budget', '--account-id', MANAGEMENT, '--cli-input-json', json.dumps(data))
        existing = call(*read)
    if existing is None:
        return False
    for key in ('BudgetName', 'BudgetType', 'TimeUnit', 'BudgetLimit', 'TimePeriod', 'CostFilters', 'CostTypes'):
        if key == 'BudgetLimit':
            equal = (Decimal(existing[key]['Amount']) == Decimal(data['Budget'][key]['Amount'])
                     and existing[key]['Unit'] == data['Budget'][key]['Unit'])
        elif key == 'TimePeriod':
            equal = all(datetime.fromisoformat(existing[key][k].replace('Z', '+00:00')) ==
                        datetime.fromisoformat(data['Budget'][key][k].replace('Z', '+00:00')) for k in ('Start', 'End'))
        elif key == 'CostTypes':
            equal = all(existing[key].get(k) == v for k, v in data['Budget'][key].items())
        else:
            equal = existing.get(key) == data['Budget'][key]
        if not equal:
            raise ValueError(f'Budget readback differs for {key}; left unchanged')
    notices = call('budgets', 'describe-notifications-for-budget', '--account-id', MANAGEMENT, '--budget-name', BUDGET,
                   '--query', 'Notifications[].{NotificationType:NotificationType,ComparisonOperator:ComparisonOperator,Threshold:Threshold,ThresholdType:ThresholdType}')
    expected = [item['Notification'] for item in data['NotificationsWithSubscribers']]
    def notice_key(item):
        return (item['NotificationType'], item['ComparisonOperator'], Decimal(str(item['Threshold'])), item['ThresholdType'])
    approved_subscribers = True
    for item in notices:
        lookup = {key: value for key, value in item.items() if value is not None}
        subscribers = call('budgets', 'describe-subscribers-for-notification', '--account-id', MANAGEMENT,
                           '--budget-name', BUDGET, '--notification', json.dumps(lookup),
                           '--query', f"Subscribers[].{{type:SubscriptionType,approved:Address=='{RECIPIENT}'}}")
        approved_subscribers &= subscribers == [{'type': 'EMAIL', 'approved': True}]
    if any(item.get('ThresholdType') is None for item in notices):
        raise ValueError('Budget notification threshold type absent from readback')
    if sorted(map(notice_key, notices)) != sorted(map(notice_key, expected)):
        raise ValueError('Budget notification readback differs')
    if not approved_subscribers:
        raise ValueError('Budget notification destination differs')
    return True


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--profile', help='Named local management SSO profile')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--identity-only', action='store_true', help='Verify SCPs and restricted identity without budget operations')
    mode.add_argument('--budget-only', action='store_true', help='Verify SCPs and budget without Identity Center operations')
    parser.add_argument('--scps', nargs=2, required=True)
    parser.add_argument('--identity-center-region')
    selector = parser.add_mutually_exclusive_group()
    selector.add_argument('--user-id')
    selector.add_argument('--reuse-dentomic-audit', action='store_true',
                          help='Explicitly enable the founder-approved audit identity exception')
    parser.add_argument('--budget-input', type=Path)
    parser.add_argument('--usd-per-gbp', type=decimal_arg)
    parser.add_argument('--vat', type=decimal_arg)
    parser.add_argument('--reconciled-evidence')
    parser.add_argument('--ledger', type=Path)
    parser.add_argument('--reservation-id')
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    if not args.budget_only and (not args.identity_center_region or not (args.user_id or args.reuse_dentomic_audit)):
        parser.error('Identity checks require the Identity Center region and one user selector')
    if args.reuse_dentomic_audit and not args.identity_only:
        parser.error('The audit identity exception must run in identity-only mode')
    if args.profile:
        configure_local(args.profile, MANAGEMENT)
        require_account(MANAGEMENT)
    elif call('sts', 'get-caller-identity', '--query', 'Account') != MANAGEMENT:
        raise ValueError('This script requires the Dentomic management account')
    if args.output.exists():
        raise ValueError('Use a new evidence filename')
    os.umask(0o077)
    evidence = {'utc': datetime.now(timezone.utc).isoformat(), 'target_account': ACCOUNT,
                'testing_ceiling_gross_gbp': 50, 'planned_gross_gbp': 35, 'contingency_gbp': 15,
                'paid_testing_enabled': False, 'budget_and_destinations_verified': False,
                'scps': verify_scps(args.scps)}
    checks = [] if args.budget_only else [('restricted_assignment_verified', lambda: identity_center(args))]
    if args.budget_only:
        evidence['restricted_assignment_verified_reason'] = 'Not rechecked in budget-only mode'
    if not args.identity_only:
        if any(v is None for v in (args.budget_input, args.usd_per_gbp, args.vat, args.reconciled_evidence,
                                    args.ledger, args.reservation_id)):
            parser.error('Budget mode needs the reconciled ledger, reservation, budget JSON, FX and VAT inputs')
        from testing_budget import exposure, LIMIT
        budget = budget_input(args.budget_input, args.usd_per_gbp, args.vat, args.reconciled_evidence)
        entries, total, incurred = exposure(args.ledger)
        reservation = entries.get(args.reservation_id)
        projected = Decimal(budget['Budget']['BudgetLimit']['Amount']) / args.usd_per_gbp * (1 + args.vat)
        if (not reservation or reservation[:3] != ('AWS', 'B02', 'committed')
                or projected > reservation[3] or total > LIMIT or incurred >= LIMIT):
            raise ValueError('Reconciled AWS/B02 reservation and programme allowance required')
        evidence['reserved_window_gross_gbp'] = float(reservation[3])
        checks.insert(0, ('budget_and_destinations_verified', lambda: configure_budget(budget, args.apply)))
    else:
        evidence['budget_and_destinations_verified_reason'] = 'Skipped in identity-only mode'
    failed = False
    for key, check in checks:
        try:
            evidence[key] = check()
            failed |= not evidence[key]
        except (ValueError, KeyError) as error:
            evidence[key] = False
            evidence[key + '_reason'] = str(error)
            failed = True
    if getattr(args, 'audit_exception_evidence', None):
        evidence['shared_identity_exception'] = args.audit_exception_evidence
    with args.output.open('x', encoding='utf-8') as handle:
        json.dump(evidence, handle, indent=2)
        handle.write('\n')
    return int(failed)


if __name__ == '__main__':
    try:
        raise SystemExit(main())
    except (ValueError, KeyError, OSError, ArithmeticError) as error:
        raise SystemExit(f'Bootstrap stopped: {error}') from None
