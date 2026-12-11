import sys, unittest
from pathlib import Path
from datetime import date
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from operations_report import due_status,gate_blockers,read_rows,ROOT
class TestOperations(unittest.TestCase):
    def test_fixed_90(self):
        r=dict(applicability='Applicable',mode='fixed',next_fixed_due_date='2027-02-22')
        self.assertEqual(due_status(r,date(2026,12,4))[0],'DUE WITHIN 90 DAYS')
    def test_fixed_60(self):
        r=dict(applicability='Applicable',mode='fixed',next_fixed_due_date='2027-01-20')
        self.assertEqual(due_status(r,date(2026,12,4))[0],'DUE WITHIN 60 DAYS')
    def test_unconfirmed(self):
        self.assertEqual(due_status(dict(applicability='Unconfirmed'),date(2026,12,4))[0],'CONFIRM APPLICABILITY')
    def test_invalid_date(self):
        self.assertEqual(due_status(dict(applicability='Applicable',mode='fixed',next_fixed_due_date='bad'),date(2026,12,4))[0],'INVALID REGISTER ROW')
    def test_empty_gate(self): self.assertTrue(gate_blockers([],'v1',['G01']))
    def test_unverified_gate(self): self.assertTrue(gate_blockers([dict(id='G01',candidate_version='v1',status='Pass')],'v1',['G01']))
    def test_complete_gate(self):
        r=dict(id='G01',candidate_version='v1',status='Pass',evidence_id='E1',reviewed_by='Reviewer')
        self.assertEqual(gate_blockers([r],'v1',['G01']),[])
        self.assertTrue(gate_blockers([r],'v2',['G01']))
        self.assertTrue(gate_blockers([r,r],'v1',['G01']))
        self.assertTrue(gate_blockers([dict(r,status='Not applicable')],'v1',['G01']))
    def test_registers(self):
        r=read_rows(ROOT/'operations/working/maintenance-register.csv')
        self.assertEqual(len(r),24); self.assertEqual(len(set(x['id'] for x in r)),24)
        self.assertTrue(all(x['applicability']=='Unconfirmed' for x in r))
        self.assertEqual(len(read_rows(ROOT/'operations/templates/release-gate.csv')),15)
