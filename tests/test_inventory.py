import sys, unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from aws_inventory import collect, CHECKS

class Tests(unittest.TestCase):
    def test_account_mismatch_stops(self):
        calls=[]
        def runner(args,*rest):
            calls.append(args); return {'status':'observed','data':{'Account':'000000000000'}}
        with self.assertRaises(PermissionError): collect('test','111111111111','eu-west-2',runner)
        self.assertEqual(len(calls),1)
    def test_region_stops(self):
        with self.assertRaises(ValueError): collect('test','111111111111','us-east-1',lambda *x: self.fail('Unexpected AWS call'))
    def test_metadata_only_and_denied(self):
        calls=[]
        def runner(args,*rest):
            calls.append(args)
            if args[0]=='sts': return {'status':'observed','data':{'Account':'111111111111','Arn':'arn:aws:sts::111111111111:assumed-role/test/session'}}
            return {'status':'unavailable','returncode':254}
        r=collect('test','111111111111','eu-west-2',runner)
        self.assertEqual(calls[1:],list(CHECKS.values())); self.assertTrue(all(v['status']=='unavailable' for v in r['checks'].values()))
    def test_root_stops(self):
        with self.assertRaises(PermissionError): collect('test','111111111111','eu-west-2',lambda *x:{'status':'observed','data':{'Account':'111111111111','Arn':'arn:aws:iam::111111111111:root'}})
if __name__=='__main__': unittest.main()
