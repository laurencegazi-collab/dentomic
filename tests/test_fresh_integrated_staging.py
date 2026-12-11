import importlib.util
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import MagicMock

ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/"operations/working/integrated-staging"
sys.path.insert(0,str(SOURCE))
from fresh_staging_review import render
from fresh_worker_execution_policy import policy
from build_integrated_release_change import render as protected
from bind_cleanup_window import iso
from fresh_staging_frontends import neutralise,admin_bind,member_map
from bind_integrated_product_frontend import bind

class FreshStaging(unittest.TestCase):
    def setUp(self):
        self.now=datetime.now(timezone.utc).replace(microsecond=0)
        self.run="11111111-1111-4111-8111-111111111111"
        self.bucket="dentomic-integrated-assets-718376253441-11111111"
        self.host={"runId":self.run,"account":"718376253441","amplifyAppIds":["d1111111111111","d2222222222222"],
            "clinicalOrigin":"https://staging.d1111111111111.amplifyapp.com",
            "adminOrigin":"https://staging.d2222222222222.amplifyapp.com"}
        self.approval={"runId":self.run,"account":"718376253441","region":"eu-west-2",
            "prior_teardown_verified":True,"exposure_reconciled":True,"fresh_window_approved":True,
            "prior_teardown_evidence_sha256":"a"*64,
            "fictional_only":True,"reservation_reference":"REVIEW-FICTIONAL",
            "operator_until":iso(self.now+timedelta(hours=1)),
            "application_until":iso(self.now+timedelta(hours=1,minutes=10)),
            "teardown":iso(self.now+timedelta(hours=1,minutes=20)),
            "cleanup_until":iso(self.now+timedelta(hours=2))}
        self.base=MagicMock();self.base.read_bytes.return_value=b"mock base"
        self.worker=MagicMock();self.worker.read_bytes.return_value=b"mock worker"
        self.assets={"account":"718376253441","runId":self.run,"assetBucket":self.bucket,
            "versions":{"integrated/"+sha256(item.read_bytes()).hexdigest()+".zip":version
                for item,version in [(self.base,"fictional-a"),(self.worker,"fictional-b")]}}

    def base_template(self):
        return render(self.host,self.assets,self.approval,self.base,self.worker,self.now)

    def test_new_bindings_and_independent_deadlines(self):
        result=self.base_template()
        resources=result["template.json"]["Resources"]
        self.assertNotIn("Stage",resources)
        self.assertNotIn("ExpiryGroup",resources)
        self.assertEqual(resources["ExpirySchedule"]["DependsOn"],["Invoke"])
        self.assertEqual(resources["Cleanup"]["Properties"]["Environment"]["Variables"]["HOST_APPS"],
            "d1111111111111,d2222222222222")
        self.assertEqual(result["base-execution-policy.json"]["Statement"][-1]["Condition"]
            ["DateGreaterThanEquals"]["aws:CurrentTime"],self.approval["cleanup_until"])
        binding={"account":"718376253441","region":"eu-west-2","stage":"$default","api":"abcdefghij",
            "authoriser":"abcde12345","issuer":"https://cognito-idp.eu-west-2.amazonaws.com/eu-west-2_123Test",
            "client":"123456789010abcd","run":self.run,"subject":"22222222-2222-4222-8222-222222222222",
            "bucket":self.bucket,"asset_version":"fictional-b",
            "soniox_secret":"arn:aws:secretsmanager:eu-west-2:718376253441:secret:fictional-new",
            "worker_expiry":self.approval["application_until"],"teardown":self.approval["teardown"],
            "cleanup_until":self.approval["cleanup_until"],"fictional_microphone":True,"recording_reviewed_sha256":["a"*64]}
        before=len(resources)
        changed,_,_=protected(result["template.json"],binding,self.worker)
        self.assertEqual(len(changed["Resources"])-before,12)
        self.assertEqual(changed["Resources"]["RecordingFictionalRoute"]["Properties"]["ApiId"],"abcdefghij")
        self.assertIn("abcdefghij",str(policy(binding,self.approval,self.worker,self.now)))
        self.assertNotIn("vsz0n6kmw8",str(changed))

    def test_rejects_missing_teardown_evidence_and_wrong_assets(self):
        self.approval["prior_teardown_verified"]=False
        with self.assertRaises(ValueError):self.base_template()
        self.approval["prior_teardown_verified"]=True
        self.assets["versions"].clear()
        with self.assertRaises(ValueError):self.base_template()

    def test_original_frontends_rebind_to_distinct_fresh_endpoints(self):
        release=ROOT/"operations/working/integrated-release-2026-12-08-pilot-rc5"
        worker=release/"Dentomic-Integrated-Fictional-Worker.zip"
        api="https://abcdefghij.execute-api.eu-west-2.amazonaws.com"
        proof={"account":"718376253441","region":"eu-west-2","reviewed":True,"clinicalOrigin":self.host["clinicalOrigin"],
               "publicRuntime":{"userPoolId":"eu-west-2_FreshAB","apiUrl":api,
                 "authDomain":"https://dentomic-staging-abcd1234-clinician.auth.eu-west-2.amazoncognito.com","clientId":"freshclinician123"},
               "adminRuntime":{"origin":self.host["adminOrigin"],"apiUrl":api,
                 "authDomain":"https://dentomic-staging-abcd1234-admin.auth.eu-west-2.amazoncognito.com","clientId":"freshadministrator123"},
               "protectedRuntime":{"verified":True,"apiUrl":api,"worker_sha256":sha256(worker.read_bytes()).hexdigest(),
                 "expiresAt":self.approval["application_until"],"fictionalMicrophone":True,"provider":"soniox-eu","mode":"staff-fictional-only",
                 "jwtRoutes":["POST /staging/recordings/{sessionId}/{operation}",
                              "POST /staging/consultations/{sessionId}/{operation}",
                              "POST /staging/registered-transcripts/{caseId}/draft"]}}
        with TemporaryDirectory() as temporary:
            root=Path(temporary)
            for kind,name in (("clinician","Clinician"),("admin","Administrator")):
                neutral=root/(kind+".unbound.zip")
                output=root/(kind+".zip")
                neutralise(release/f"Dentomic-{name}-Staging-20261208.zip",neutral,kind)
                if kind=="clinician":
                    bind(neutral,output,proof,worker)
                    names=["js/aws-config.js","customHttp.yml"]
                    self.assertIn(b"eu-west-2_FreshAB",member_map(output)[names[0]])
                    self.assertIn(b"wss://stt-rt.eu.soniox.com",member_map(output)[names[1]])
                else:
                    admin_bind(neutral,output,proof)
                    names=["runtime.json","customHttp.yml"]
                    self.assertEqual(json.loads(member_map(output)[names[0]])["origin"],self.host["adminOrigin"])
                for name in names:
                    self.assertNotIn(b"vsz0n6kmw8",member_map(output)[name])
                    self.assertNotIn(b"22527a3d",member_map(output)[name])

if __name__=="__main__":
    unittest.main()
