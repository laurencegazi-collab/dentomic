"""Fail closed on a production template losing the existing nightly purge alarm."""
import argparse
import copy
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
BASELINE = ROOT / 'operations/working/production-a1-baseline.json'


def guard(template, baseline, apply=False):
    resources = template['Resources']
    alarm = resources[baseline['alarm_logical_id']]
    if alarm['Type'] != 'AWS::CloudWatch::Alarm' or alarm.get('Condition'):
        raise ValueError('Existing unconditional nightly purge alarm required')
    props = alarm['Properties']
    expected = baseline['expected_properties']
    for key, expected_value in expected.items():
        if key == 'ActionsEnabled':
            continue
        actual = props.get(key)
        if key == 'DatapointsToAlarm' and actual is None:
            actual = props.get('EvaluationPeriods')
        if actual != expected_value:
            raise ValueError(f'Existing alarm property differs: {key}')
    if props.get('Dimensions') not in (None, []):
        raise ValueError('Existing nightly purge metric must be dimensionless')
    topic_id = baseline['topic_logical_id']
    named_topic = resources.get(topic_id, {})
    action = props.get('AlarmActions')
    if action == [{'Ref': topic_id}]:
        if (named_topic.get('Type') != 'AWS::SNS::Topic' or named_topic.get('Condition')
                or named_topic.get('Properties', {}).get('TopicName') != baseline['topic_arn'].rsplit(':', 1)[-1]):
            raise ValueError('Existing operational SNS topic identity could not be verified')
    elif action != [baseline['topic_arn']]:
        raise ValueError('Nightly alarm SNS actions differ')
    for log_id, days in baseline['production_retention_days'].items():
        group = resources[log_id]
        if group['Type'] != 'AWS::Logs::LogGroup' or group.get('Condition') or group['Properties'].get('RetentionInDays') != days:
            raise ValueError(f'Current stack log retention differs: {log_id}')
    if not apply and props.get('ActionsEnabled') is not True:
        raise ValueError('Set ActionsEnabled to true on the existing alarm')
    updated = copy.deepcopy(template)
    if apply:
        updated['Resources'][baseline['alarm_logical_id']]['Properties']['ActionsEnabled'] = True
    return updated


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('synthesized_template', type=Path)
    parser.add_argument('--output', type=Path, help='Optional repaired template at a new path')
    args = parser.parse_args()
    try:
        updated = guard(json.loads(args.synthesized_template.read_bytes()), json.loads(BASELINE.read_bytes()),
                        apply=bool(args.output))
        if args.output:
            with args.output.open('x', encoding='utf-8') as handle:
                json.dump(updated, handle, indent=2)
                handle.write('\n')
    except (OSError, ValueError, KeyError, TypeError) as error:
        reason = str(error) if isinstance(error, ValueError) else 'missing or invalid required resource or file'
        parser.exit(2, f'Production template held: {reason}\n')
    print('Production A1 alarm and current log-retention template checks passed.')


if __name__ == '__main__':
    main()
