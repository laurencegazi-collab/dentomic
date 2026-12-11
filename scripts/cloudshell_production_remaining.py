"""Screen the remaining A1 evidence in the existing founder London CloudShell."""
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import sys

from bootstrap_dentomic_staging import call
from prepare_operational_change import fingerprint


ACCOUNT = '797205944334'
TARGETS = {'00e313d484e5d116': 'AI', '77d258b8e3b9314c': 'Purge', '9a6184837f515416': 'Transcribe'}


def main():
    regions = {os.environ[k] for k in ('AWS_REGION', 'AWS_DEFAULT_REGION') if os.environ.get(k)}
    if regions != {'eu-west-2'}:
        raise ValueError('Open London CloudShell')
    identity = call('sts', 'get-caller-identity', '--query', '{account:Account,arn:Arn}')
    if (identity.get('account') != ACCOUNT or not re.fullmatch(
            rf'arn:aws:sts::{ACCOUNT}:assumed-role/AWSReservedSSO_AdministratorAccess_[A-Fa-f0-9]{{16}}/[^/]+',
            identity.get('arn') or '')):
        raise ValueError('Expected founder production operator session')
    now = datetime.now(timezone.utc)
    output = {'utc': now.isoformat(), 'account': ACCOUNT, 'region': 'eu-west-2', 'groups': []}
    rows = call('logs', 'describe-log-groups', '--query', 'logGroups[].logGroupName')
    names = {fingerprint(name): name for name in rows if fingerprint(name) in TARGETS}
    for ref, purpose in TARGETS.items():
        result = {'ref': ref, 'intended_role': purpose, 'retention_changed': False}
        output['groups'].append(result)
        if ref not in names:
            result['status'] = 'not found'
            continue
        try:
            result['streams'] = call('logs', 'describe-log-streams', '--log-group-name', names[ref],
                                     '--order-by', 'LastEventTime', '--descending', '--limit', '1', '--no-paginate',
                                     '--query', 'logStreams[].{last_event_ms:lastEventTimestamp,last_ingestion_ms:lastIngestionTime}')
            result['status'] = 'metadata observed'
        except ValueError as error:
            result.update(status='unavailable', reason=str(error))
    try:
        output['amplify_waf_configuration'] = call(
            'amplify', 'get-app', '--app-id', 'duqmtbktdiyx7',
            '--query', 'app.wafConfiguration.{configured:webAclArn!=`null`,status:wafStatus}')
    except ValueError as error:
        output['amplify_waf_error'] = str(error)
    path = Path.home() / f'dentomic-a1-remaining-{now:%Y%m%dT%H%M%SZ}.json'
    os.umask(0o077)
    with path.open('x', encoding='utf-8') as handle:
        json.dump(output, handle, indent=2)
        handle.write('\n')
    print(path)


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, KeyError) as error:
        sys.exit(f'Follow-up stopped: {error}')
