"""Founder-run local AWS operator. Explicit local SSO profiles, screened evidence."""
import argparse
import csv
from datetime import datetime, timezone
from decimal import Decimal
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import time

from bootstrap_dentomic_staging import ACCOUNT, REGION, call, configure_local, require_account
import bootstrap_dentomic_staging as staging
from bootstrap_dentomic_staging_management import MANAGEMENT, BUDGET, verify_scps, budget_input, configure_budget
from prepare_operational_change import ALARM_REF, RETENTION_REFS, TOPIC_REF, fingerprint
from testing_budget import allowance, exposure, reserve


ROOT = Path(__file__).resolve().parents[1]
EVIDENCE = ROOT / 'compliance/evidence'
LEDGER = ROOT / 'operations/working/testing-expenditure.csv'
REGISTER = ROOT / 'compliance/working/evidence-register.csv'
BUDGET_FILE = ROOT / 'operations/working/staging-fixture/staging-budget.json'
FINANCE_REF = 'FIN-STG-20261204-01'
RESERVATION = 'AWS-B02-initial-window'
PRODUCTION = '797205944334'
SCPS = ('p-uzgruov9', 'p-r7ohsvwn')
CODEX_WINDOWS_SID = 'S-1-5-21-1457256964-3864866578-2821063868-1001'
APPROVALS = {'budget': 'A2', 'production': 'A1', 'staging': 'A2'}


def isolated_operator():
    if sys.platform != 'win32':
        raise ValueError('Use the CloudShell fallback on non-Windows systems')
    identity = subprocess.run(['whoami.exe', '/user', '/fo', 'csv', '/nh'],
                              text=True, capture_output=True, check=True, timeout=10).stdout
    if CODEX_WINDOWS_SID in identity or not re.search(r'S-1-5-', identity):
        raise ValueError('Use a separate founder-controlled Windows sign-in; do not put privileged SSO caches in the Codex user profile')


def read_json(path):
    return json.loads(path.read_bytes())


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def write_evidence(mode, scope, payload):
    now = datetime.now(timezone.utc)
    path = EVIDENCE / f'aws-local-{scope}-{mode}-{now:%Y%m%dT%H%M%S%fZ}.json'
    with path.open('x', encoding='utf-8') as handle:
        json.dump({'schema': 'dentomic-local-aws-v1', 'utc': now.isoformat(),
                   'mode': mode, 'scope': scope, 'paid_testing_enabled': False, **payload}, handle, indent=2)
        handle.write('\n')
    if REGISTER.is_file():
        with REGISTER.open('a', encoding='utf-8', newline='') as handle:
            csv.writer(handle).writerow((f'AWS-LOCAL-{now:%Y%m%dT%H%M%S%fZ}', 'D04; D10; D28; D32',
                                         now.isoformat(), 'founder AWS SSO',
                                         str(payload.get('account', '')), 'operator v1', f'{scope} {mode}',
                                         'See screened report', 'Paid testing remains disabled',
                                         path.relative_to(ROOT).as_posix(), digest(path.read_bytes())))
    print(path)
    return path


def target_rows(manifest):
    alarm = manifest.get('purge_alarm')
    groups = manifest.get('log_groups', [])
    targets = {}
    if alarm:
        if fingerprint(alarm['name']) != ALARM_REF:
            raise ValueError('Alarm falls outside A1')
        targets[ALARM_REF] = ('alarm', alarm)
    for group in groups:
        key = fingerprint(group['name'])
        if (key not in RETENTION_REFS or key in targets or group.get('owner_class_confirmed') is not True
                or group.get('hold_reviewed') is not True or group.get('proposed_days') != 30):
            raise ValueError('Log group is outside the approved scope or has an unresolved hold')
        targets[key] = ('log', group)
    if not targets:
        raise ValueError('No approved A1 targets supplied')
    return targets


def observe(kind, data):
    name = data['name']
    if kind == 'alarm':
        if not re.fullmatch(r'[A-Za-z0-9_./:#-]{1,128}', name):
            raise ValueError('Invalid alarm name')
        rows = call('cloudwatch', 'describe-alarms', '--alarm-names=' + name, '--query',
                    'MetricAlarms[].{enabled:ActionsEnabled,actions:AlarmActions}')
        row, = rows
        topic, = row['actions']
        if fingerprint(topic) != TOPIC_REF or not topic.startswith(f'arn:aws:sns:{REGION}:{PRODUCTION}:'):
            raise ValueError('Alarm topic differs from A1 evidence')
        count = call('sns', 'list-subscriptions-by-topic', '--topic-arn', topic, '--query',
                     "{total:length(Subscriptions),operational:length(Subscriptions[?Protocol=='email' && Endpoint=='hello@dentomic.co.uk' && starts_with(SubscriptionArn || '', 'arn:')]),privacy:length(Subscriptions[?Protocol=='email' && Endpoint=='dpo@dentomic.co.uk' && starts_with(SubscriptionArn || '', 'arn:')])}")
        if count != {'total': 2, 'operational': 1, 'privacy': 1}:
            raise ValueError('Expected the two founder-confirmed operational topic subscriptions')
        return row['enabled']
    rows = call('logs', 'describe-log-groups', '--log-group-name-prefix=' + name, '--query',
                'logGroups[].{name:logGroupName,retention:retentionInDays}')
    row, = [item for item in rows if item['name'] == name]
    return row['retention']


def production(args):
    raw = args.manifest.read_bytes()
    targets = target_rows(json.loads(raw))
    baseline = {}
    if args.mode in {'apply', 'rollback'}:
        previous = read_json(args.evidence)
        expected_mode = 'review' if args.mode == 'apply' else 'apply'
        if (previous.get('scope') != 'production' or previous.get('mode') != expected_mode
                or previous.get('account') != PRODUCTION or previous.get('manifest_sha256') != digest(raw)):
            raise ValueError('Exact matching review/apply artifact required')
        if args.mode == 'apply' and datetime.fromisoformat(previous['utc']).date() != datetime.now(timezone.utc).date():
            raise ValueError('Fresh same-day production evidence required')
        baseline = previous['targets']
    results = {}
    for key, (kind, data) in targets.items():
        expected = True if kind == 'alarm' else 30
        starting = False if kind == 'alarm' else None
        try:
            current = observe(kind, data)
            row = {'before': current, 'expected': expected, 'state': 'observed'}
            if args.mode == 'apply':
                reviewed = baseline.get(key, {})
                if current == expected:
                    row['state'] = 'already configured'
                elif reviewed.get('state') == 'observed' and reviewed['before'] == current == starting:
                    if kind == 'alarm':
                        call('cloudwatch', 'enable-alarm-actions', '--alarm-names=' + data['name'])
                    else:
                        call('logs', 'put-retention-policy', '--log-group-name=' + data['name'], '--retention-in-days', '30')
                    row['state'] = 'changed'
                else:
                    row['state'] = 'held: baseline differs'
            elif args.mode == 'rollback' and baseline.get(key, {}).get('state') == 'changed':
                if current == expected:
                    if kind == 'alarm':
                        call('cloudwatch', 'disable-alarm-actions', '--alarm-names=' + data['name'])
                    else:
                        call('logs', 'delete-retention-policy', '--log-group-name=' + data['name'])
                    row['state'] = 'rolled back'
                elif current == starting:
                    row['state'] = 'already rolled back'
                else:
                    row['state'] = 'held: live settings differ'
            results[key] = row
            if row['state'] in {'changed', 'rolled back'}:
                row['after'] = observe(kind, data)
                row['verified'] = row['after'] == (expected if row['state'] == 'changed' else starting)
        except (ValueError, KeyError, TypeError, OSError):
            # If the write succeeded, preserve the journal state for rollback.
            prior = results.get(key, {})
            results[key] = {**prior, 'state': prior.get('state', 'inaccessible or unsafe'), 'verified': False}
    return {'manifest_sha256': digest(raw), 'targets': results, 'retention_restore_is_configuration_only': True}


def payer(args):
    scps = verify_scps(SCPS)
    result = {'scps': scps, 'existing_budget_visible': False}
    existing = call('budgets', 'describe-budget', '--account-id', MANAGEMENT, '--budget-name', BUDGET,
                    '--query', 'Budget.{name:BudgetName,scope:CostFilters.LinkedAccount}', missing='NotFoundException')
    result['existing_budget_visible'] = existing is not None
    if args.mode in {'preflight', 'review'}:
        result['ledger_exposure_gross_gbp'] = str(exposure(LEDGER)[1])
        result['pending_spend_and_topups_verified'] = False
        if args.cost_snapshot:
            result['cost_explorer'] = cost_snapshot()
        if args.commitments:
            result['commitments'] = commitment_snapshot()
        return result
    if args.mode == 'rollback':
        previous = read_json(args.evidence)
        if (previous.get('scope') != 'budget' or previous.get('account') != MANAGEMENT
                or previous.get('mode') != 'apply' or previous.get('created_this_run') is not True
                or previous.get('budget_sha256') != digest(BUDGET_FILE.read_bytes()) or existing is None):
            raise ValueError('Rollback requires matching evidence of a budget created by this run')
        budget = budget_input(BUDGET_FILE, Decimal('1.25'), Decimal('.20'), FINANCE_REF)
        if not configure_budget(budget, False):
            raise ValueError('Exact budget read-back required before deletion')
        call('budgets', 'delete-budget', '--account-id', MANAGEMENT, '--budget-name', BUDGET)
        result['deleted_budget'] = True
        result['removed_after_readback'] = call('budgets', 'describe-budget', '--account-id', MANAGEMENT,
            '--budget-name', BUDGET, '--query', 'Budget.BudgetName', missing='NotFoundException') is None
        return result
    budget = budget_input(BUDGET_FILE, Decimal('1.25'), Decimal('.20'), FINANCE_REF)
    result['budget_sha256'] = digest(BUDGET_FILE.read_bytes())
    if args.mode == 'apply':
        previous = read_json(args.evidence)
        confirmation = read_json(Path(args.supplier_confirmation)) if args.supplier_confirmation else {}
        checks = ('aws_pending_costs_reconciled', 'supplier_commitments_checked',
                  'speechmatics_pending_and_topups_checked', 'known_exposure_recorded')
        confirmed = (
            confirmation.get('reference') == FINANCE_REF
            and confirmation.get('date') == datetime.now(timezone.utc).date().isoformat()
            and confirmation.get('ledger_sha256') == digest(LEDGER.read_bytes())
            and all(confirmation.get(item) is True for item in checks)
        )
        if (previous.get('scope') != 'budget' or previous.get('account') != MANAGEMENT
                or previous.get('mode') != 'review'
                or datetime.fromisoformat(previous['utc']).date() != datetime.now(timezone.utc).date()
                or previous.get('budget_sha256') != result['budget_sha256']
                or previous.get('ledger_sha256') != digest(LEDGER.read_bytes())
                or not confirmed):
            raise ValueError('Same-day review of this budget/ledger and the dated supplier confirmation are required')
        result['supplier_confirmation_sha256'] = digest(Path(args.supplier_confirmation).read_bytes())
        entries, total, incurred = exposure(LEDGER)
        if total > Decimal(35) or incurred >= Decimal(35):
            raise ValueError('Testing spend limit reached')
        if RESERVATION not in entries:
            reserve(LEDGER, RESERVATION, 'AWS', 'B02', Decimal('1.92'), FINANCE_REF)
        elif entries[RESERVATION] != ('AWS', 'B02', 'committed', Decimal('1.92')):
            raise ValueError('Reservation differs')
    result['budget_and_destinations_verified'] = configure_budget(budget, args.mode == 'apply')
    result['created_this_run'] = args.mode == 'apply' and existing is None and result['budget_and_destinations_verified']
    return result


def cost_snapshot():
    """One page, one attempt. Missing accounts, pages and unbilled costs remain unknown."""
    today = datetime.now(timezone.utc).date()
    first = today.replace(day=1)
    if today == first:
        raise ValueError('This month has no complete UTC day to request')
    charge_id = f'AWS-CE-{today.isoformat()}'
    reserve(LEDGER, charge_id, 'AWS', 'B01', Decimal('.01'), FINANCE_REF)
    with LEDGER.open('a', encoding='utf-8', newline='') as handle:
        csv.writer(handle).writerow((charge_id, 'AWS', 'B01', 'pending', '0.01', FINANCE_REF))
    target_accounts = [MANAGEMENT, PRODUCTION, ACCOUNT]
    scope = {'Dimensions': {'Key': 'LINKED_ACCOUNT', 'Values': target_accounts}}
    data = call('ce', 'get-cost-and-usage', '--time-period', f'Start={first},End={today}',
                '--granularity', 'MONTHLY', '--metrics', 'UnblendedCost', '--filter', json.dumps(scope),
                '--group-by', 'Type=DIMENSION,Key=LINKED_ACCOUNT', '--no-paginate', '--query',
                '{periods:ResultsByTime[].{estimated:Estimated,groups:Groups[].{account:Keys[0],cost:Metrics.UnblendedCost}},more:NextPageToken!=`null`}',
                region='us-east-1')
    periods = data.get('periods') or []
    account_state = dict.fromkeys(target_accounts)
    for row in periods:
        for group in row['groups']:
            cost = group['cost']
            value = Decimal(cost['Amount'])
            if group['account'] in account_state and cost['Unit'] == 'USD' and value.is_finite():
                account_state[group['account']] = str(value)
    return {'start': first.isoformat(), 'end_exclusive': today.isoformat(), 'usd': account_state,
            'estimated': any(row['estimated'] for row in periods), 'more_pages_not_fetched': data['more'],
            'pending_charges_verified': False, 'api_charge_planning_gbp': '0.01'}


def commitment_snapshot():
    result = {'scope': 'caller account, Savings Plans and London EC2 reservations only',
              'other_commitments_and_linked_account_purchases_verified': False}
    commands = {
        'savings_plans': ('savingsplans', 'describe-savings-plans', '--states', 'active', 'queued',
                          '--query', 'length(savingsPlans || `[]`)'),
        'london_reserved_instances': ('ec2', 'describe-reserved-instances', '--filters',
                                     'Name=state,Values=active,payment-pending', '--query',
                                     'length(ReservedInstances || `[]`)'),
    }
    for name, command in commands.items():
        try:
            result[name] = {'status': 'observed', 'count': call(*command)}
        except (ValueError, OSError):
            result[name] = {'status': 'unavailable', 'count': None}
    return result


def restricted_sso(profile, account, role, private_browser=False):
    configure_local(profile, account)
    if staging.LOCAL_ROLE != role:
        raise ValueError('Profile permission set is outside restricted diagnostics scope')
    try:
        require_account(account)
    except ValueError as error:
        if not isinstance(error, staging.SSOAuthenticationRequired) and str(error) != 'sts get-caller-identity: ForbiddenException':
            raise
        binary = shutil.which('aws') or r'C:\Program Files\Amazon\AWSCLIV2\aws.exe'
        defaults = {k: v for k, v in os.environ.items() if not k.upper().startswith('AWS_')}
        defaults.update(AWS_CONFIG_FILE=staging.LOCAL_CONFIG, AWS_EC2_METADATA_DISABLED='true',
                        AWS_IGNORE_CONFIGURED_ENDPOINT_URLS='true')
        if private_browser:
            edge = Path(os.environ.get('ProgramFiles(x86)', r'C:\Program Files (x86)')) / 'Microsoft/Edge/Application/msedge.exe'
            if not edge.is_file():
                raise ValueError('Edge is required for an isolated browser SSO sign-in')
            # Python's browser launcher expands %s locally. Never print the PKCE URL.
            defaults['BROWSER'] = f'"{edge.as_posix()}" --inprivate %s'
        print(f'Complete AWS SSO authentication in the browser for {profile}; diagnostics will resume.', flush=True)
        result = subprocess.run([binary, 'sso', 'login', '--profile', profile, '--region', REGION,
                                 '--no-cli-pager', '--no-cli-auto-prompt'], env=defaults,
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=180)
        if result.returncode:
            raise ValueError('Browser authentication did not complete')
        require_account(account)


def staging_diagnostics(stack, capacity=False):
    if not re.fullmatch(rf'arn:aws:cloudformation:{REGION}:{ACCOUNT}:stack/DentomicStaging/[0-9a-f-]+', stack or ''):
        raise ValueError('Exact DentomicStaging stack ARN required')
    fn = f'arn:aws:lambda:{REGION}:{ACCOUNT}:function:DentomicStagingFixture'
    commands = {
        'cloudformation:DescribeStackEvents': ('cloudformation', 'describe-stack-events', '--stack-name', stack,
            '--query', 'StackEvents[?ResourceStatus==`CREATE_FAILED`].{time:Timestamp,resource:LogicalResourceId,type:ResourceType,reason:ResourceStatusReason}'),
        'cloudformation:DescribeStacks': ('cloudformation', 'describe-stacks', '--stack-name', stack,
            '--query', 'Stacks[].{status:StackStatus,role:RoleARN}'),
        'cloudformation:ListStackResources': ('cloudformation', 'list-stack-resources', '--stack-name', stack,
            '--query', 'StackResourceSummaries[].{resource:LogicalResourceId,type:ResourceType,status:ResourceStatus}'),
        'lambda:GetFunctionConfiguration': ('lambda', 'get-function-configuration', '--function-name', fn,
            '--query', '{state:State,runtime:Runtime,timeout:Timeout,memory:MemorySize,role:Role,vpc:VpcConfig.VpcId}'),
        'lambda:GetFunctionConcurrency': ('lambda', 'get-function-concurrency', '--function-name', fn,
            '--query', '{reserved:ReservedConcurrentExecutions}'),
        'scheduler:GetSchedule': ('scheduler', 'get-schedule', '--group-name', 'DentomicStagingExpiry',
            '--name', 'DeleteApprovedStack', '--query',
            '{state:State,expression:ScheduleExpression,timezone:ScheduleExpressionTimezone,target:Target.Arn,role:Target.RoleArn}'),
    }
    if capacity:
        commands.update({
            'lambda:GetAccountSettings': ('lambda', 'get-account-settings', '--query',
                '{limits:AccountLimit.{concurrency:ConcurrentExecutions,unreserved:UnreservedConcurrentExecutions,codeBytes:TotalCodeSize},usage:AccountUsage.{functions:FunctionCount,codeBytes:TotalCodeSize}}'),
            'servicequotas:GetServiceQuota': ('service-quotas', 'get-service-quota', '--service-code', 'lambda',
                '--quota-code', 'L-B99A9384', '--query', 'Quota.{name:QuotaName,value:Value,adjustable:Adjustable}'),
            'ec2:DescribeVpcs': ('ec2', 'describe-vpcs', '--query', 'length(Vpcs)'),
            'ec2:DescribeSecurityGroups': ('ec2', 'describe-security-groups', '--query', 'length(SecurityGroups)'),
            'ec2:DescribeNetworkInterfaces': ('ec2', 'describe-network-interfaces',
                '--filters', 'Name=interface-type,Values=lambda', '--query', 'length(NetworkInterfaces)'),
            'logs:DescribeLogGroups': ('logs', 'describe-log-groups', '--log-group-name-prefix',
                '/aws/lambda/DentomicStagingFixture',
                '--query', "length(logGroups[?logGroupName=='/aws/lambda/DentomicStagingFixture'])"),
            'dynamodb:DescribeLimits': ('dynamodb', 'describe-limits', '--query',
                '{accountRead:AccountMaxReadCapacityUnits,accountWrite:AccountMaxWriteCapacityUnits,tableRead:TableMaxReadCapacityUnits,tableWrite:TableMaxWriteCapacityUnits}'),
            'dynamodb:ListTables': ('dynamodb', 'list-tables', '--query', 'length(TableNames)'),
            's3:ListAllMyBuckets': ('s3api', 'list-buckets', '--query', "length(Buckets)"),
            'scheduler:GetSchedule/smoke': ('scheduler', 'get-schedule', '--group-name', 'DentomicStagingExpiry',
                '--name', 'InvokeApprovedSmokeOnce', '--query', '{state:State,expression:ScheduleExpression}'),
        })
        for service, terms in {
            'vpc': ('VPCs per Region', 'Subnets per VPC', 'VPC security groups per Region',
                    'Inbound or outbound rules per security group', 'Network interfaces per Region'),
            's3': ('General purpose buckets',),
            'dynamodb': ('Maximum number of tables', 'Table-level read throughput', 'Table-level write throughput'),
            'scheduler': ('Number of schedules', 'Invocation throttle limit'),
        }.items():
            filters = ' || '.join(f"contains(QuotaName, '{term}')" for term in terms)
            commands[f'servicequotas:ListServiceQuotas/{service}'] = (
                'service-quotas', 'list-service-quotas', '--service-code', service, '--query',
                f'Quotas[?{filters}].{{name:QuotaName,value:Value,adjustable:Adjustable}}')
    results, denied = {}, []
    for permission, command in commands.items():
        try:
            data = call(*command, missing='StackAbsent' if command[0] == 'cloudformation' else 'ResourceNotFoundException')
            if permission == 'cloudformation:DescribeStackEvents':
                for row in data or []:
                    reason = re.sub(r'https?://[^\s")]+', '[URL omitted]', row.get('reason') or '')
                    reason = re.sub(r'Encoded authorization failure message:\s*[^\s"\\]+',
                                    '[encoded authorisation detail omitted]', reason, flags=re.IGNORECASE)
                    row['reason'] = re.sub(r'(?i)[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}', '[address omitted]', reason)[:1600]
            results[permission] = {'state': 'absent' if data is None else 'observed', 'data': data}
        except staging.SSOAuthenticationRequired:
            raise
        except (ValueError, OSError) as error:
            code = re.search(r': ([A-Za-z]+)$', str(error))
            code = code[1] if code else type(error).__name__
            state = 'denied' if code.startswith(('AccessDenied', 'UnauthorizedOperation')) else 'unavailable'
            results[permission] = {'state': state, 'error_category': code}
            if state == 'denied':
                denied.append(permission)
    return {'account': ACCOUNT, 'region': REGION, 'stack_id': stack, 'checks': results,
            'missing_read_permissions': denied}


def staging_quota_status():
    quota = ('--service-code', 'lambda', '--quota-code', 'L-B99A9384')
    reads = {
        'lambda:GetAccountSettings': ('lambda', 'get-account-settings', '--query',
            '{total:AccountLimit.ConcurrentExecutions,unreserved:AccountLimit.UnreservedConcurrentExecutions,functions:AccountUsage.FunctionCount}'),
        'servicequotas:GetServiceQuota': ('service-quotas', 'get-service-quota', *quota,
            '--query', 'Quota.{value:Value,adjustable:Adjustable}'),
        'servicequotas:GetAWSDefaultServiceQuota': ('service-quotas', 'get-aws-default-service-quota', *quota,
            '--query', 'Quota.Value'),
        'servicequotas:ListRequestedServiceQuotaChangeHistoryByQuota': (
            'service-quotas', 'list-requested-service-quota-change-history-by-quota', *quota,
            '--query', 'RequestedQuotas[].{id:Id,status:Status,desired:DesiredValue,created:Created}'),
    }
    result = {}
    for permission, command in reads.items():
        try:
            result[permission] = {'state': 'observed', 'data': call(*command)}
        except staging.SSOAuthenticationRequired:
            raise
        except ValueError as error:
            result[permission] = {'state': 'denied' if 'AccessDenied' in str(error) else 'unavailable'}
    account = result['lambda:GetAccountSettings'].get('data') or {}
    applied = result['servicequotas:GetServiceQuota'].get('data') or {}
    total, unreserved = account.get('total'), account.get('unreserved')
    capacity = (type(total) is int and type(unreserved) is int and 101 <= unreserved <= total
                and applied.get('value') == total)
    return {'account': ACCOUNT, 'region': REGION, 'checks': result, 'fixture_capacity_verified': capacity,
            'deployment_authorised': False}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    transport = parser.add_mutually_exclusive_group(required=True)
    transport.add_argument('--profile')
    transport.add_argument('--production-cloudshell', action='store_true')
    parser.add_argument('--scope', choices=('budget', 'production', 'staging'), required=True)
    parser.add_argument('--mode', choices=('preflight', 'review', 'apply', 'verify', 'rollback', 'diagnose', 'quota'), required=True)
    parser.add_argument('--wait-seconds', type=int, default=0, help='Poll staging quota read-back for up to 600 seconds')
    parser.add_argument('--stack-id')
    parser.add_argument('--capacity', action='store_true', help='Include staging fixture capacity metadata')
    parser.add_argument('--private-sso', action='store_true', help='Retry a denied restricted session in a private browser')
    parser.add_argument('--approval')
    parser.add_argument('--manifest', type=Path)
    parser.add_argument('--evidence', type=Path)
    parser.add_argument('--supplier-confirmation')
    parser.add_argument('--cost-snapshot', action='store_true', help='Explicitly authorise one billable Cost Explorer request')
    parser.add_argument('--commitments', action='store_true', help='Read supported commitment counts')
    args = parser.parse_args()
    if not 0 <= args.wait_seconds <= 600 or (args.wait_seconds and args.mode != 'quota'):
        parser.error('--wait-seconds is only available for quota monitoring, up to 600 seconds')
    if args.mode in {'diagnose', 'quota'}:
        if args.scope != 'staging' or args.profile != 'dentomic-staging':
            raise ValueError('Diagnostic mode requires the restricted dentomic-staging profile')
        collect = (staging_quota_status if args.mode == 'quota'
                   else lambda: staging_diagnostics(args.stack_id, args.capacity))
        try:
            restricted_sso(args.profile, ACCOUNT, 'DentomicStagingExecution', args.private_sso)
            deadline = time.monotonic() + args.wait_seconds
            while True:
                try:
                    result = collect()
                except staging.SSOAuthenticationRequired:
                    restricted_sso(args.profile, ACCOUNT, 'DentomicStagingExecution', args.private_sso)
                    result = collect()
                remaining = deadline - time.monotonic()
                if remaining <= 0 or result.get('fixture_capacity_verified'):
                    break
                time.sleep(min(30, remaining))
        except (ValueError, OSError, subprocess.SubprocessError) as error:
            write_evidence(args.mode, 'staging', {'account': ACCOUNT, 'region': REGION,
                           'failed': str(error) if isinstance(error, ValueError) else type(error).__name__})
            return 2
        write_evidence(args.mode, 'staging', result)
        return 0
    if (args.cost_snapshot or args.commitments) and (args.scope != 'budget' or args.mode not in {'preflight', 'review'}):
        raise ValueError('Billing snapshots are limited to payer preflight/review')
    account = {'budget': MANAGEMENT, 'production': PRODUCTION, 'staging': ACCOUNT}[args.scope]
    if args.mode in {'apply', 'rollback'} and (args.approval != APPROVALS[args.scope] or not args.evidence):
        raise ValueError('Exact founder approval and reviewed evidence path required')
    if args.production_cloudshell:
        import os
        regions = {os.environ[k] for k in ('AWS_REGION', 'AWS_DEFAULT_REGION') if os.environ.get(k)}
        if sys.platform == 'win32' or args.scope != 'production' or regions != {REGION}:
            raise ValueError('Open London production CloudShell for the A1 fallback')
        identity = call('sts', 'get-caller-identity', '--query', '{account:Account,arn:Arn}')
        if (identity['account'] != PRODUCTION or not re.fullmatch(
                rf'arn:aws:sts::{PRODUCTION}:assumed-role/AWSReservedSSO_AdministratorAccess_[A-Fa-f0-9]{{16}}/[^/]+',
                identity['arn'])):
            raise ValueError('Expected authorised founder production AdministratorAccess session')
    else:
        isolated_operator()
        configure_local(args.profile, account)
        require_account(account)
    try:
        if args.scope == 'budget':
            result = payer(args)
            if args.mode == 'review':
                result.update(budget_sha256=digest(BUDGET_FILE.read_bytes()), ledger_sha256=digest(LEDGER.read_bytes()))
        elif args.scope == 'production':
            if not args.manifest:
                raise ValueError('Private approved A1 target manifest required')
            result = production(args)
        else:
            if args.mode in {'apply', 'rollback'}:
                raise ValueError('Workload execution and teardown are held pending staging gates')
            stack = call('cloudformation', 'describe-stacks', '--stack-name', 'DentomicStaging',
                         '--query', 'Stacks[].StackStatus', missing='StackAbsent')
            result = {'stack_status': stack, 'usage_and_expiry_verified': False}
    except (ValueError, KeyError, ArithmeticError, OSError) as error:
        write_evidence(args.mode, args.scope, {'account': account, 'failed': str(error)})
        return 2
    write_evidence(args.mode, args.scope, {'account': account, **result})
    if args.scope == 'production':
        return int(any(row.get('verified') is False or row['state'].startswith(('held', 'inaccessible'))
                       for row in result['targets'].values()))
    if args.scope == 'budget' and args.mode in {'apply', 'verify'}:
        return int(not result['budget_and_destinations_verified'])
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except (ValueError, OSError, subprocess.SubprocessError) as error:
        sys.exit(f'Operator stopped: {error}')
