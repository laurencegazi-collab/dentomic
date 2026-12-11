import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from clinical_regression_report import report


def result(run, outcome='Pass'):
    return {'case':'F34','run_id':run,'outcome':outcome,'reviewer_ref':'fictional-reviewer','evidence_ref':'fake-evidence'}


class ClinicalReportTest(unittest.TestCase):
    def test_critical_failure_stays_visible_after_passes(self):
        view=report({'F34':3,'F35':1},[result('1','Critical fail'),result('2'),result('3')])
        self.assertEqual(view['critical'],['F34'])
        self.assertEqual(view['missing'],{'F35':1})

    def test_duplicate_run_cannot_satisfy_repeat_gate(self):
        with self.assertRaises(ValueError):
            report({'F34':2},[result('1'),result('1')])
