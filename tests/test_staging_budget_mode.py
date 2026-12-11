import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import bootstrap_dentomic_staging_management as management
import staging_management_reconcile as reconcile


class StagingBudgetModeTests(unittest.TestCase):
    def test_management_payer_read_does_not_treat_missing_or_zero_as_settled(self):
        with patch.object(reconcile, 'call', side_effect=[
            {'days': [], 'more': False},
            {'days': [{'estimate': True, 'amount': '0', 'unit': 'USD'}], 'more': False},
            {'days': [{'estimate': False, 'amount': '0.11', 'unit': 'USD'}], 'more': False},
        ]) as call:
            self.assertIsNone(reconcile.payer_snapshot()['staging_usd'])
            self.assertFalse(reconcile.payer_snapshot()['staging_day_complete'])
            reported = reconcile.payer_snapshot()
            self.assertEqual(reported['gross_planning_gbp'], '0.11')
            self.assertFalse(reported['unreported_pending_verified'])
            self.assertTrue(all('--no-paginate' in item.args for item in call.call_args_list))
            self.assertTrue(all('718376253441' in ' '.join(item.args) for item in call.call_args_list))

    def test_null_threshold_type_is_omitted_without_passing_verification(self):
        live = {'NotificationType': 'ACTUAL', 'ComparisonOperator': 'GREATER_THAN',
                'Threshold': 50, 'ThresholdType': None}
        budget = {'BudgetName': management.BUDGET, 'BudgetType': 'COST', 'TimeUnit': 'MONTHLY',
                  'BudgetLimit': {'Amount': '2.00', 'Unit': 'USD'},
                  'TimePeriod': {'Start': '2026-12-01T00:00:00Z', 'End': '2027-01-01T00:00:00Z'},
                  'CostFilters': {}, 'CostTypes': {}}
        data = {'Budget': budget, 'NotificationsWithSubscribers': [
            {'Notification': dict(live, ThresholdType='PERCENTAGE')}]}
        with patch.object(management, 'call', side_effect=[
            budget, [live], [{'type': 'EMAIL', 'approved': True}]
        ]) as call:
            with self.assertRaisesRegex(ValueError, 'threshold type absent'):
                management.configure_budget(data, False)
            args = call.call_args.args
            self.assertNotIn('ThresholdType', json.loads(args[args.index('--notification') + 1]))
            self.assertNotIn('Address:Address', args[-1])

    def test_budget_only_does_not_touch_verified_identity(self):
        with tempfile.TemporaryDirectory() as temp:
            output = Path(temp) / 'evidence.json'
            ledger = Path(temp) / 'ledger.csv'
            ledger.write_text(
                'charge_id,supplier,batch,status,gbp_including_vat,evidence\n'
                'AWS-B02,AWS,B02,committed,12.00,invoice-review\n', encoding='utf-8')
            args = ['bootstrap', '--budget-only', '--apply', '--scps', 'p-fixture-one', 'p-fixture-two',
                    '--ledger', str(ledger), '--reservation-id', 'AWS-B02',
                    '--usd-per-gbp', '1.25', '--vat', '.20', '--reconciled-evidence', 'invoice-review',
                    '--budget-input', 'fixture.json', '--output', str(output)]
            with (patch.object(sys, 'argv', args),
                  patch.object(management, 'call', return_value=management.MANAGEMENT),
                  patch.object(management, 'verify_scps', return_value=[{}, {}]),
                  patch.object(management, 'budget_input', return_value={'Budget': {'BudgetLimit': {'Amount': '12.50'}}}),
                  patch.object(management, 'configure_budget', return_value=True) as budget,
                  patch.object(management, 'identity_center') as identity):
                self.assertEqual(management.main(), 0)
                identity.assert_not_called()
                budget.assert_called_once()
            evidence = json.loads(output.read_bytes())
            self.assertTrue(evidence['budget_and_destinations_verified'])
            self.assertFalse(evidence['paid_testing_enabled'])
