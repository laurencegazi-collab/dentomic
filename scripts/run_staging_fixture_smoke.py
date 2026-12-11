"""Run and clean up the exact reviewed provider-free fixture, from staging CloudShell."""
import argparse
from datetime import datetime, timedelta, timezone
from decimal import Decimal
import hashlib
import json
import os
from pathlib import Path
import re
import time

import bootstrap_dentomic_staging as aws
import build_staging_fixture as fixture
from prepare_staging_fixture_live import configure_execution_role, inspect_change
from staging_smoke_controls import ROLE, controls
from testing_budget import allowance, exposure


HERE = Path(__file__).resolve().parent
CHANGE = ('arn:aws:cloudformation:eu-west-2:718376253441:changeSet/'
          'DentomicStaging-Fixture-20261204T192214Z/9fa73319-cb01-4aef-afa9-c898339e85e3')
STACK = ('arn:aws:cloudformation:eu-west-2:718376253441:stack/'
         'DentomicStaging/03788f30-f018-11f1-8fc6-021120e74c97')
EXPIRY_EPOCH = 1796498534
PREVIOUS_STACK = ('arn:aws:cloudformation:eu-west-2:718376253441:stack/'
                  'DentomicStaging/bf95ea90-f0eb-11f1-8794-0affd096786d')


def now():
    return datetime.now(timezone.utc)


def financial_and_policy_preflight(receipt_file):
    budget = json.loads((HERE / 'AWS-STG-BUDGET-03.json').read_bytes())
    ledger = HERE / 'testing-expenditure.csv'
    entries, total, _ = exposure(ledger)
    if (budget['target_account'] != aws.ACCOUNT or budget['budget_and_destinations_verified'] is not True
            or allowance(ledger, Decimal(0))[0] != 'WITHIN_LIMIT'
            or entries.get('AWS-B02-initial-window') != ('AWS', 'B02', 'committed', Decimal('1.92'))
            or entries.get('AWS-B02-scheduler-retry') != ('AWS', 'B02', 'committed', Decimal('0.33'))):
        raise ValueError('Existing GBP 1.92 reservation and separately approved GBP 0.33 retry commitment required')
    approval = json.loads((HERE / 'AWS-STG-SCHEDULER-RETRY-APPROVAL.json').read_bytes())
    payer = HERE / 'PAYER-STAGING-20261205T201605Z.json'
    if (approval['account'] != aws.ACCOUNT or approval['region'] != aws.REGION
            or approval['approved_attempts'] != 1 or approval['reservation_gbp'] != '2.25'
            or hashlib.sha256(payer.read_bytes()).hexdigest() != approval['payer_receipt_sha256']):
        raise ValueError('Exact retry approval and accepted payer receipt required')
    receipt = json.loads(receipt_file.read_bytes())
    statement = json.loads((HERE / 'fixture-invocation-scp-statement.json').read_bytes())
    digest = hashlib.sha256(json.dumps(statement, sort_keys=True).encode()).hexdigest()
    if (receipt.get('management_account') != '110106167909' or receipt.get('staging_account') != aws.ACCOUNT
            or receipt.get('policy_id') != 'p-r7ohsvwn' or receipt.get('exclusive_staging_target') is not True
            or receipt.get('statement_sha256') != digest
            or not timedelta(0) <= now() - datetime.fromisoformat(receipt['utc']) <= timedelta(hours=24)):
        raise ValueError('Current management SCP receipt for this fixture required')
    return str(total)


def stack_status(stack=None):
    return aws.call('cloudformation', 'describe-stacks', '--stack-name', stack or STACK,
                    '--query', 'Stacks[0].StackStatus', missing='StackAbsent')


def verify_concurrency_capacity():
    available = aws.call('lambda', 'get-account-settings', '--query',
                         'AccountLimit.UnreservedConcurrentExecutions')
    # AWS documents a 100-slot unreserved floor. Check capacity before executing
    # an entire stack, even if the account previously returned a lower floor.
    if type(available) is not int or available < 101:
        raise ValueError('London Lambda requires at least 101 unreserved slots before reserving one fixture slot')
    return available


def failed_resource_events():
    events = aws.call('cloudformation', 'describe-stack-events', '--stack-name', STACK, '--query',
                      'StackEvents[?ResourceStatus==`CREATE_FAILED`].'
                      '{utc:Timestamp,logical:LogicalResourceId,type:ResourceType,reason:ResourceStatusReason}')
    for event in events:
        reason = event.get('reason') or ''
        reason = re.sub(r'https?://[^\s")]+', '[URL omitted]', reason)
        reason = re.sub(r'Encoded authorization failure message:\s*[^\s"\\]+',
                        '[encoded authorisation detail omitted]', reason, flags=re.IGNORECASE)
        reason = re.sub(r'(?i)[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}', '[address omitted]', reason)
        event['reason'] = reason[:1600]
    return events


def wait_for_stack(expected, deadline):
    while now() < deadline:
        status = stack_status()
        if status in expected:
            return status
        if status is None or not status.endswith('_IN_PROGRESS') or status.endswith('FAILED'):
            raise ValueError(f'Unexpected stack state: {status}')
        time.sleep(10)
    raise ValueError('Timed out waiting for exact fixture stack')


def inspect_workload():
    resources = aws.call('cloudformation', 'list-stack-resources', '--stack-name', STACK, '--query',
                         'StackResourceSummaries[].{logical:LogicalResourceId,physical:PhysicalResourceId}')
    ids = {item['logical']: item['physical'] for item in resources}
    if set(ids) != set(fixture.template()['Resources']):
        raise ValueError('Provisioned resources differ from the reviewed fixture')
    fn = fixture.FUNCTION_ARN
    config = aws.call('lambda', 'get-function-configuration', '--function-name', fn, '--query',
                      '{memory:MemorySize,timeout:Timeout,role:Role,subnets:VpcConfig.SubnetIds,sg:VpcConfig.SecurityGroupIds}')
    expected = {'memory': 512, 'timeout': 5, 'role': fixture.RUNTIME,
                'subnets': [ids['FixtureSubnet']], 'sg': [ids['FixtureSecurityGroup']]}
    if config != expected or aws.call('lambda', 'get-function-concurrency', '--function-name', fn) != {
            'ReservedConcurrentExecutions': 1}:
        raise ValueError('Live function limits or network attachment differ')
    if any(aws.check_network().values()):
        raise ValueError('Potential staging network connectivity detected')
    routes = aws.call('ec2', 'describe-route-tables', '--filters', f"Name=vpc-id,Values={ids['FixtureVpc']}",
                     '--query', 'RouteTables[].Routes[].{v4:DestinationCidrBlock,via:GatewayId}')
    if routes != [{'v4': '10.193.0.0/24', 'via': 'local'}]:
        raise ValueError('Expected only the local VPC route')
    for operation in ('get-policy', 'get-function-url-config'):
        if aws.call('lambda', operation, '--function-name', fn, '--query', '`true`',
                    missing='ResourceNotFoundException') is not None:
            raise ValueError(f'Unexpected fixture Lambda exposure: {operation}')
    try:
        # DryRun validates permission without running the function.
        aws.call('lambda', 'invoke', '--function-name', fn, '--invocation-type', 'DryRun', '/dev/null')
    except ValueError as error:
        if 'AccessDenied' not in str(error):
            raise
    else:
        raise ValueError('Direct staging operator invocation was not denied')
    return ids


def verify_removed():
    absent = (
        aws.call('lambda', 'get-function-configuration', '--function-name', fixture.FUNCTION_ARN,
                 '--query', '`true`', missing='ResourceNotFoundException'),
        aws.call('dynamodb', 'describe-table', '--table-name', fixture.TABLE, '--query', '`true`',
                 missing='ResourceNotFoundException'),
        aws.call('s3api', 'list-buckets', '--query', f"length(Buckets[?Name=='{fixture.BUCKET}'])"),
        aws.call('ec2', 'describe-vpcs', '--filters', 'Name=tag:DentomicScope,Values=DentomicStaging',
                 '--query', 'length(Vpcs)'),
    )
    if absent != (None, None, 0, 0):
        raise ValueError('Fixture resources remain after CloudFormation teardown')


def collect_metrics(at, deadline):
    def count(metric):
        values = aws.call('cloudwatch', 'get-metric-statistics', '--namespace', 'AWS/Lambda',
                          '--metric-name', metric, '--dimensions', f'Name=FunctionName,Value={fixture.FUNCTION}',
                          '--start-time', at.replace(second=0, microsecond=0).isoformat(),
                          '--end-time', now().isoformat(), '--period', '60', '--statistics', 'Sum',
                          '--query', 'Datapoints[].Sum')
        return sum(values)
    while now() < deadline:
        if now() >= at + timedelta(minutes=4):
            invocations, errors, throttles = (count(metric) for metric in ('Invocations', 'Errors', 'Throttles'))
            if invocations or errors or throttles:
                return {'invocations': invocations, 'errors': errors, 'throttles': throttles}
        time.sleep(15)
    raise ValueError('No aggregate smoke metrics available before cleanup deadline')


def create_disabled_smoke_schedule(schedule):
    request = {**schedule, 'State': 'DISABLED'}
    # Stable across ambiguous responses to the same create request.
    token = hashlib.sha256(json.dumps(request, sort_keys=True).encode()).hexdigest()
    request['ClientToken'] = token
    read = ('scheduler', 'get-schedule', '--group-name', aws.GROUP, '--name', request['Name'])
    for delay in (0, 10, 20, 30):
        if delay:
            time.sleep(delay)
        try:
            aws.call('scheduler', 'create-schedule', '--cli-input-json', json.dumps(request))
        except ValueError as error:
            if not str(error).endswith('(execution role assumption rejected)') or delay == 30:
                raise
        else:
            actual = aws.call(*read)
            if any(actual.get(key) != value for key, value in request.items() if key != 'ClientToken'):
                raise ValueError('Disabled smoke schedule read-back differs')
            return


def prepare_replacement(report, checkpoint, claim_attempt=None):
    global STACK, CHANGE, EXPIRY_EPOCH
    previous_state = stack_status(PREVIOUS_STACK)
    if previous_state not in {None, 'DELETE_COMPLETE'}:
        raise ValueError(f'Original fixture stack not deleted: {previous_state}')
    named = aws.call('cloudformation', 'describe-stacks', '--stack-name', 'DentomicStaging',
                     '--query', 'Stacks[0].StackStatus', missing='StackAbsent')
    if named is not None:
        raise ValueError('A named staging stack already exists; no replacement made')
    verify_removed()
    if any(aws.check_network().values()):
        raise ValueError('Unexpected staging network connectivity')
    previous_schedule = aws.call('scheduler', 'get-schedule', '--group-name', aws.GROUP,
                                 '--name', 'DeleteApprovedStack', missing='ResourceNotFoundException')
    if previous_schedule is not None:
        target = previous_schedule['Target']
        if (json.loads(target['Input']) != {'StackName': PREVIOUS_STACK, 'RoleARN': aws.ROLE_ARN}
                or target['Arn'] != 'arn:aws:scheduler:::aws-sdk:cloudformation:deleteStack'
                or target['RoleArn'] != f'arn:aws:iam::{aws.ACCOUNT}:role/{aws.EXPIRY_ROLE}'):
            raise ValueError('Old expiry schedule differs; left unchanged')
    if not aws.ensure_role(aws.EXPIRY_ROLE, aws.expiry_trust(), aws.expiry_policy(PREVIOUS_STACK), False):
        raise ValueError('Prior scoped expiry role is required')
    if not aws.ensure_role(fixture.RUNTIME.split('/')[-1], aws.trust('lambda.amazonaws.com'),
                           fixture.runtime_policy(), False):
        raise ValueError('Prior scoped fixture runtime role is required')
    template = (HERE / 'fixture-template.json').read_bytes()
    if json.loads(template) != fixture.template():
        raise ValueError('Packaged template differs from reviewed definition')
    report['replacement_template_sha256'] = hashlib.sha256(template).hexdigest()
    policy = fixture.execution_policy()
    if json.loads((HERE / 'fixture-cloudformation-policy.json').read_bytes()) != policy:
        raise ValueError('Packaged IAM policy differs from reviewed definition')
    report['replacement_policy_sha256'] = hashlib.sha256(
        (HERE / 'fixture-cloudformation-policy.json').read_bytes()).hexdigest()
    checkpoint()
    if input('Type PREPARE-REPLACEMENT to install the reviewed staging fix and create an unexecuted change set: ') != 'PREPARE-REPLACEMENT':
        raise ValueError('Replacement checkpoint declined')
    if claim_attempt is not None:
        claim_attempt()
    if not configure_execution_role(True):
        raise ValueError('Corrected staging IAM policy failed read-back')
    EXPIRY_EPOCH = int((now() + timedelta(hours=2)).timestamp())
    expiry = datetime.fromtimestamp(EXPIRY_EPOCH, timezone.utc)
    name = 'DentomicStaging-Fixture-' + now().strftime('%Y%m%dT%H%M%SZ')
    result = aws.call('cloudformation', 'create-change-set', '--stack-name', 'DentomicStaging',
                      '--change-set-name', name, '--change-set-type', 'CREATE', '--role-arn', aws.ROLE_ARN,
                      '--template-body', template.decode(), '--parameters',
                      f'ParameterKey=ExpiryEpoch,ParameterValue={EXPIRY_EPOCH}',
                      '--query', '{change:Id,stack:StackId}')
    CHANGE, STACK = result['change'], result['stack']
    report.update(change_set_id=CHANGE, stack_id=STACK, expiry_utc=expiry.isoformat())
    checkpoint()
    print(f'Replacement stack: {STACK}\nReplacement change set: {CHANGE}\nExpiry UTC: {expiry.isoformat()}',
          flush=True)
    accepted = aws.STACK.removesuffix('*')
    if not STACK.startswith(accepted) or len(STACK.rsplit('/', 1)[-1]) != 36:
        raise ValueError('Unexpected replacement stack ARN')
    deadline = now() + timedelta(minutes=8)
    while now() < deadline:
        status = aws.call('cloudformation', 'describe-change-set', '--change-set-name', CHANGE,
                          '--stack-name', STACK, '--query', 'Status')
        if status == 'CREATE_COMPLETE':
            break
        if status not in {'CREATE_PENDING', 'CREATE_IN_PROGRESS'}:
            raise ValueError(f'Replacement change set failed: {status}')
        time.sleep(10)
    report['replacement_resources'] = inspect_change(CHANGE, STACK, EXPIRY_EPOCH)
    if previous_schedule is not None:
        aws.call('scheduler', 'delete-schedule', '--group-name', aws.GROUP, '--name', 'DeleteApprovedStack',
                 missing='ResourceNotFoundException')
    aws.call('iam', 'put-role-policy', '--role-name', aws.EXPIRY_ROLE, '--policy-name', 'DentomicBootstrap',
             '--policy-document', json.dumps(aws.expiry_policy(STACK)))
    if not aws.arm_expiry(STACK, expiry.isoformat(), True):
        raise ValueError('Replacement automatic expiry not verified')
    report['replacement_fallback_verified'] = True
    checkpoint()
    return expiry


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--scp-receipt', required=True, type=Path)
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--replace', action='store_true')
    parser.add_argument('--attempt-marker', required=True, type=Path)
    args = parser.parse_args()
    os.umask(0o077)
    aws.verify_identity()
    expiry = datetime.fromtimestamp(EXPIRY_EPOCH, timezone.utc)
    original_stack = STACK
    report = {'account': aws.ACCOUNT, 'region': aws.REGION, 'utc': now().isoformat(),
              'stack_id': STACK, 'change_set_id': CHANGE, 'expiry_utc': expiry.isoformat(),
              'smoke_passed': False}
    with args.output.open('x', encoding='utf-8') as evidence:
        def checkpoint():
            evidence.seek(0)
            json.dump(report, evidence, indent=2)
            evidence.write('\n')
            evidence.truncate()
            evidence.flush()
        def claim_attempt():
            with args.attempt_marker.open('x', encoding='utf-8') as marker:
                marker.write(f'{now().isoformat()} {args.output}\n')
            report['attempt_claimed'] = True
            checkpoint()
        deployed = False
        replacement_prepared = False
        smoke_role_created = False
        try:
            report['recorded_exposure_gbp'] = financial_and_policy_preflight(args.scp_receipt)
            report['lambda_unreserved_preflight'] = verify_concurrency_capacity()
            if not args.replace:
                raise ValueError('This one-attempt approval requires a fresh reviewed replacement')
            expiry = prepare_replacement(report, checkpoint, claim_attempt)
            replacement_prepared = True
            if not timedelta(minutes=40) <= expiry - now() <= timedelta(hours=24):
                raise ValueError('Reviewed fixture window needs 40 minutes remaining; no new window authorised here')
            report['reviewed_resources'] = inspect_change(CHANGE, STACK, EXPIRY_EPOCH)
            if (not configure_execution_role(False)
                    or not aws.ensure_role(fixture.RUNTIME.split('/')[-1], aws.trust('lambda.amazonaws.com'),
                                           fixture.runtime_policy(), False)
                    or not aws.arm_expiry(STACK, expiry.isoformat(), False)):
                raise ValueError('Reviewed execution/runtime policies and automatic deletion must be verified')
            if any(aws.check_network().values()):
                raise ValueError('Potential staging network connectivity detected')
            if aws.call('iam', 'get-role', '--role-name', ROLE, missing='NoSuchEntity') is not None:
                raise ValueError('Unexpected pre-existing smoke role; left unchanged')
            if input('Type RUN-FICTIONAL-SMOKE to deploy, test and remove this exact fixture: ') != 'RUN-FICTIONAL-SMOKE':
                raise ValueError('Execution checkpoint declined')
            at = (now() + timedelta(minutes=24)).replace(second=0, microsecond=0)
            config = controls(at, expiry)
            if aws.call('scheduler', 'get-schedule', '--group-name', aws.GROUP,
                        '--name', config['schedule']['Name'], missing='ResourceNotFoundException') is not None:
                raise ValueError('Unexpected pre-existing smoke schedule; left unchanged')
            smoke_role_created = True
            aws.ensure_role(ROLE, config['trust'], config['permissions'], True)
            create_disabled_smoke_schedule(config['schedule'])
            report['disabled_schedule_role_validation_passed'] = True
            checkpoint()
            deployed = True
            aws.call('cloudformation', 'execute-change-set', '--change-set-name', CHANGE, '--stack-name', STACK)
            wait_for_stack({'CREATE_COMPLETE'}, min(expiry - timedelta(minutes=25), now() + timedelta(minutes=15)))
            report['provisioned_resources'] = inspect_workload()
            report['direct_invoke_dry_run_denied'] = True
            if at - now() < timedelta(minutes=3):
                raise ValueError('Insufficient time to safely enable the reviewed invocation schedule')
            fn = fixture.FUNCTION_ARN
            aws.call('lambda', 'put-function-event-invoke-config', '--function-name', fn,
                     '--maximum-retry-attempts', '0', '--maximum-event-age-in-seconds', '60')
            live = aws.call('lambda', 'get-function-event-invoke-config', '--function-name', fn)
            if any(live.get(k) != v for k, v in config['lambda_async'].items()):
                raise ValueError('Asynchronous Lambda retry read-back differs')
            disabled = aws.call('scheduler', 'get-schedule', '--group-name', aws.GROUP,
                                '--name', config['schedule']['Name'])
            expected = {**config['schedule'], 'State': 'DISABLED'}
            if any(disabled.get(k) != v for k, v in expected.items()):
                raise ValueError('Disabled schedule changed before enablement')
            aws.call('scheduler', 'update-schedule', '--cli-input-json', json.dumps(config['schedule']))
            live = aws.call('scheduler', 'get-schedule', '--group-name', aws.GROUP,
                            '--name', config['schedule']['Name'])
            if any(live.get(k) != v for k, v in config['schedule'].items()):
                raise ValueError('Smoke schedule read-back differs')
            checkpoint()
            report['metrics'] = collect_metrics(at, min(expiry - timedelta(minutes=2), at + timedelta(minutes=8)))
            if report['metrics'] != {'invocations': 1, 'errors': 0, 'throttles': 0}:
                raise ValueError('Unexpected aggregate smoke execution')
            report['smoke_passed'] = True
        except (ValueError, OSError, KeyError) as error:
            report['stopped'] = str(error)
        finally:
            if deployed and not report['smoke_passed']:
                try:
                    report['create_failed_events'] = failed_resource_events()
                except (ValueError, OSError) as error:
                    report['create_failed_events_error'] = str(error)
            checkpoint()
            if smoke_role_created:
                try:
                    aws.call('scheduler', 'delete-schedule', '--group-name', aws.GROUP,
                             '--name', 'InvokeApprovedSmokeOnce', missing='ResourceNotFoundException')
                    aws.call('iam', 'delete-role-policy', '--role-name', ROLE,
                             '--policy-name', 'DentomicBootstrap', missing='NoSuchEntity')
                    aws.call('iam', 'delete-role', '--role-name', ROLE, missing='NoSuchEntity')
                    if (aws.call('scheduler', 'get-schedule', '--group-name', aws.GROUP,
                                 '--name', 'InvokeApprovedSmokeOnce', missing='ResourceNotFoundException') is not None
                            or aws.call('iam', 'get-role', '--role-name', ROLE, missing='NoSuchEntity') is not None):
                        raise ValueError('Temporary invocation schedule or role still present after cleanup')
                    report['smoke_executor_removed'] = True
                except ValueError as error:
                    report['smoke_cleanup_error'] = str(error)
            if deployed or replacement_prepared or (
                STACK != original_stack and re.fullmatch(re.escape(aws.STACK[:-1]) + r'[0-9a-f-]{36}', STACK)
            ):
                try:
                    if stack_status() not in {None, 'DELETE_COMPLETE', 'DELETE_IN_PROGRESS'}:
                        aws.call('cloudformation', 'delete-stack', '--stack-name', STACK, '--role-arn', aws.ROLE_ARN)
                    wait_for_stack({None, 'DELETE_COMPLETE'}, now() + timedelta(minutes=18))
                    report['fixture_stack_deleted'] = True
                    verify_removed()
                    report['residual_resource_check_passed'] = True
                    aws.call('scheduler', 'delete-schedule', '--group-name', aws.GROUP,
                             '--name', 'DeleteApprovedStack', missing='ResourceNotFoundException')
                    if aws.call('scheduler', 'get-schedule', '--group-name', aws.GROUP,
                                '--name', 'DeleteApprovedStack', missing='ResourceNotFoundException') is not None:
                        raise ValueError('Fallback schedule still present after cleanup')
                    report['automatic_fallback_schedule_removed_after_cleanup'] = True
                except ValueError as error:
                    report['fixture_cleanup_error'] = str(error)
            checkpoint()
    print(f'Screened evidence: {args.output}')
    if not all(report.get(k) for k in ('smoke_passed', 'smoke_executor_removed', 'fixture_stack_deleted',
                                       'residual_resource_check_passed',
                                       'automatic_fallback_schedule_removed_after_cleanup')):
        raise SystemExit('Smoke or cleanup incomplete. Review the screened evidence.')


if __name__ == '__main__':
    main()
