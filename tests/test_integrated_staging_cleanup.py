from contextlib import redirect_stdout
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch


sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'operations/working/integrated-staging'))
import cleanup_externals as cleanup
import repair_expired_teardown_role as recovery


class ExternalCleanupTests(unittest.TestCase):
    def test_asset_keys_require_explicit_distinct_archive_hashes(self):
        first='integrated/'+'a'*64+'.zip'
        second='integrated/'+'b'*64+'.zip'
        self.assertEqual(cleanup.allowed_asset_keys({'assetKey':first}),{first})
        self.assertEqual(cleanup.allowed_asset_keys({'assetKey':first,'assetKeys':[first,second]}),{first,second})
        for keys in ([first,first],[second],['integrated/*'],[first,'other/'+second]):
            with self.subTest(keys=keys), self.assertRaises(SystemExit):
                cleanup.allowed_asset_keys({'assetKey':first,'assetKeys':keys})

    def test_access_denied_does_not_count_as_absence(self):
        with patch.object(cleanup, 'aws', side_effect=SystemExit('amplify get-app failed (AccessDeniedException)')):
            with self.assertRaisesRegex(SystemExit, 'AccessDeniedException'):
                cleanup.optional('amplify', 'get-app', missing={'NotFoundException'})

    def test_already_absent_resources_are_verified_without_repeating_deletion(self):
        stack = 'arn:aws:cloudformation:eu-west-2:718376253441:stack/DentomicIntegratedStaging/' + 'a'*36
        receipt = {
            'account': cleanup.ACCOUNT, 'stackId': stack,
            'runId': '22527a3d-0312-4582-ada5-b4e7a9f089ce',
            'assetBucket': 'dentomic-integrated-assets-718376253441-22527a3d',
            'assetKey': 'integrated/'+'a'*64+'.zip',
            'amplifyAppIds': ['dclinical','dadminabc'],
        }
        def aws(*args):
            if args[:2]==('sts','get-caller-identity'):
                return cleanup.ACCOUNT
            if args[:2]==('cloudformation','describe-stacks'):
                return {'id':stack,'status':'DELETE_COMPLETE'}
            if args[:2]==('amplify','get-app'):
                raise SystemExit('amplify get-app failed (NotFoundException)')
            if args[:2]==('s3api','get-bucket-tagging'):
                raise SystemExit('s3api get-bucket-tagging failed (NoSuchBucket)')
            self.fail(f'Unexpected operation: {args[:2]}')

        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)/'receipt.json'
            path.write_text(json.dumps(receipt),encoding='utf-8')
            output=io.StringIO()
            with patch.object(sys,'argv',['cleanup',str(path)]), patch.object(cleanup,'aws',side_effect=aws), (
                patch('builtins.input',return_value='DELETE-EXACT-STAGING-EXTERNALS')
            ), redirect_stdout(output):
                cleanup.main()
            summary=json.loads(output.getvalue())
            self.assertEqual(summary['amplify_apps_verified_absent'],2)
            self.assertTrue(summary['asset_bucket_verified_absent'])


class ExpiredRoleRecoveryTests(unittest.TestCase):
    def test_replacement_is_bounded_delete_and_read_only(self):
        until='2026-12-08T22:58:44Z'
        for row in recovery.cleanup_only(until)['Statement']:
            self.assertEqual(row['Condition']['DateLessThan']['aws:CurrentTime'],until)
            self.assertFalse(any(any(word in action for word in ('Create','Update','Put','PassRole','Invoke','GetObject','GetSecret'))
                                 for action in row['Action']))
            if row['Resource']=='*':
                self.assertEqual(row['Action'],['cognito-idp:DescribeUserPoolDomain'])

    def test_retry_refuses_versioning_objects_and_denials(self):
        for outputs in ((None,1),('Enabled',0),('Suspended',0)):
            with patch.object(recovery,'aws',side_effect=outputs):
                self.assertFalse(recovery.retry_ready())
        with patch.object(recovery,'aws',side_effect=(None,0)):
            self.assertTrue(recovery.retry_ready())
        with patch.object(recovery,'aws',side_effect=RuntimeError('s3api get-bucket-versioning: NoSuchBucket')):
            self.assertTrue(recovery.retry_ready())
        with patch.object(recovery,'aws',side_effect=RuntimeError('s3api get-bucket-versioning: AccessDenied')):
            with self.assertRaisesRegex(RuntimeError,'AccessDenied'):
                recovery.retry_ready()


if __name__=='__main__':
    unittest.main()
