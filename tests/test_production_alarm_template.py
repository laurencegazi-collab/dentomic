import json
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from guard_production_alarm_template import BASELINE, guard


class ProductionAlarmGuardTests(unittest.TestCase):
    def setUp(self):
        self.baseline = json.loads(BASELINE.read_bytes())
        self.alarm = self.baseline['alarm_logical_id']
        self.props = dict(self.baseline['expected_properties'], ActionsEnabled=False,
                          AlarmActions=[self.baseline['topic_arn']])
        self.template = {'Resources': {
            self.alarm: {'Type': 'AWS::CloudWatch::Alarm', 'Properties': self.props},
            **{key: {'Type': 'AWS::Logs::LogGroup', 'Properties': {'RetentionInDays': days}}
               for key, days in self.baseline['production_retention_days'].items()},
        }}

    def test_changes_only_the_enablement_flag(self):
        new = guard(self.template, self.baseline, apply=True)
        self.assertFalse(self.props['ActionsEnabled'])
        self.assertEqual(new['Resources'][self.alarm]['Properties'], dict(self.props, ActionsEnabled=True))
        self.assertEqual(guard(new, self.baseline), new)

    def test_holds_missing_alarm_drift_and_wrong_topic(self):
        with self.assertRaises(KeyError):
            guard({'Resources': {}}, self.baseline, apply=True)
        for field, value in [('Threshold', 6), ('AlarmActions', ['other']), ('Dimensions', [{'Name': 'Other'}])]:
            with self.subTest(field=field), self.assertRaises(ValueError):
                template = {'Resources': {**self.template['Resources'], self.alarm: {
                    'Type': 'AWS::CloudWatch::Alarm', 'Properties': dict(self.props, **{field: value})}}}
                guard(template, self.baseline, apply=True)
