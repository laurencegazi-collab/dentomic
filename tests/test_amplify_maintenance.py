import copy
from datetime import date
import json
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from amplify_maintenance import compare_amplify
from collect_dentomic_cloudshell_evidence import ACCOUNT, Collector, REGION, ref


class AmplifyEvidenceTests(unittest.TestCase):
    def snapshot(self, expected_branch='main'):
        stamp = '2026-12-04T12:00:00Z'
        self.commit = 'b' * 40
        forbidden = 'https://fixture.invalid/private?token=fictional'
        app = {'name': 'dentomic-app', 'id': 'dexample', 'arn': f'arn:aws:amplify:{REGION}:{ACCOUNT}:apps/dexample',
               'platform': 'WEB', 'updated': stamp, 'repo': True, 'prod': 'main', 'autocreate': False,
               'autobuild': True, 'autodelete': False, 'auth': False, 'cache': 'AMPLIFY_MANAGED'}
        replies = {
            'list-apps': [app],
            'list-domain-associations': [{'name': 'dentomic.co.uk', 'state': 'AVAILABLE', 'update': 'UPDATE_COMPLETE',
                 'auto': False, 'cert': 'AMPLIFY_MANAGED', 'custom': None,
                 'mappings': [{'prefix': 'app', 'branch': 'main', 'verified': True}]}],
            'list-branches': [{'name': 'main', 'stage': 'PRODUCTION', 'build': True, 'auth': False,
                               'preview': False, 'performance': True}],
            'list-jobs': [{'id': job, 'status': status, 'type': 'RELEASE', 'commit': commit,
                           'commit_time': stamp, 'start': stamp, 'end': stamp}
                          for job, status, commit in [('2', 'FAILED', forbidden), ('1', 'SUCCEED', self.commit)]],
            'list-artifacts': ['job-artifact', forbidden],
        }

        def runner(args, **kwargs):
            operation = args[2]
            self.assertEqual(args[args.index('--region') + 1], REGION)
            projection = args[args.index('--query') + 1].lower()
            for name in ('logurl', 'sourceurl', 'environmentvariables', 'basicauthcredentials', 'commitmessage'):
                self.assertNotIn(name, projection)
            if operation == 'get-job':
                job_id = args[args.index('--job-id') + 1]
                self.assertIn("artifact_available:artifactsurl!=`null` && artifactsurl!=''", projection)
                reply = [{'name': 'BUILD', 'state': 'FAILED' if job_id == '2' else 'SUCCEED', 'artifact_available': True,
                          'start': stamp, 'end': stamp, 'extra': forbidden}]
            else:
                reply = replies[operation]
            return SimpleNamespace(returncode=0, stdout=json.dumps(reply), stderr='')

        collector = Collector(runner)
        collector.amplify('app.dentomic.co.uk', REGION, 'dentomic-app', expected_branch)
        collector.result.update(identity_verified=True, finished_utc=stamp)
        self.assertNotIn(forbidden, json.dumps(collector.result))
        return collector.result

    def test_failed_build_and_latest_success_are_separate(self):
        snapshot = self.snapshot()
        rows = dict(compare_amplify(snapshot, snapshot, date(2026, 12, 4), 1))
        self.assertTrue(rows['latest deployment'].startswith('failed:'))
        self.assertEqual(rows['recent build failures'], 'failed: 1 confirmed build failure(s)')
        self.assertTrue(rows['configuration'].startswith('passed:'))
        self.assertTrue(rows['SSL configuration'].startswith('passed:'))
        mismatch = self.snapshot('fixture-other')
        self.assertTrue(any(row['check'] == 'amplify.expected_branch' and row['status'] == 'unresolved'
                            for row in mismatch['checks']))

    def test_detects_config_and_job_drift_and_evaluates_release_receipt(self):
        snapshot = self.snapshot()
        prior = copy.deepcopy(snapshot)
        old = prior['amplify']['matches'][0]
        old['configuration']['branch_auto_build'] = False
        old['mapped_branches'][0]['latest_successful_job']['job_id'] = '0'
        receipt = dict(hostname='app.dentomic.co.uk', hosting_region=REGION, app_id='dexample',
                       branch_ref=ref('main'), job_id='1', source_revision=self.commit,
                       source_archive_sha256='a' * 64, artifact_sha256='f' * 64)
        source = {'frontend': {'sha256': 'a' * 64}}
        rows = dict(compare_amplify(snapshot, prior, date(2026, 12, 4), 1, receipt, source))
        self.assertEqual(rows['configuration'], 'failed: configuration drift')
        self.assertTrue(rows['deployment change'].startswith('review required:'))
        self.assertTrue(rows['frontend release correspondence'].startswith('documented:'))
        receipt['job_id'] = '99'
        rows = dict(compare_amplify(snapshot, prior, date(2026, 12, 4), 1, receipt, source))
        self.assertTrue(rows['frontend release correspondence'].startswith('failed:'))


if __name__ == '__main__':
    unittest.main()
