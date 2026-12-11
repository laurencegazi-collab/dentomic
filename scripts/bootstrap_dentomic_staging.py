"""CloudShell staging bootstrap. Requires AWS CLI v2 and the standard library."""
import argparse
import configparser
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import shutil
import subprocess


ACCOUNT = '718376253441'
REGION = 'eu-west-2'
ROLE = 'DentomicStagingCloudFormationExecution'
EXPIRY_ROLE = 'DentomicStagingExpiry'
GROUP = 'DentomicStagingExpiry'
ROLE_ARN = f'arn:aws:iam::{ACCOUNT}:role/{ROLE}'
STACK = f'arn:aws:cloudformation:{REGION}:{ACCOUNT}:stack/DentomicStaging/*'
GROUP_ARN = f'arn:aws:scheduler:{REGION}:{ACCOUNT}:schedule-group/{GROUP}'
LONDON = {'aws:RequestedRegion': REGION}
LOCAL_PROFILE = None
LOCAL_CONFIG = None
LOCAL_ROLE = None


class SSOAuthenticationRequired(ValueError):
    pass


def configure_local(profile, account):
    global LOCAL_PROFILE, LOCAL_CONFIG, LOCAL_ROLE
    if not re.fullmatch(r'[A-Za-z0-9_.-]+', profile) or profile == 'default':
        raise ValueError('Explicit named SSO profile required')
    config_path = Path.home() / '.aws/config'
    config = configparser.ConfigParser(interpolation=None)
    config.read(config_path, encoding='utf-8-sig')
    key = 'profile ' + profile
    if not config.has_section(key):
        raise ValueError('Named AWS profile is missing from this operator user configuration')
    row = config[key]
    session = row.get('sso_session', '')
    role = row.get('sso_role_name', '')
    if (row.get('sso_account_id') != account or not re.fullmatch(r'[A-Za-z0-9+=,.@_-]+', role)
            or not session or not config.has_section('sso-session ' + session)
            or set(row) & {'credential_process', 'source_profile', 'role_arn', 'web_identity_token_file',
                           'aws_access_key_id', 'aws_secret_access_key'}):
        raise ValueError('Profile must directly use the expected account and an existing Identity Center session')
    if config['sso-session ' + session].get('sso_region') != REGION:
        raise ValueError('Expected London Identity Center session')
    LOCAL_PROFILE, LOCAL_CONFIG, LOCAL_ROLE = profile, str(config_path), role


def require_account(account):
    if not LOCAL_PROFILE:
        if call('sts', 'get-caller-identity', '--query', 'Account') != account:
            raise ValueError('Unexpected AWS account')
        return
    identity = call('sts', 'get-caller-identity', '--query', '{account:Account,arn:Arn}')
    role = re.escape(LOCAL_ROLE)
    expected = rf'arn:aws:sts::{account}:assumed-role/AWSReservedSSO_{role}_[A-Fa-f0-9]{{16}}/[^/]+'
    if identity.get('account') != account or not re.fullmatch(expected, identity.get('arn') or ''):
        raise ValueError('Caller does not match the named SSO profile account and permission set')


def call(*args, missing=None, region=REGION):
    if os.name == 'nt' and not LOCAL_PROFILE:
        raise ValueError('Local AWS operations require an explicit named profile')
    env = {k: v for k, v in os.environ.items() if not k.startswith('AWS_ENDPOINT_URL')
           and k not in {'AWS_PROFILE', 'AWS_DEFAULT_PROFILE'}}
    aws = shutil.which('aws')
    if os.name == 'nt' and not aws:
        aws = r'C:\Program Files\Amazon\AWSCLIV2\aws.exe'
    profile_args = []
    if LOCAL_PROFILE:
        env = {k: v for k, v in env.items() if not k.upper().startswith('AWS_')}
        env.update(AWS_CONFIG_FILE=LOCAL_CONFIG, AWS_EC2_METADATA_DISABLED='true')
        profile_args = ['--profile', LOCAL_PROFILE]
    else:
        env['AWS_CONFIG_FILE'] = '/dev/null'
    env.update(AWS_IGNORE_CONFIGURED_ENDPOINT_URLS='true')
    if args[0] == 'ce':
        env['AWS_MAX_ATTEMPTS'] = '1'
    result = subprocess.run([aws or 'aws', *args, *profile_args, '--region', region, '--no-cli-pager',
                             '--no-cli-auto-prompt', '--output', 'json'],
                            text=True, capture_output=True, env=env, timeout=90)
    if result.returncode:
        if LOCAL_PROFILE and re.search(
                r'(SSO session.*expired|Error loading SSO Token|Token has expired|'
                r'Error when retrieving token from sso|sso login.*refresh)',
                result.stderr, re.IGNORECASE):
            raise SSOAuthenticationRequired('Named SSO profile requires browser authentication')
        match = re.search(r'\(([A-Za-z]+)\) when calling', result.stderr)
        code = match[1] if match else 'unclassified'
        if missing and code == missing:
            return None
        if missing == 'StackAbsent' and code == 'ValidationError' and 'does not exist' in result.stderr:
            return None
        if args[:2] == ('scheduler', 'create-schedule') and code == 'ValidationException':
            detail = result.stderr.partition('CreateSchedule operation:')[2]
            categories = (
                (r'execution role.{0,160}assum|assum.{0,120}execution role', 'execution role assumption rejected'),
                (r'maximumeventageinseconds|maximumretryattempts|retry policy', 'retry policy rejected'),
                (r'schedule expression|schedule time|past time', 'schedule expression or time rejected'),
                (r'target arn|target input', 'target ARN or input rejected'),
            )
            category = next((label for pattern, label in categories if re.search(pattern, detail, re.I)),
                            'specific reason unavailable after screening')
            raise ValueError(f'scheduler create-schedule: {code} ({category})')
        raise ValueError(f'{args[0]} {args[1]}: {code}')
    return json.loads(result.stdout) if result.stdout.strip() else {}


def document(*rules):
    return {'Version': '2012-10-17', 'Statement': list(rules)}


def allow(action, resource, conditions=None):
    return {'Effect': 'Allow', 'Action': action, 'Resource': resource,
            'Condition': {'StringEquals': conditions or LONDON}}


def canonical(value):
    if isinstance(value, dict):
        return {key: canonical(v) for key, v in value.items()}
    if isinstance(value, list):
        return sorted((canonical(v) for v in value), key=lambda item: json.dumps(item, sort_keys=True))
    return value


def ensure_role(name, trust, permissions, apply):
    data = call('iam', 'get-role', '--role-name', name, missing='NoSuchEntity')
    if data is None and not apply:
        return False
    if data is None:
        call('iam', 'create-role', '--role-name', name, '--assume-role-policy-document', json.dumps(trust))
        call('iam', 'put-role-policy', '--role-name', name, '--policy-name', 'DentomicBootstrap',
             '--policy-document', json.dumps(permissions))
        data = call('iam', 'get-role', '--role-name', name)
    managed = call('iam', 'list-attached-role-policies', '--role-name', name)
    names = call('iam', 'list-role-policies', '--role-name', name)
    actual = call('iam', 'get-role-policy', '--role-name', name, '--policy-name', 'DentomicBootstrap')
    if (data['Role'].get('Arn') != f'arn:aws:iam::{ACCOUNT}:role/{name}'
            or managed['AttachedPolicies'] or names['PolicyNames'] != ['DentomicBootstrap']
            or data['Role'].get('PermissionsBoundary')
            or canonical(data['Role']['AssumeRolePolicyDocument']) != canonical(trust)
            or canonical(actual['PolicyDocument']) != canonical(permissions)):
        raise ValueError(f'{name} differs from bootstrap scope; left unchanged')
    return True


def operator_policy():
    return document(
        allow(['cloudformation:DescribeStacks', 'cloudformation:DescribeStackEvents',
               'cloudformation:ListStackResources', 'cloudformation:ListChangeSets',
               'cloudformation:DescribeChangeSet'], STACK),
        allow('cloudformation:DeleteStack', STACK, {**LONDON, 'cloudformation:RoleArn': ROLE_ARN}),
        allow('iam:PassRole', ROLE_ARN, {**LONDON, 'iam:PassedToService': 'cloudformation.amazonaws.com'}),
    )


def trust(service, conditions=None):
    statement = {'Effect': 'Allow', 'Principal': {'Service': service}, 'Action': 'sts:AssumeRole'}
    if conditions:
        statement['Condition'] = {'StringEquals': conditions}
    return document(statement)


def verify_identity():
    if LOCAL_PROFILE:
        require_account(ACCOUNT)
        return
    regions = {os.environ[k] for k in ('AWS_REGION', 'AWS_DEFAULT_REGION') if os.environ.get(k)}
    if regions != {REGION}:
        raise ValueError('CloudShell region variables must indicate eu-west-2; reopen CloudShell in Europe (London)')
    if call('sts', 'get-caller-identity', '--query', 'Account') != ACCOUNT:
        raise ValueError('AWS caller is not staging account 718376253441; reopen CloudShell from dentomic-staging')


def check_network():
    def count(service, operation, projection):
        return call(service, operation, '--query', projection)
    return {
        'nat_gateways': count('ec2', 'describe-nat-gateways', "length(NatGateways[?State!='deleted'])"),
        'vpc_peerings': count('ec2', 'describe-vpc-peering-connections',
                              "length(VpcPeeringConnections[?Status.Code=='active'])"),
        'transit_gateway_attachments': count('ec2', 'describe-transit-gateway-attachments',
                                             "length(TransitGatewayAttachments[?State=='available'])"),
        'vpn_connections': count('ec2', 'describe-vpn-connections',
                                 "length(VpnConnections[?State=='available'])"),
    }


def expiry_policy(stack_id):
    return document(
        allow('cloudformation:DeleteStack', stack_id, {**LONDON, 'cloudformation:RoleArn': ROLE_ARN}),
        allow('iam:PassRole', ROLE_ARN, {**LONDON, 'iam:PassedToService': 'cloudformation.amazonaws.com'}),
    )


def expiry_trust():
    return trust('scheduler.amazonaws.com', {'aws:SourceAccount': ACCOUNT, 'aws:SourceArn': GROUP_ARN})


def arm_expiry(stack_id, expires, apply):
    now = datetime.now(timezone.utc)
    until = datetime.fromisoformat(expires.replace('Z', '+00:00'))
    if (not re.fullmatch(re.escape(STACK[:-1]) + r'[A-Za-z0-9-]+', stack_id)
            or until.utcoffset() is None or until.utcoffset().total_seconds()
            or not 0 < (until - now).total_seconds() <= 86400):
        raise ValueError('Exact staging stack ID and expiry within 24 hours required')
    stack = call('cloudformation', 'describe-stacks', '--stack-name', stack_id, '--query',
                 'Stacks[0].{name:StackName,role:RoleARN,status:StackStatus}')
    if stack != {'name': 'DentomicStaging', 'role': ROLE_ARN, 'status': 'REVIEW_IN_PROGRESS'}:
        raise ValueError('Expiry must be armed against the exact unexecuted staging stack and service role')
    group = call('scheduler', 'get-schedule-group', '--name', GROUP, missing='ResourceNotFoundException')
    if group is None and apply:
        call('scheduler', 'create-schedule-group', '--name', GROUP)
    expiry_arn = f'arn:aws:iam::{ACCOUNT}:role/{EXPIRY_ROLE}'
    if not ensure_role(EXPIRY_ROLE, expiry_trust(), expiry_policy(stack_id), apply):
        return False
    target = {'Arn': 'arn:aws:scheduler:::aws-sdk:cloudformation:deleteStack', 'RoleArn': expiry_arn,
              'Input': json.dumps({'StackName': stack_id, 'RoleARN': ROLE_ARN}),
              'RetryPolicy': {'MaximumRetryAttempts': 2, 'MaximumEventAgeInSeconds': 300}}
    request = {'Name': 'DeleteApprovedStack', 'GroupName': GROUP,
               'ScheduleExpression': f'at({until:%Y-%m-%dT%H:%M:%S})', 'ScheduleExpressionTimezone': 'UTC',
               'FlexibleTimeWindow': {'Mode': 'OFF'}, 'ActionAfterCompletion': 'DELETE',
               'State': 'ENABLED', 'Target': target}
    read = ('scheduler', 'get-schedule', '--name', request['Name'], '--group-name', GROUP)
    existing = call(*read, missing='ResourceNotFoundException')
    if existing is None and apply:
        call('scheduler', 'create-schedule', '--cli-input-json', json.dumps(request))
        existing = call(*read)
    if existing is None:
        return False
    if any(existing.get(k) != v for k, v in request.items()):
        raise ValueError('Existing expiry schedule differs; left unchanged')
    return True


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply-bootstrap', action='store_true')
    parser.add_argument('--profile', help='Named local staging SSO profile')
    parser.add_argument('--arm-expiry', nargs=2, metavar=('EXACT_STACK_ID', 'UTC_EXPIRY'))
    parser.add_argument('--management-evidence', type=Path)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    if args.profile:
        configure_local(args.profile, ACCOUNT)
    verify_identity()
    os.umask(0o077)
    args.output.mkdir(mode=0o700)
    network = check_network()
    if any(network.values()):
        raise ValueError('Potential staging network connectivity requires review')
    # No service creation permissions before an exact, independently reviewed template exists.
    # A scoped read permission makes this an explicit, inert bootstrap role.
    configured = ensure_role(ROLE, trust('cloudformation.amazonaws.com'),
                             document(allow('cloudformation:DescribeStacks', STACK)), args.apply_bootstrap)
    functions = call('lambda', 'list-functions', '--query', 'Functions[].FunctionName')
    if functions:
        raise ValueError('Existing staging Lambda functions require reconciliation before bootstrap')
    if args.arm_expiry and not configured:
        raise ValueError('Verified CloudFormation role must exist first')
    if args.arm_expiry and args.apply_bootstrap:
        if not args.management_evidence:
            raise ValueError('Verified payer evidence required before arming')
        payer = json.loads(args.management_evidence.read_bytes())
        if (payer.get('target_account') != ACCOUNT or payer.get('budget_and_destinations_verified') is not True
                or payer.get('reserved_window_gross_gbp', 0) <= 0 or len(payer.get('scps', [])) != 2):
            raise ValueError('Staging budget, reservation and guardrail verification required')
    armed = arm_expiry(*args.arm_expiry, args.apply_bootstrap) if args.arm_expiry else False
    for filename, contents in {
        'DentomicStagingExecution.json': operator_policy(),
        'staging-bootstrap-evidence.json': {
            'utc': datetime.now(timezone.utc).isoformat(), 'account': ACCOUNT, 'region': REGION,
            'role_arn': ROLE_ARN, 'bootstrap_role_verified': configured, 'role_can_provision': False,
            'network_observations': network, 'network_isolation_verified': False,
            'existing_lambda_count': len(functions),
            'expiry_schedule_readback': armed, 'teardown_execution_verified': False,
            'paid_testing_enabled': False,
            'required_fixture_limits': {'lambda_reserved_concurrency': 1, 'api_rate': 1, 'api_burst': 2,
                                        'requests': 2000, 'lambda_gb_seconds': 5000,
                                        'input_tokens': 4000, 'output_tokens': 1000, 'audio_seconds': 120},
        },
    }.items():
        (args.output / filename).write_text(json.dumps(contents, indent=2) + '\n', encoding='utf-8')
    print('Staging bootstrap evidence written. Paid execution remains disabled.')


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, KeyError, subprocess.TimeoutExpired) as error:
        raise SystemExit(f'Bootstrap stopped: {error}') from None
