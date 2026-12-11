import json
import os
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from collect_dentomic_cloudshell_evidence import ACCOUNT, Collector, REGION, ROLES, ref


class CloudShellEvidenceTests(unittest.TestCase):
    def test_guards_stop_before_resource_reads(self):
        calls = []

        def runner(args, **options):
            calls.append(args[1:3])
            return SimpleNamespace(returncode=0, stdout='{"account":"000000000000"}', stderr='')

        with patch.dict(os.environ, {'AWS_REGION': 'us-east-1'}, clear=True):
            self.assertEqual(Collector(runner).collect(None, 7), 2)
        self.assertEqual(calls, [])
        with patch.dict(os.environ, {'AWS_REGION': REGION}, clear=True):
            self.assertEqual(Collector(runner).collect(None, 7), 2)
        self.assertEqual(calls, [['sts', 'get-caller-identity']])

    def test_collects_scope_routing_metrics_and_retains_sanitised_errors(self):
        names = {role: 'Fictional-' + role for role in ROLES}
        arns = {k: f'arn:aws:lambda:{REGION}:{ACCOUNT}:function:{v}' for k, v in names.items()}
        topic = f'arn:aws:sns:{REGION}:{ACCOUNT}:fictional'
        stamp = '2026-12-04T12:00:00Z'
        calls = []
        noise = 'must-not-appear@example.invalid'
        stack = [
            {'logical': role.title() + 'A012345B', 'physical': name, 'type': 'AWS::Lambda::Function'}
            for role, name in names.items()
        ] + [
            {'logical': 'Api', 'physical': 'fixture', 'type': 'AWS::ApiGatewayV2::Api'},
            {'logical': 'NightlyPurge', 'physical': 'fixture-purge-rule', 'type': 'AWS::Events::Rule'},
            {'logical': 'NightlyPurgeAlarm', 'physical': 'fixture-alarm', 'type': 'AWS::CloudWatch::Alarm'},
        ]
        replies = {
            ('sts', 'get-caller-identity'): {'account': ACCOUNT},
            ('cloudformation', 'list-stack-resources'): stack,
            ('lambda', 'list-versions-by-function'): [{'v': '1', 'd': 'a' * 43 + '=', 't': stamp}],
            ('lambda', 'list-aliases'): [{'name': 'live', 'p': '1', 'w': {'2': 0.1}}],
            ('lambda', 'list-function-url-configs'): [{'arn': arns['ai'] + ':live', 'auth': 'AWS_IAM',
                                                       'mode': 'BUFFERED', 'updated': stamp}],
            ('apigatewayv2', 'get-stages'): [{'stage': '$default', 'deployment': 'fixture',
                                              'auto': True, 'updated': stamp}],
            ('apigatewayv2', 'get-deployments'): [{'id': 'fixture', 'state': 'DEPLOYED', 'time': stamp}],
            ('apigatewayv2', 'get-routes'): [{'route': 'GET /data/{col}', 'target': 'integrations/fixture',
                                             'auth': 'JWT'}],
            ('apigatewayv2', 'get-integrations'): [{'id': 'fixture', 'uri': arns['data'] + ':1'}],
            ('events', 'describe-rule'): {'state': 'ENABLED', 'schedule': 'cron(15 2 * * ? *)', 'bus': 'default'},
            ('events', 'list-targets-by-rule'): [{'arn': arns['purge'], 'retry': 2, 'age': 3600, 'dlq': True}],
            ('cloudwatch', 'get-metric-statistics'): [2, 3],
            ('cloudwatch', 'describe-alarms'): {'metric': [{'state': 'ALARM', 'at': stamp, 'enabled': False,
                                                          'alarm': [topic], 'ok': [], 'insufficient': []}],
                                                'composite': []},
            ('sns', 'list-subscriptions-by-topic'): [{'protocol': 'email', 'status': 'confirmed', 'extra': noise}],
            ('logs', 'describe-log-groups'): [{'name': '/aws/lambda/' + names['data'], 'days': None,
                                               'class': 'STANDARD', 'created': 1}],
            ('cloudtrail', 'list-trails'): [{'arn': f'arn:aws:cloudtrail:{REGION}:{ACCOUNT}:trail/fixture',
                                             'home': REGION}],
            ('cloudtrail', 'get-trail-status'): {'logging': True, 'latest': stamp, 'error': False},
            ('cloudtrail', 'get-event-selectors'): {'basic': [], 'advanced': []},
        }

        def runner(args, **options):
            operation = tuple(args[1:3])
            calls.append(operation)
            self.assertEqual(args[args.index('--region') + 1], REGION)
            self.assertIn('--query', args)
            self.assertNotIn('--debug', args)
            if operation == ('cloudtrail', 'get-trail'):
                return SimpleNamespace(returncode=1, stdout='', stderr=f'(AccessDeniedException) when calling {noise}')
            if operation == ('cloudwatch', 'list-metrics'):
                scope = args[args.index('--dimensions') + 1]
                key, value = scope[5:].split(',Value=')
                result = [{'Name': key, 'Value': value}]
                if key == 'FunctionName':
                    result += [{'Name': 'Resource', 'Value': value + ':live'},
                               {'Name': 'ExecutedVersion', 'Value': '1'}]
                return SimpleNamespace(returncode=0, stdout=json.dumps([result]), stderr='')
            return SimpleNamespace(returncode=0, stdout=json.dumps(replies[operation]), stderr='')

        with patch.dict(os.environ, {'AWS_REGION': REGION}, clear=True):
            collector = Collector(runner)
            self.assertEqual(collector.collect('FictionalStack', 7), 1)
        out = collector.result
        self.assertEqual(out['lambda']['ai']['aliases'][0]['primary_weight'], 0.9)
        self.assertEqual(out['api_gateway'][0]['current_routes'][0]['lambda_target']['qualifier'], '1')
        self.assertEqual(out['ai_function_urls'][0]['target']['qualifier'], {'alias_ref': ref('live')})
        self.assertEqual(out['purge_schedules'][0]['targets'][0]['lambda_target']['qualifier'], '$LATEST')
        self.assertEqual(out['lambda_invocation_metrics']['data'][0]['sum'], 5)
        self.assertFalse(out['purge_alarms']['current'][0]['actions_enabled'])
        self.assertEqual(out['log_retention']['current_missing_count'], 1)
        self.assertIn('AccessDeniedException', json.dumps(out))
        self.assertNotIn(noise, json.dumps(out))
        self.assertNotIn(names['data'], json.dumps(out))
        self.assertNotIn(('lambda', 'get-function'), calls)


if __name__ == '__main__':
    unittest.main()
