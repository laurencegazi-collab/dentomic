import json
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import aws_configuration as audit
from aws_launch_checks import collect


class LaunchChecksTests(unittest.TestCase):
    def test_collect_projects_approved_metadata_and_keeps_failures(self):
        def runner(args, region):
            self.assertEqual(region, audit.PRIMARY)
            service, operation = args[:2]
            if operation == 'get-caller-identity':
                return 'observed', '', {
                    'Account': audit.ACCOUNT,
                    'Arn': f'arn:aws:sts::{audit.ACCOUNT}:assumed-role/{audit.ROLE}/fixture',
                }
            if operation == 'list-stacks':
                return 'observed', '', [{'Id': 'fictional-stack'}]
            if operation == 'list-stack-resources':
                return 'observed', '', [
                    {'Type': 'AWS::ApiGatewayV2::Api', 'Name': 'API', 'Id': 'fixture-api'},
                    {'Type': 'AWS::Cognito::UserPool', 'Name': 'Pool', 'Id': 'fixture-pool'},
                    {'Type': 'AWS::SNS::Topic', 'Name': 'Topic', 'Id': 'fixture-topic'},
                ]
            if operation == 'get-routes':
                return 'observed', '', [{'Authorization': 'JWT', 'HasAuthorizer': True}]
            if operation == 'describe-user-pool':
                return 'inaccessible', 'Permission missing', None
            if service == 'sns':
                return 'observed', '', {'Confirmed': '0', 'Pending': '1', 'KmsConfigured': True}
            self.fail(f'Unexpected operation {service} {operation}')

        report = collect(runner)
        safe = json.dumps(report)
        self.assertNotIn('fixture-pool', safe)
        self.assertNotIn('fixture-topic', safe)
        self.assertIn('"authorization_counts": {"JWT": 1}', safe)
        self.assertIn('"inaccessible"', safe)
        self.assertIn('"Pending": 1', safe)
