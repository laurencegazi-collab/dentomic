import importlib.util
from datetime import datetime, timezone, timedelta
from pathlib import Path
import unittest

path=Path(__file__).resolve().parents[1]/'operations/working/integrated-staging/bind_cleanup_window.py'
spec=importlib.util.spec_from_file_location("staging_cleanup_window",path)
module=importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

class CleanupWindowTest(unittest.TestCase):
    def setUp(self):
        now=datetime(2026,12,8,20,0,tzinfo=timezone.utc)
        self.times=(now+timedelta(minutes=59), now+timedelta(hours=1), now+timedelta(hours=1,minutes=40))
        self.now=now
        self.deploy=self.doc("lambda:UpdateFunctionCode")
        self.cleanup=self.doc("lambda:DeleteFunction")

    def doc(self,action):
        return {"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":action,
            "Resource":"arn:aws:lambda:eu-west-2:718376253441:function:DentomicIntegratedStagingApp"}]}

    def test_cleanup_outlasts_scheduler_and_cannot_deploy(self):
        policy=module.bind(self.deploy,self.cleanup,*self.times,now=self.now)
        deployment,cleanup,hard_stop=policy["Statement"]
        self.assertEqual(deployment["Condition"]["DateLessThan"]["aws:CurrentTime"],"2026-12-08T20:59:00Z")
        self.assertEqual(cleanup["Condition"]["DateLessThan"]["aws:CurrentTime"],"2026-12-08T21:40:00Z")
        self.assertEqual(hard_stop["Condition"]["DateGreaterThanEquals"]["aws:CurrentTime"],"2026-12-08T21:40:00Z")
        self.assertEqual(cleanup["Action"],"lambda:DeleteFunction")

    def test_early_cleanup_expiry_or_mutating_cleanup_rejected(self):
        with self.assertRaises(ValueError):
            module.bind(self.deploy,self.cleanup,*self.times[:2],self.times[0],now=self.now)
        with self.assertRaises(ValueError):
            module.bind(self.deploy,self.deploy,*self.times,now=self.now)
        self.cleanup["Statement"][0]["Resource"]="*"
        with self.assertRaises(ValueError):
            module.bind(self.deploy,self.cleanup,*self.times,now=self.now)

if __name__=="__main__":
    unittest.main()
