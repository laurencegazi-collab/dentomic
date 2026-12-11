"""Generate Dentomic staging operator IAM JSON. No AWS calls."""
import argparse
from datetime import datetime, timedelta
import json
from pathlib import Path
import re


STAGING_ACCOUNT = '718376253441'


def policy(account, role, gate=None):
    if account != STAGING_ACCOUNT:
        raise ValueError('Expected confirmed dentomic-staging account 718376253441')
    if not re.fullmatch(rf'arn:aws:iam::{account}:role/[A-Za-z0-9+=,.@_/-]+', role):
        raise ValueError('Exact staging CloudFormation service role ARN required')
    stack = f'arn:aws:cloudformation:eu-west-2:{account}:stack/DentomicStaging/*'
    london = {'aws:RequestedRegion': 'eu-west-2'}
    statements = [
        {'Sid': 'InspectNamedStagingStack', 'Effect': 'Allow',
         'Action': ['cloudformation:DescribeStacks', 'cloudformation:DescribeStackEvents',
                    'cloudformation:ListStackResources', 'cloudformation:ListChangeSets',
                    'cloudformation:DescribeChangeSet'],
         'Resource': stack, 'Condition': {'StringEquals': london}},
        {'Sid': 'CleanUpNamedStagingStack', 'Effect': 'Allow',
         'Action': 'cloudformation:DeleteStack', 'Resource': stack,
         'Condition': {'StringEquals': {**london, 'cloudformation:RoleArn': role}}},
        {'Sid': 'PassOnlyStagingServiceRoleToCloudFormation', 'Effect': 'Allow',
         'Action': 'iam:PassRole', 'Resource': role,
         'Condition': {'StringEquals': {**london, 'iam:PassedToService': 'cloudformation.amazonaws.com'}}},
    ]
    if gate is not None:
        match = re.fullmatch(rf'arn:aws:cloudformation:eu-west-2:{account}:changeSet/'
                             r'(DentomicStaging-[A-Za-z0-9-]+)/[A-Za-z0-9-]+', gate['change_set_arn'])
        start, end = [datetime.fromisoformat(gate[k].replace('Z', '+00:00')) for k in ('start_utc', 'expires_utc')]
        if (not match or gate['stack_name'] != 'DentomicStaging' or gate['execution_role_arn'] != role
                or any(t.utcoffset() is None or t.utcoffset().total_seconds() for t in (start, end))
                or not timedelta(0) < end - start <= timedelta(hours=24)):
            raise ValueError('Reviewed staging change set and an approved UTC window up to 24 hours required')
        for key in ('budget_readback', 'ledger_reservation', 'usage_controls', 'expiry_and_teardown',
                    'reviewed_template_sha256'):
            if not isinstance(gate.get(key), str) or not gate[key].strip():
                raise ValueError('All execution-gate evidence references are required')
        if not re.fullmatch(r'[A-Fa-f0-9]{64}', gate['reviewed_template_sha256']):
            raise ValueError('Exact reviewed template SHA-256 required')
        statements.append({
            'Sid': 'ExecuteReviewedChangeSetDuringApprovedWindow', 'Effect': 'Allow',
            'Action': 'cloudformation:ExecuteChangeSet', 'Resource': stack,
            'Condition': {
                'StringEquals': {**london, 'cloudformation:ChangeSetName': match[1]},
                'DateGreaterThanEquals': {'aws:CurrentTime': start.isoformat()},
                'DateLessThan': {'aws:CurrentTime': end.isoformat()},
            },
        })
    return {'Version': '2012-10-17', 'Statement': statements}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--account', required=True)
    parser.add_argument('--execution-role-arn', required=True)
    parser.add_argument('--verified-gates', type=Path)
    args = parser.parse_args()
    try:
        gate = json.loads(args.verified_gates.read_bytes()) if args.verified_gates else None
        if args.verified_gates and not isinstance(gate, dict):
            raise ValueError('Gate JSON object required')
        print(json.dumps(policy(args.account, args.execution_role_arn, gate), indent=2))
    except (OSError, ValueError, TypeError, KeyError, AttributeError) as error:
        parser.exit(2, f'Policy not generated: {error}\n')


if __name__ == '__main__':
    main()
