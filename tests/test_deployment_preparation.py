import sys
import json
import unittest
from datetime import datetime,timezone
from decimal import Decimal
from pathlib import Path
from hashlib import sha256
from tempfile import TemporaryDirectory

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from deployment_checkpoint import ATTEMPTS,finance
from materialise_deployment import validate_config,admin_assets,verified_staging_runtime


class DeploymentPreparationTests(unittest.TestCase):
    def test_public_runtime_receipt_enforces_exact_scope_and_hosts(self):
        values={'region':'eu-west-2','userPoolId':'eu-west-2_Fictional','clientId':'fictional00001',
                'authDomain':'https://fictional.auth.eu-west-2.amazoncognito.com',
                'apiUrl':'https://fictional.execute-api.eu-west-2.amazonaws.com',
                'aiUrl':'https://fictional.execute-api.eu-west-2.amazonaws.com/ai'}
        receipt={'account':'718376253441','host':'staging.dentomic.co.uk','environment':'staging',
                 'reviewed':True,'backendReceiptSha256':'a'*64,'publicRuntime':values}
        self.assertEqual(validate_config(receipt,'staging'),values)
        for change in ({'account':'797205944334'},{'reviewed':False},
                       {'backendReceiptSha256':None},
                       {'publicRuntime':{**values,'aiUrl':'https://app.dentomic.co.uk'}},
                       {'publicRuntime':{**values,'secret':'fixture'}}):
            with self.assertRaises(ValueError):
                validate_config({**receipt,**change},'staging')

    def test_staging_binds_exact_backend_and_public_endpoints(self):
        values={'region':'eu-west-2','userPoolId':'eu-west-2_Fictional','clientId':'fictional00001',
                'authDomain':'https://fictional.auth.eu-west-2.amazoncognito.com',
                'apiUrl':'https://fictional.execute-api.eu-west-2.amazonaws.com',
                'aiUrl':'https://fictional.execute-api.eu-west-2.amazonaws.com/ai'}
        base={'account':'718376253441','environment':'staging','reviewed':True,'publicRuntime':values}
        with TemporaryDirectory() as tmp:
            backend=Path(tmp)/'backend.zip'
            backend.write_bytes(b'fictional reviewed backend')
            proof=Path(tmp)/'receipt.json'
            proof.write_text(json.dumps({**base,'region':'eu-west-2',
                                         'backendSourceSha256':sha256(backend.read_bytes()).hexdigest()}))
            runtime={**base,'host':'staging.dentomic.co.uk',
                     'backendReceiptSha256':sha256(proof.read_bytes()).hexdigest()}
            self.assertEqual(verified_staging_runtime(runtime,proof,backend),values)
            wrong_endpoint={**values,'apiUrl':values['apiUrl']+'/other'}
            with self.assertRaises(ValueError):
                verified_staging_runtime({**runtime,'publicRuntime':wrong_endpoint},proof,backend)
            backend.write_bytes(b'mismatched backend')
            with self.assertRaisesRegex(ValueError,'disagrees'):
                verified_staging_runtime(runtime,proof,backend)
            proof.write_text('{}')
            with self.assertRaisesRegex(ValueError,'receipt bytes'):
                verified_staging_runtime(runtime,proof,backend)

    def test_admin_static_zip_input_cannot_start_a_fictional_session(self):
        files=admin_assets()
        self.assertNotIn('app.js',files)
        self.assertNotIn(b'/preview/session',files['index.html'])
        self.assertNotIn(b'Start preview session',files['index.html'])
        self.assertIn(b"default-src 'none'",files['customHttp.yml'])

    def test_payer_gate_fails_closed_on_unknown_or_over_reservation(self):
        now=datetime(2026,12,5,20,0,tzinfo=timezone.utc)
        receipt={'staging_account':'718376253441','attempt_start_times_utc':ATTEMPTS,
            'reservation_id':'AWS-B02-initial-window','currency':'GBP','tax_included':True,
            'pending_basis':'conservative bound','payer_evidence_ref':'local-fixture',
            'as_of_utc':'2026-12-05T12:00:00Z','posted_staging_charges':'0.60',
            'additional_pending_staging_charges_excluding_posted':'0.32'}
        self.assertEqual(finance(receipt,Decimal('1'),now),'')
        self.assertIn('exceeds',finance(receipt,Decimal('1.01'),now))
        self.assertTrue(finance({**receipt,'pending_basis':'unknown'},Decimal('1'),now))
        self.assertTrue(finance(receipt,None,now))

