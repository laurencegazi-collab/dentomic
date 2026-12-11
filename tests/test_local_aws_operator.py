import json
from datetime import datetime, timezone
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import bootstrap_dentomic_staging as bootstrap
import dentomic_aws_operator as operator


class LocalOperatorTests(unittest.TestCase):
    def test_quota_ticket_cannot_substitute_for_applied_capacity(self):
        accepted = [{'id': 'fictional', 'status': 'APPROVED', 'desired': 1001}]
        with patch.object(operator, 'call', side_effect=[
            {'total': 10, 'unreserved': 10, 'functions': 0}, {'value': 1001}, 1000, accepted
        ]):
            pending = operator.staging_quota_status()
        self.assertFalse(pending['fixture_capacity_verified'])
        self.assertFalse(pending['deployment_authorised'])
        with patch.object(operator, 'call', side_effect=[
            {'total': 1001, 'unreserved': 1001, 'functions': 0}, {'value': 1001}, 1000,
            ValueError('service-quotas request history: AccessDeniedException')
        ]):
            applied = operator.staging_quota_status()
        self.assertTrue(applied['fixture_capacity_verified'])
        self.assertFalse(applied['deployment_authorised'])
        self.assertEqual(applied['checks']['servicequotas:ListRequestedServiceQuotaChangeHistoryByQuota']['state'],
                         'denied')

    def test_restricted_sso_reauthenticates_once_then_reverifies_account(self):
        with (patch.object(operator, 'configure_local'),
              patch.object(bootstrap, 'LOCAL_ROLE', 'DentomicStagingExecution'),
              patch.object(bootstrap, 'LOCAL_CONFIG', 'fictional-config'),
              patch.object(operator, 'require_account', side_effect=[
                  bootstrap.SSOAuthenticationRequired('expired'), None]) as verify,
              patch.object(operator.subprocess, 'run', return_value=SimpleNamespace(returncode=0)) as login):
            operator.restricted_sso('dentomic-staging', operator.ACCOUNT, 'DentomicStagingExecution')
            self.assertEqual(verify.call_count, 2)
            self.assertEqual(login.call_count, 1)
            self.assertIn('dentomic-staging', login.call_args.args[0])
            self.assertEqual(login.call_args.kwargs['stdout'], operator.subprocess.DEVNULL)

    def test_staging_diagnostics_screens_reasons_and_collects_denials(self):
        stack = ('arn:aws:cloudformation:eu-west-2:718376253441:'
                 'stack/DentomicStaging/03788f30-f018-11f1-8fc6-021120e74c97')
        with patch.object(operator, 'call', side_effect=[
            [{'reason': 'see https://example.invalid/secret or fixture@example.invalid'}], [],
            [], ValueError('lambda get-function-configuration: AccessDeniedException'), None,
            ValueError('scheduler get-schedule: AccessDeniedException')
        ]):
            result = operator.staging_diagnostics(stack)
        self.assertEqual(result['missing_read_permissions'],
                         ['lambda:GetFunctionConfiguration', 'scheduler:GetSchedule'])
        reason = result['checks']['cloudformation:DescribeStackEvents']['data'][0]['reason']
        self.assertEqual(reason, 'see [URL omitted] or [address omitted]')

    def test_named_profile_pins_account_role_and_drops_ambient_credentials(self):
        response = {'account': '718376253441', 'arn': 'arn:aws:sts::718376253441:assumed-role/'
                    'AWSReservedSSO_DentomicStagingExecution_0123456789abcdef/fixture'}
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            config = root / '.aws/config'
            config.parent.mkdir()
            config.write_text('[profile stage]\nsso_session = shared\nsso_account_id = 718376253441\n'
                              'sso_role_name = DentomicStagingExecution\n[sso-session shared]\n'
                              'sso_region = eu-west-2\n', encoding='utf-8')
            with (patch.object(Path, 'home', return_value=root),
                  patch.multiple(bootstrap, LOCAL_PROFILE=None, LOCAL_CONFIG=None, LOCAL_ROLE=None),
                  patch.dict(bootstrap.os.environ, {'AWS_ACCESS_KEY_ID': 'fixture', 'AWS_PROFILE': 'other'}),
                  patch.object(bootstrap.subprocess, 'run', return_value=SimpleNamespace(
                      returncode=0, stdout=json.dumps(response), stderr='')) as run):
                with self.assertRaises(ValueError):
                    bootstrap.configure_local('stage', operator.MANAGEMENT)
                bootstrap.configure_local('stage', operator.ACCOUNT)
                bootstrap.require_account(operator.ACCOUNT)
                self.assertIn('--profile', run.call_args.args[0])
                self.assertIn('stage', run.call_args.args[0])
                self.assertNotIn('AWS_ACCESS_KEY_ID', run.call_args.kwargs['env'])
                self.assertNotIn('AWS_PROFILE', run.call_args.kwargs['env'])

    def test_cost_explorer_reserves_once_and_preserves_missing_costs(self):
        today = datetime(2026, 12, 4, 12, tzinfo=timezone.utc)
        with tempfile.TemporaryDirectory() as temp:
            ledger = Path(temp) / 'ledger.csv'
            ledger.write_text('charge_id,supplier,batch,status,gbp_including_vat,evidence\n', encoding='utf-8')
            with (patch.object(operator, 'LEDGER', ledger),
                  patch.object(operator, 'datetime', wraps=datetime) as clock,
                  patch.object(operator, 'call', return_value={'periods': [], 'more': True}) as call):
                clock.now.return_value = today
                result = operator.cost_snapshot()
                self.assertIsNone(result['usd'][operator.ACCOUNT])
                self.assertFalse(result['pending_charges_verified'])
                self.assertIn('--no-paginate', call.call_args.args)
                self.assertIn('pending', ledger.read_text())
                with self.assertRaises(ValueError):
                    operator.cost_snapshot()
                self.assertEqual(call.call_count, 1)

    def test_read_only_budget_review_does_not_query_cost_explorer(self):
        args = SimpleNamespace(mode='review', cost_snapshot=False, commitments=False)
        with (patch.object(operator, 'verify_scps', return_value=[]),
              patch.object(operator, 'call', return_value=None) as call):
            result = operator.payer(args)
        self.assertEqual(call.call_args.args[:2], ('budgets', 'describe-budget'))
        self.assertEqual(call.call_count, 1)
        self.assertFalse(result['pending_spend_and_topups_verified'])


if __name__ == '__main__':
    unittest.main()
