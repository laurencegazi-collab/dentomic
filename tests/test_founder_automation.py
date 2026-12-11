from datetime import date, timedelta
import hashlib
from pathlib import Path
import sys
import tempfile
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from assurance_schedule import freshness, reminder_windows
from aws_retention_classification import purpose
from release_candidate_check import inspect


class FounderAutomationTest(unittest.TestCase):
    def test_unverified_heartbeat_and_notice_windows(self):
        today=date(2026,12,4)
        self.assertEqual(freshness(None,today,1),'NOT RECORDED')
        self.assertEqual(freshness(today-timedelta(days=2),today,1),'STALE')
        self.assertEqual(reminder_windows(today+timedelta(days=90),today),'WITHIN 90 DAYS')
        self.assertEqual(reminder_windows(today+timedelta(days=60),today),'WITHIN 60 DAYS')
        self.assertEqual(reminder_windows(today+timedelta(days=30),today),'WITHIN 30 DAYS')

    def test_waitlist_is_not_classed_as_patient_storage(self):
        self.assertIn('owner confirmation',purpose('fictional-waitlist','table'))
        self.assertEqual(purpose('fictional-unknown','table'),'unclassified table')

    def test_hash_pass_do_not_bypass_placeholder_check(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder=Path(tmp)
            raw=b'export const token = "DENTOMIC_REPLACE_FIXTURE";'
            (folder/'fixture.js').write_bytes(raw)
            findings=inspect(folder,{'fixture.js':hashlib.sha256(raw).hexdigest()})
            self.assertEqual(findings,[('fixture.js','placeholder or possible credential material')])
