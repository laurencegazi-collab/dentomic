import json
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import bootstrap_dentomic_staging_management as setup


class SharedAuditIdentityTests(unittest.TestCase):
    def test_rejects_management_and_additional_permissions(self):
        audit = {'account': setup.PRODUCTION, 'set': 'approved-audit'}
        setup.validate_shared_assignments([audit], 'approved-audit', None)
        for account, permission_set in ((setup.MANAGEMENT, 'Admin'), (setup.PRODUCTION, 'Admin'),
                                        (setup.ACCOUNT, 'Admin'), ('111111111111', 'Other')):
            with self.assertRaises(ValueError):
                setup.validate_shared_assignments([audit, {'account': account, 'set': permission_set}],
                                                  'approved-audit', 'stage')

    def test_allowlist_rejects_wildcards_and_content_reads(self):
        inline = lambda action: json.dumps({'Statement': [{'Effect': 'Allow', 'Action': action, 'Resource': '*'}]})
        self.assertEqual(len(setup.audit_policy_digest(inline('logs:DescribeLogGroups'))), 64)
        for action in ('logs:*', 'logs:GetLogEvents', 's3:GetObject', 'lambda:GetFunction',
                       'bedrock:InvokeModel', 'iam:PassRole', 'cloudformation:CreateStack'):
            with self.assertRaises(ValueError):
                setup.audit_policy_digest(inline(action))

    def test_group_admin_aborts_before_any_mutation(self):
        calls = []
        audit = 'existing-audit'

        def runner(service, operation, *args, **kwargs):
            calls.append((service, operation))
            if operation == 'list-instances':
                return [{'owner': setup.MANAGEMENT, 'arn': 'fixture', 'store': 'fixture'}]
            if operation == 'get-user-id':
                self.assertIn('dentomic-audit', args[args.index('--alternate-identifier') + 1])
                return '00000000-0000-0000-0000-000000000001'
            if operation == 'list-group-memberships-for-member':
                return ['fictional-group']
            if operation == 'list-account-assignments-for-principal':
                return ([{'account': setup.PRODUCTION, 'set': audit}] if 'USER' in args
                        else [{'account': setup.MANAGEMENT, 'set': 'Administrator'}])
            if operation == 'list-permission-sets':
                return [audit]
            if operation == 'describe-permission-set':
                return {'Name': setup.AUDIT_NAME, 'PermissionSetArn': audit}
            self.fail(f'Unexpected AWS operation: {operation}')

        with patch.object(setup, 'call', runner):
            with self.assertRaises(ValueError):
                setup.identity_center(SimpleNamespace(identity_center_region='eu-west-2',
                                                      reuse_dentomic_audit=True, user_id=None, apply=True))
        self.assertIn(('identitystore', 'list-group-memberships-for-member'), calls)
        self.assertEqual(calls.count(('sso-admin', 'list-account-assignments-for-principal')), 2)


if __name__ == '__main__':
    unittest.main()
