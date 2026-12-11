import sys
import unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))

import aws_configuration as audit
from aws_drift_report import compare


class ConfigurationTests(unittest.TestCase):
    def identity(self, role=audit.ROLE + '_1234567890abcdef', account=audit.ACCOUNT):
        return 'observed', '', {
            'Account': account,
            'Arn': f'arn:aws:sts::{account}:assumed-role/{role}/fictional-session',
        }

    def test_account_or_role_mismatch_stops_before_inventory(self):
        for identity in (self.identity(role='OtherRole'), self.identity(account='000000000000')):
            commands = []

            def runner(args, region):
                commands.append((args, region))
                return identity

            with self.assertRaises(PermissionError):
                audit.configuration(runner)
            self.assertEqual(commands, [(['sts', 'get-caller-identity'], audit.PRIMARY)])

    def test_projects_outputs_continues_after_denial_and_tracks_destinations(self):
        calls = []
        destination = 'arn:aws:bedrock:eu-west-1::foundation-model/example'

        def runner(args, region):
            calls.append((args, region))
            modes = {
                'get-caller-identity': self.identity(),
                'list-inference-profiles': ('observed', '', [{'Profile': 'eu.example.model', 'State': 'ACTIVE'}]),
                'get-inference-profile': ('observed', '', {'Models': [{'Destination': destination}]}),
                'describe-log-groups': ('observed', '', [{'Name': '/aws/lambda/fictional-group'}]),
                'describe-subscription-filters': ('inaccessible', 'permission not included', None),
            }
            return modes.get(args[1], ('observed', '', []))

        report = audit.configuration(runner, ['eu.example.model'])
        self.assertNotIn('fictional-group', str(report))
        self.assertNotIn(destination, str(report))
        self.assertEqual(report['declared_bedrock_destinations'], ['eu-west-1'])
        self.assertIn('inaccessible', [r['status'] for r in report['checks']])
        self.assertIn('cloudwatch:DescribeAlarms', [r['permission'] for r in report['checks']])
        self.assertIn('eu-west-1', [region for _, region in calls])

    def test_classifies_errors_without_reproducing_details(self):
        self.assertEqual(audit.classify_error('An error occurred (AccessDeniedException) when calling X: '
                                             'explicit deny in a service control policy: fictional-secret'),
                         ('inaccessible', 'AccessDeniedException: explicit SCP deny'))
        self.assertEqual(audit.classify_error('An error occurred (UnrecognizedClientException) when calling X: hidden'),
                         ('unavailable', 'UnrecognizedClientException: region or temporary session unavailable'))
        self.assertEqual(audit.classify_error('An error occurred (NoSuchLifecycleConfiguration) when calling X: hidden'),
                         ('absent', 'NoSuchLifecycleConfiguration'))

    def test_drift_and_denied_checks_have_distinct_results(self):
        reference = {'command': ['s3api', 'get-bucket-versioning'], 'region': 'eu-west-2', 'resource': 'example'}
        baseline = {'checks': [{**reference, 'status': 'observed', 'configuration': {'State': 'Enabled'}}]}
        now = {'utc': '2026-12-04T12:00:00+00:00', 'checks': [
            {**reference, 'status': 'observed', 'configuration': {'State': 'Suspended'}},
        ]}
        self.assertEqual(list(compare(now, baseline, date(2026, 12, 4), 7))[0][1], 'failed: drift')
        now['checks'][0]['status'] = 'inaccessible'
        self.assertEqual(list(compare(now, baseline, date(2026, 12, 4), 7))[0][1], 'inaccessible')
        now['checks'] = []
        self.assertEqual(list(compare(now, baseline, date(2026, 12, 4), 7))[0][1], 'overdue: baseline check missing')
