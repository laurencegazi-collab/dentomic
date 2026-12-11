"""Validate named operational changes and emit an offline forward/rollback plan."""
import argparse
from datetime import date, datetime
import hashlib
import json
from pathlib import Path
import re


RETENTION = {1,3,5,7,14,30,60,90,120,150,180,365,400,545,731,1096,1827,2192,2557,2922,3288,3653}
NAME = re.compile(r'[A-Za-z0-9_./:#-]{1,128}')
ALARM_REF = 'bc7f635f250a1670'
TOPIC_REF = '2acdd823d0f9f601'
RETENTION_REFS = {'00e313d484e5d116', '77d258b8e3b9314c', '9a6184837f515416'}


def fingerprint(name):
    return hashlib.sha256(name.encode()).hexdigest()[:16]


def scoped_prepare(config, snapshot_bytes, expected_sha256, as_of):
    """Pin the command proposal to a screened snapshot and exact approved target set."""
    if hashlib.sha256(snapshot_bytes).hexdigest() != expected_sha256.lower():
        raise ValueError('Evidence checksum mismatch')
    snapshot = json.loads(snapshot_bytes)
    if (snapshot.get('schema'), snapshot.get('account'), snapshot.get('region'), snapshot.get('identity_verified')) != (
            'dentomic-cloudshell-evidence-v1', '797205944334', 'eu-west-2', True):
        raise ValueError('Verified Dentomic London snapshot required')
    if datetime.fromisoformat(snapshot['finished_utc']).date() != as_of:
        raise ValueError('Require same-day evidence for command preparation')
    alarm = config['purge_alarm']
    if fingerprint(alarm['name']) != ALARM_REF or alarm.get('recipient_privately_verified') is not True:
        raise ValueError('Approved alarm mapping and verified recipient required')
    observed, = [record for record in snapshot['purge_alarms']['current'] if record['alarm_ref'] == ALARM_REF]
    targets = observed['actions']['alarm']
    if observed['actions_enabled'] is not False or targets != [{'ref': TOPIC_REF, 'service': 'sns'}]:
        raise ValueError('Alarm configuration differs from the proposal')
    observed_unset = set(record['log_group_ref'] for record in snapshot['log_retention']['without_retention'])
    for group in config.get('log_groups', []):
        ref = fingerprint(group['name'])
        if (ref not in RETENTION_REFS & observed_unset or group.get('owner_class_confirmed') is not True
                or group.get('prior_days') is not None or group.get('proposed_days') != 30):
            raise ValueError('Log group falls outside the conditional 30-day proposal')
    plan = prepare(config)
    plan['snapshot_sha256'] = expected_sha256.lower()
    plan['pre_execute'] = 'Recheck the live target mapping and settings immediately before any approved execution.'
    return plan


def prepare(config):
    if config.get('region') != 'eu-west-2':
        raise ValueError('London scope required')
    alarm = config.get('purge_alarm', {})
    if not NAME.fullmatch(alarm.get('name', '')) or alarm.get('prior_actions_enabled') is not False:
        raise ValueError('Expected a named disabled purge alarm and recorded baseline')
    forward = [['cloudwatch', 'enable-alarm-actions', '--alarm-names', alarm['name']]]
    rollback = [['cloudwatch', 'disable-alarm-actions', '--alarm-names', alarm['name']]]
    seen = set()
    for group in config.get('log_groups', []):
        name, prior, target = group['name'], group['prior_days'], group['proposed_days']
        if not NAME.fullmatch(name) or name in seen or type(target) is not int or target not in RETENTION:
            raise ValueError('Unique named log groups and supported proposed periods required')
        if prior is not None and (type(prior) is not int or prior not in RETENTION):
            raise ValueError('Record the exact existing retention value or null')
        if group.get('hold_reviewed') is not True:
            raise ValueError('Preservation hold review must be recorded for each log group')
        seen.add(name)
        forward.append(['logs','put-retention-policy','--log-group-name',name,'--retention-in-days',str(target)])
        if prior is None:
            rollback.append(['logs','delete-retention-policy','--log-group-name',name])
        else:
            rollback.append(['logs','put-retention-policy','--log-group-name',name,'--retention-in-days',str(prior)])
    return {
        'status': 'Unauthorised proposal. Command arrays for review only, not an execution script.',
        'region': config['region'], 'forward': forward, 'rollback': rollback,
        'warning': 'Changing a retention policy back cannot restore records already expired.',
        'permissions': ['cloudwatch:EnableAlarmActions','cloudwatch:DisableAlarmActions'] + (
            ['logs:PutRetentionPolicy','logs:DeleteRetentionPolicy'] if seen else []),
    }


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('screened_resource_manifest', type=Path)
    parser.add_argument('--evidence', type=Path, required=True)
    parser.add_argument('--sha256', required=True)
    parser.add_argument('--as-of', type=date.fromisoformat, required=True)
    args = parser.parse_args()
    try:
        print(json.dumps(scoped_prepare(json.loads(args.screened_resource_manifest.read_bytes()),
                                        args.evidence.read_bytes(), args.sha256, args.as_of), indent=2))
    except (KeyError, TypeError, ValueError, OSError) as error:
        parser.exit(2, f'Plan refused: {type(error).__name__}\n')
