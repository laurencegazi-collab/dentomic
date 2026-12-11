from pathlib import Path
import sys
from types import SimpleNamespace
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from dentomic_monitor_signals import (COMMON_FAILURES, NIGHTLY_FAILURES, public_availability,
                                     purge_outcome, reconcile_purge_window)


class MonitorSignalTests(unittest.TestCase):
    def test_delivery_is_not_completion_and_missing_metrics_are_not_zero(self):
        for signals, expected in [
            ((1, 0, 0), 'delivered_without_completion'),
            ((None, 0, 0), 'unobserved'),
            ((0, 0, 0), 'delivery_missing'),
            ((1, 1, 1), 'failed'),
            ((1, 1, 0), 'completed'),
            ((2, 2, 0), 'unexpected_counts'),
        ]:
            self.assertEqual(reconcile_purge_window(*signals, window_closed=True), expected)

    def test_synthetic_purge_outcomes_never_count_dry_runs_as_success(self):
        counts = dict.fromkeys(COMMON_FAILURES + NIGHTLY_FAILURES, 0)
        counts.update(dryRun=False, supplierOnly=False, supplierCleanupComplete=True)
        self.assertEqual(purge_outcome(counts)['succeeded'], 1)
        self.assertEqual(purge_outcome({**counts, 'tombstonesFailed': 1})['failed'], 1)
        self.assertIsNone(purge_outcome({**counts, 'dryRun': True}))

    def test_availability_uses_one_fixed_head_and_never_reads_body(self):
        calls = []

        class Connection:
            def request(self, method, path, **kwargs):
                calls.append((method, path))

            def getresponse(self):
                return SimpleNamespace(status=302)

            def close(self):
                calls.append('closed')

        self.assertEqual(public_availability(lambda *args, **kwargs: Connection()),
                         {'transport_ok': 1, 'available': 1, 'http_status_class': 3})
        self.assertEqual(calls, [('HEAD', '/'), 'closed'])
