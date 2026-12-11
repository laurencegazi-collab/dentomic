import sys, unittest
from pathlib import Path
from datetime import date
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from recurring_report import assess,add_months
class TestRecurring(unittest.TestCase):
    def test_month_end(self): self.assertEqual(add_months(date(2026,1,31),1),date(2026,2,28))
    def test_fixed(self): self.assertEqual(assess(dict(applicability='Applicable',mode='fixed',next_fixed_due_date='2026-12-01'),date(2026,12,4))[0],'OVERDUE')
    def test_unknown(self): self.assertEqual(assess(dict(applicability='Unconfirmed'),date(2026,12,4))[0],'CONFIRM APPLICABILITY')
    def test_missing_evidence(self): self.assertEqual(assess(dict(applicability='Applicable',mode='days',last_completed_date='2026-12-01',last_evidence_id=''),date(2026,12,4))[0],'BASELINE CHECK REQUIRED')
