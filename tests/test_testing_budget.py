import csv
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from testing_budget import FIELDS, allowance, aws_budget, reserve
from staging_admission import LIMITS, request_limits


class TestingBudgetTests(unittest.TestCase):
    def test_reservations_count_across_suppliers_without_double_counting(self):
        with tempfile.TemporaryDirectory() as folder:
            ledger = Path(folder) / 'ledger.csv'
            ledger.write_text(','.join(FIELDS) + '\n', encoding='utf-8')
            reserve(ledger, 'first', 'AWS', 'B02', Decimal('20.00'), 'quote-1')
            reserve(ledger, 'second', 'Browser', 'B03', Decimal('10.00'), 'quote-2')
            self.assertEqual(allowance(ledger, Decimal('6.00'))[0], 'DENY_NEW_TESTING')
            with ledger.open('a', encoding='utf-8', newline='') as handle:
                csv.writer(handle).writerows([
                    ['first', 'AWS', 'B02', 'actual', '22.00', 'invoice-1'],
                    ['second', 'Browser', 'B03', 'estimated', '13.00', 'usage-2'],
                ])
            self.assertEqual(allowance(ledger, Decimal('0')), ('STOP_AND_TEARDOWN', Decimal('35.00')))

    def test_budget_is_staging_only_and_converts_the_inclusive_limit(self):
        start = datetime(2026, 12, 4, 9, tzinfo=timezone.utc)
        end = datetime(2026, 12, 5, 9, tzinfo=timezone.utc)
        args = (Decimal('12'), Decimal('1.25'), Decimal('.20'), start, end)
        data = aws_budget('718376253441', *args)
        self.assertEqual(data['Budget']['CostFilters']['LinkedAccount'], ['718376253441'])
        self.assertEqual(data['Budget']['BudgetLimit'], {'Amount': '12.50', 'Unit': 'USD'})
        self.assertEqual(len(data['NotificationsWithSubscribers']), 4)
        for account in ('797205944334', '110106167909'):
            with self.assertRaises(ValueError):
                aws_budget(account, *args)

    def test_staging_limits_reject_production_expiry_and_exhaustion(self):
        now = datetime(2026, 12, 4, 10, tzinfo=timezone.utc)
        config = {'account': '718376253441', 'start': '2026-12-04T09:00:00+00:00',
                  'expires': '2026-12-05T09:00:00+00:00', 'lambda_concurrency': 1, 'api_rate': 1,
                  'api_burst': 2, 'provider_mode': 'fixture', 'teardown_verified': True,
                  'linked_budget_verified': True, 'reservation_id': 'fixture'}
        usage = dict.fromkeys(LIMITS, 0)
        workload = {'lambda_gb_seconds': '2.5', 'input_tokens': 4000, 'audio_seconds': 120}
        self.assertEqual(request_limits(config, now, usage, workload)['requests'], 1)
        for override in ({'account': '797205944334'}, {'expires': '2026-12-04T09:30:00+00:00'},
                         {'linked_budget_verified': False}, {'teardown_verified': 'yes'},
                         {'lambda_concurrency': True}, {'account': '110106167909'}):
            with self.assertRaises(ValueError):
                request_limits({**config, **override}, now, usage, workload)
        with self.assertRaises(ValueError):
            request_limits(config, now, {**usage, 'requests': 2000}, workload)
        with self.assertRaises(ValueError):
            request_limits(config, now, usage, {**workload, 'audio_seconds': 121})
