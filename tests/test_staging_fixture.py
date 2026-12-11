from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import sqlite3
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
import json

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from build_staging_fixture import ACCOUNT, REGION, RUNTIME, execution_policy, runtime_policy, template
from staging_admission import initialise_usage, reserve_usage
import prepare_staging_fixture_live as live
from staging_smoke_controls import controls
import run_staging_fixture_smoke as smoke


class StagingFixtureTests(unittest.TestCase):
    def test_smoke_requires_concurrency_headroom_before_deployment(self):
        with patch.object(smoke.aws, 'call', side_effect=[10, 100, 101]):
            for _ in range(2):
                with self.assertRaisesRegex(ValueError, '101 unreserved'):
                    smoke.verify_concurrency_capacity()
            self.assertEqual(smoke.verify_concurrency_capacity(), 101)

    def test_replacement_stops_before_mutation_if_original_not_deleted(self):
        with patch.object(smoke, 'stack_status', return_value='ROLLBACK_COMPLETE'), patch.object(smoke.aws, 'call') as aws:
            with self.assertRaisesRegex(ValueError, 'Original fixture stack not deleted'):
                smoke.prepare_replacement({}, lambda: None)
        aws.assert_not_called()

    def test_ec2_child_create_checks_parent_and_request_tags_separately(self):
        rules = execution_policy()['Statement']
        for action, child in [('ec2:CreateSubnet', 'subnet'), ('ec2:CreateSecurityGroup', 'security-group')]:
            parent, = [r for r in rules if isinstance(r['Action'], list) and action in r['Action']]
            create, = [r for r in rules if r['Action'] == action]
            self.assertTrue(parent['Resource'].endswith(':vpc/*'))
            self.assertEqual(parent['Condition']['StringEquals']['ec2:ResourceTag/DentomicScope'], 'DentomicStaging')
            self.assertTrue(create['Resource'].endswith(f':{child}/*'))
            self.assertEqual(create['Condition']['StringEquals']['aws:RequestTag/DentomicScope'], 'DentomicStaging')

    def test_smoke_cleanup_fails_if_any_fixture_resource_remains(self):
        with patch.object(smoke.aws, 'call', side_effect=[None, None, 1, 0]):
            with self.assertRaisesRegex(ValueError, 'resources remain'):
                smoke.verify_removed()
        with patch.object(smoke.aws, 'call', side_effect=[None, None, 0, 0]):
            smoke.verify_removed()

    def test_smoke_role_only_invokes_exact_function_in_short_window(self):
        expiry = datetime(2026, 12, 5, 19, 22, 14, tzinfo=timezone.utc)
        at = expiry - timedelta(minutes=10)
        config = controls(at, expiry)
        statement, = config['permissions']['Statement']
        self.assertEqual(statement['Action'], 'lambda:InvokeFunction')
        self.assertEqual(statement['Resource'], config['schedule']['Target']['Arn'])
        self.assertTrue(statement['Resource'].endswith(':function:DentomicStagingFixture'))
        self.assertEqual(config['schedule']['Target']['RetryPolicy']['MaximumRetryAttempts'], 0)
        self.assertEqual(config['lambda_async']['MaximumRetryAttempts'], 0)
        self.assertEqual(config['schedule']['ActionAfterCompletion'], 'DELETE')
        self.assertEqual(statement['Condition']['DateLessThan']['aws:CurrentTime'],
                         (at + timedelta(minutes=3)).isoformat())
        with self.assertRaises(ValueError):
            controls(expiry, expiry)

    def test_scheduler_trust_and_target_match_reviewed_account_and_group(self):
        at = datetime(2026, 12, 5, 21, 0, tzinfo=timezone.utc)
        config = controls(at, at + timedelta(minutes=20))
        self.assertEqual(config['trust'], smoke.aws.expiry_trust())
        self.assertEqual(config['trust']['Statement'][0], {
            'Effect': 'Allow', 'Principal': {'Service': 'scheduler.amazonaws.com'},
            'Action': 'sts:AssumeRole', 'Condition': {'StringEquals': {
                'aws:SourceAccount': ACCOUNT,
                'aws:SourceArn': f'arn:aws:scheduler:{REGION}:{ACCOUNT}:schedule-group/DentomicStagingExpiry',
            }},
        })
        self.assertEqual(config['schedule']['Target']['RoleArn'],
                         f'arn:aws:iam::{ACCOUNT}:role/{smoke.ROLE}')

    def test_disabled_schedule_retries_only_role_assumption_using_same_token(self):
        at = datetime(2026, 12, 5, 21, 0, tzinfo=timezone.utc)
        schedule = controls(at, at + timedelta(minutes=20))['schedule']
        denied = ValueError('scheduler create-schedule: ValidationException (execution role assumption rejected)')
        with patch.object(smoke.time, 'sleep') as wait, patch.object(
            smoke.aws, 'call', side_effect=[denied, {}, {**schedule, 'State': 'DISABLED'}],
        ) as call:
            smoke.create_disabled_smoke_schedule(schedule)
        requests = [json.loads(item.args[-1]) for item in call.call_args_list[:2]]
        self.assertEqual(requests[0], requests[1])
        self.assertEqual(requests[0]['State'], 'DISABLED')
        self.assertEqual(len(requests[0]['ClientToken']), 64)
        wait.assert_called_once_with(10)
        with patch.object(smoke.aws, 'call', side_effect=ValueError('AccessDenied')) as call:
            with self.assertRaisesRegex(ValueError, 'AccessDenied'):
                smoke.create_disabled_smoke_schedule(schedule)
            call.assert_called_once()

    def test_role_rejection_prevents_deploy_and_cleans_prepared_stack(self):
        moment = datetime(2026, 12, 5, 21, 0, tzinfo=timezone.utc)
        with TemporaryDirectory() as folder:
            evidence = Path(folder) / 'smoke.json'
            with (
                patch.object(sys, 'argv', ['runner', '--replace', '--scp-receipt', 'receipt.json',
                                          '--output', str(evidence), '--attempt-marker', str(Path(folder) / 'lock')]),
                patch.object(smoke, 'now', return_value=moment),
                patch.object(smoke.aws, 'verify_identity'),
                patch.object(smoke, 'financial_and_policy_preflight', return_value='2.86'),
                patch.object(smoke, 'verify_concurrency_capacity', return_value=1000),
                patch.object(smoke, 'prepare_replacement', return_value=moment + timedelta(hours=2)),
                patch.object(smoke, 'inspect_change', return_value=[]),
                patch.object(smoke, 'configure_execution_role', return_value=True),
                patch.object(smoke.aws, 'ensure_role', return_value=True),
                patch.object(smoke.aws, 'arm_expiry', return_value=True),
                patch.object(smoke.aws, 'check_network', return_value={}),
                patch.object(smoke.aws, 'call', return_value=None) as aws,
                patch.object(smoke, 'stack_status', return_value='REVIEW_IN_PROGRESS'),
                patch.object(smoke, 'wait_for_stack'),
                patch.object(smoke, 'verify_removed'),
                patch('builtins.input', return_value='RUN-FICTIONAL-SMOKE'),
                patch.object(smoke, 'create_disabled_smoke_schedule',
                             side_effect=ValueError('execution role assumption rejected')),
                self.assertRaisesRegex(SystemExit, 'incomplete'),
            ):
                smoke.main()
            operations = [entry.args[1] for entry in aws.call_args_list]
            self.assertNotIn('execute-change-set', operations)
            self.assertNotIn('update-schedule', operations)
            self.assertIn('delete-stack', operations)
            report = json.loads(evidence.read_bytes())
            self.assertTrue(report['automatic_fallback_schedule_removed_after_cleanup'])
            self.assertTrue(report['smoke_executor_removed'])
            self.assertFalse(report['smoke_passed'])

    def test_operator_does_not_replace_unexpected_execution_policy(self):
        role = {'Arn': live.staging.ROLE_ARN,
                'AssumeRolePolicyDocument': live.staging.trust('cloudformation.amazonaws.com')}
        with patch.object(live.staging, 'call', side_effect=[
            {'Role': role}, {'AttachedPolicies': []}, {'PolicyNames': ['DentomicBootstrap']},
            {'PolicyDocument': {'unexpected': True}}
        ]) as call:
            with self.assertRaisesRegex(ValueError, 'policy differs'):
                live.configure_execution_role(True)
        self.assertFalse(any(entry.args[1] == 'put-role-policy' for entry in call.call_args_list))

    def test_usage_reservation_is_atomic_and_cannot_reopen_expired_window(self):
        now = datetime(2026, 12, 4, tzinfo=timezone.utc)
        expiry = now + timedelta(hours=24)
        config = {'account': ACCOUNT, 'start': now.isoformat(), 'expires': expiry.isoformat(),
                  'reservation_id': 'fictional-test', 'lambda_concurrency': 1, 'api_rate': 1,
                  'api_burst': 2, 'provider_mode': 'fixture', 'teardown_verified': True,
                  'linked_budget_verified': True}
        with TemporaryDirectory() as folder:
            path = Path(folder) / 'usage.db'
            workload = {'lambda_gb_seconds': 2.5, 'records': 100}
            with self.assertRaises(sqlite3.OperationalError):
                reserve_usage(path, config, workload, clock=lambda: now)
            initialise_usage(path)
            with self.assertRaises(FileExistsError):
                initialise_usage(path)

            def attempt(_):
                try:
                    reserve_usage(path, config, workload, clock=lambda: now)
                except ValueError:
                    return False
                return True

            with ThreadPoolExecutor(max_workers=4) as pool:
                self.assertEqual(sum(pool.map(attempt, range(4))), 2)
            with self.assertRaisesRegex(ValueError, 'outside the approved window'):
                reserve_usage(path, config, workload, clock=lambda: expiry)
            with self.assertRaisesRegex(ValueError, 'different staging window'):
                reserve_usage(path, dict(config, reservation_id='other'), workload, clock=lambda: now)

    def test_resources_and_roles_are_bounded(self):
        stack = template()
        checks = stack['Conditions']['StagingOnly']['Fn::And']
        self.assertEqual([check['Fn::Equals'][1] for check in checks], [ACCOUNT, REGION])
        self.assertTrue(all(row['Condition'] == 'StagingOnly' for row in stack['Resources'].values()))
        self.assertEqual({row['Type'] for row in stack['Resources'].values()},
                         {'AWS::EC2::VPC', 'AWS::EC2::Subnet', 'AWS::EC2::SecurityGroup',
                          'AWS::Lambda::Function', 'AWS::S3::Bucket', 'AWS::DynamoDB::Table'})
        fn = stack['Resources']['Fixture']['Properties']
        self.assertEqual((fn['Role'], fn['ReservedConcurrentExecutions'], fn['MemorySize'], fn['Timeout']),
                         (RUNTIME, 1, 512, 5))
        self.assertFalse(stack['Resources']['FixtureSubnet']['Properties']['MapPublicIpOnLaunch'])
        self.assertTrue(all(stack['Resources']['FixtureBucket']['Properties']['PublicAccessBlockConfiguration'].values()))
        cloudformation = execution_policy()['Statement']
        passed = [x for x in cloudformation if x['Action'] == 'iam:PassRole']
        self.assertEqual(len(passed), 1)
        self.assertEqual(passed[0]['Resource'], RUNTIME)
        self.assertNotRegex(str(cloudformation), r'bedrock:|iam:CreateRole|s3:GetObject|dynamodb:Scan|lambda:Invoke')
        self.assertEqual(runtime_policy()['Statement'][1]['Effect'], 'Deny')

    def test_actual_inline_handler_blocks_expiry_and_non_fixture_payloads(self):
        scope = {}
        code = template()['Resources']['Fixture']['Properties']['Code']['ZipFile']
        exec(compile(code, 'fixture-inline', 'exec'), scope)
        handler = scope['handler']
        with patch.dict('os.environ', {'FIXTURE_EXPIRY_EPOCH': '100'}), patch('time.time', return_value=99):
            self.assertTrue(handler({'input_tokens': 4000, 'output_tokens': 1000, 'audio_seconds': 120}, None)['allowed'])
            self.assertFalse(handler({'audio_seconds': 121}, None)['allowed'])
            self.assertFalse(handler({'input_tokens': True}, None)['allowed'])
            self.assertFalse(handler({'url': 'https://example.invalid'}, None)['allowed'])
        with patch.dict('os.environ', {'FIXTURE_EXPIRY_EPOCH': '100'}), patch('time.time', return_value=100):
            self.assertEqual(handler({}, None)['status'], 'expired')
