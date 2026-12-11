import hashlib
import json
import sys
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from blocker_maintenance import commands
from prepare_operational_change import prepare, scoped_prepare


class BlockerMaintenanceTests(unittest.TestCase):
    def test_monthly_keeps_cloud_tools_out_of_dispatch(self):
        names = [Path(cmd[2]).name for cmd in commands('monthly', date(2026, 12, 4))]
        self.assertEqual(names, ['launch_management_report.py', 'recurring_report.py',
                                 'operations_report.py', 'policy_report.py'])

    def test_generated_plan_keeps_explicit_rollback_and_hold_review(self):
        config = {'region': 'eu-west-2', 'purge_alarm': {'name': 'fixture-purge', 'prior_actions_enabled': False},
                  'log_groups': [{'name': '/fictional/fixture', 'prior_days': None,
                                  'proposed_days': 30, 'hold_reviewed': True}]}
        result = prepare(config)
        self.assertEqual([x[1] for x in result['rollback']], ['disable-alarm-actions', 'delete-retention-policy'])
        self.assertIn('cannot restore', result['warning'])
        config['log_groups'][0]['hold_reviewed'] = False
        with self.assertRaises(ValueError):
            prepare(config)

    def test_scoped_plan_rejects_stale_or_unclassified_targets(self):
        alarm = 'fictional-alarm'
        group = '/fictional/allowed'
        ref = lambda name: hashlib.sha256(name.encode()).hexdigest()[:16]
        config = {'region': 'eu-west-2', 'purge_alarm': {
            'name': alarm, 'prior_actions_enabled': False, 'recipient_privately_verified': True},
            'log_groups': [{'name': group, 'prior_days': None, 'proposed_days': 30,
                            'owner_class_confirmed': True, 'hold_reviewed': True}]}
        snapshot = {'schema': 'dentomic-cloudshell-evidence-v1', 'account': '797205944334',
                    'region': 'eu-west-2', 'identity_verified': True, 'finished_utc': '2026-12-04T12:00:00Z',
                    'purge_alarms': {'current': [{'alarm_ref': ref(alarm), 'actions_enabled': False,
                                                'actions': {'alarm': [{'ref': 'topic', 'service': 'sns'}]}}]},
                    'log_retention': {'without_retention': [{'log_group_ref': ref(group)}]}}
        raw = json.dumps(snapshot).encode()
        digest = hashlib.sha256(raw).hexdigest()
        with patch.multiple('prepare_operational_change', ALARM_REF=ref(alarm), TOPIC_REF='topic',
                            RETENTION_REFS={ref(group)}):
            result = scoped_prepare(config, raw, digest, date(2026, 12, 4))
            self.assertEqual(len(result['rollback']), 2)
            with self.assertRaises(ValueError):
                scoped_prepare(config, raw, digest, date(2026, 12, 5))
            config['log_groups'][0]['name'] = '/fictional/unclassified'
            with self.assertRaises(ValueError):
                scoped_prepare(config, raw, digest, date(2026, 12, 4))
