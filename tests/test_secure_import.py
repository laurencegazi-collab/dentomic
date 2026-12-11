import io
import json
from pathlib import Path
import stat
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
import warnings
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import secure_import


def make_zip(target, members):
    with zipfile.ZipFile(target, 'w', compression=zipfile.ZIP_DEFLATED) as archive:
        for name, value in members:
            archive.writestr(name, value)


class TestSecureImport(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.parent = Path(temp.name)
        self.frontend = self.parent / 'frontend.zip'
        self.backend = self.parent / 'backend.zip'
        self.output = self.parent / 'release'
        make_zip(self.backend, [('server.py', 'print("server fixture")\n')])

    def run_import(self, members):
        make_zip(self.frontend, members)
        return secure_import.run_import(self.frontend, self.backend, self.output)

    def test_preserves_archives_and_layout_redacts_values_and_withholds_patient_data(self):
        env = b'API_KEY="fictional-key-123"\r\nPORT=3000\r\nMISC=fictional-var-345\r\n'
        source = b'export const base = "/api";\n'
        make_zip(self.frontend, [
            ('.env.local', env),
            ('src/app.ts', source),
            ('config.json', '{"password":"made-up-password","authToken":987123}'),
            ('credentials.yml', 'private_key: |\n  fictional-block\n'),
            ('opaque.json', '{"note":"sample.person@example.invalid"}'),
            ('fixture.json', '{"patientName":"Fictional Person"}'),
            ('fixtures.csv', 'name,notes\nFictional Person,fictional history'),
            ('invoice.pdf', b'%PDF-fictional'),
            ('id_ed25519', 'fictional private bytes'),
            ('logs/sample.person@example.invalid.txt', 'fictional unrelated content'),
            ('src/run.py', 'raise RuntimeError("must never execute")\n'),
        ])
        before = [archive.read_bytes() for archive in (self.frontend, self.backend)]
        report = secure_import.run_import(self.frontend, self.backend, self.output)
        self.assertEqual(before, [archive.read_bytes() for archive in (self.frontend, self.backend)])
        self.assertEqual(report['status'], 'review required')
        self.assertEqual(json.loads((self.output / 'report.json').read_bytes()), report)
        self.assertEqual((self.output / 'quarantine/frontend/.env.local').read_bytes(), env)
        working = self.output / 'working/frontend'
        self.assertEqual((working / 'src/app.ts').read_bytes(), source)
        self.assertEqual((working / '.env.local').read_bytes(),
                         b'API_KEY="DENTOMIC_REPLACE_API_KEY"\r\nPORT=3000\r\nMISC=DENTOMIC_REPLACE_ENV_VALUE\r\n')
        self.assertEqual(json.loads((working / 'config.json').read_bytes()), {
            'password': 'DENTOMIC_REPLACE_PASSWORD', 'authToken': 'DENTOMIC_REPLACE_TOKEN',
        })
        for name in ('credentials.yml', 'fixture.json', 'invoice.pdf',
                     'fixtures.csv', 'id_ed25519', 'logs'):
            self.assertFalse((working / name).exists(), name)
        combined = json.dumps(report).encode() + b''.join(
            path.read_bytes() for path in working.rglob('*') if path.is_file()
        )
        self.assertEqual((working / 'opaque.json').read_text(), '{"note":"sample.person@example.invalid"}')
        self.assertNotIn('sample.person@example.invalid', json.dumps(report))
        for value in (b'fictional-key-123', b'made-up-password', b'987123', b'fictional-block',
                      b'Fictional Person', b'fictional-var-345'):
            self.assertNotIn(value, combined)
        self.assertTrue((working / 'src/run.py').exists())

    def test_nested_zip_is_scanned_and_never_copied_as_a_container(self):
        nested = io.BytesIO()
        make_zip(nested, [('settings.ini', 'token=fictional-nested-token\n'), ('readme.md', 'Example\n')])
        result = self.run_import([('packages/example.zip', nested.getvalue())])
        working = self.output / 'working/frontend'
        self.assertFalse((working / 'packages/example.zip').exists())
        self.assertEqual(
            (working / '__dentomic_nested__/packages/example.zip/settings.ini').read_text(),
            'token=DENTOMIC_REPLACE_TOKEN\n',
        )
        self.assertIn('frontend/packages/example.zip/[nested]/settings.ini',
                      [entry['filename'] for entry in result['findings']])

    def test_failed_import_does_not_publish_partial_working_tree(self):
        make_zip(self.backend, [('../escape.txt', 'fictional')])
        result = self.run_import([('safe.txt', 'can only exist in incomplete staging')])
        self.assertEqual(result['status'], 'incomplete')
        self.assertFalse((self.output / 'working').exists())
        self.assertFalse((self.parent / 'escape.txt').exists())
        self.assertNotIn('escape.txt', json.dumps(result))

    def test_rejects_portability_and_collision_hazards(self):
        for index, names in enumerate((
            ('A/source.js', 'a/other.js'), ('src', 'src/main.js'), ('src/main.js', 'src/main.js'),
            ('foo:stream',), ('/root.txt',), ('C:/root.txt',), ('NUL.txt',), ('SHORT~1.txt',),
        )):
            with self.subTest(names=names), warnings.catch_warnings():
                warnings.simplefilter('ignore', UserWarning)
                self.output = self.parent / str(index)
                result = self.run_import([(name, 'fixture') for name in names])
                self.assertEqual(result['status'], 'incomplete')
                self.assertFalse((self.output / 'working').exists())

    def test_rejects_backslash_in_archive_member(self):
        # zipfile normalises separators when creating ZIPs on Windows.
        make_zip(self.frontend, [('xx/bad.txt', 'fixture')])
        self.frontend.write_bytes(self.frontend.read_bytes().replace(b'xx/bad.txt', b'xx\\bad.txt'))
        result = secure_import.run_import(self.frontend, self.backend, self.output)
        self.assertEqual(result['status'], 'incomplete')

    def test_identifies_private_key_token_and_ambiguous_config(self):
        cases = (
            (b'-----BEGIN PRIVATE KEY-----\nfictional-material', 'private-key material'),
            (b'password=fictional#trailing-part', 'ambiguous secret field'),
            (b'password="fictional-unterminated', 'ambiguous secret field'),
        )
        for raw, category in cases:
            with self.subTest(category=category):
                content, findings = secure_import.sanitise_file(raw, 'application.ini')
                self.assertIsNone(content)
                self.assertEqual(findings[0][0], category)
        content, findings = secure_import.sanitise_file(b'AKIA0000000000000000', 'readme.md')
        self.assertEqual(content, b'DENTOMIC_REPLACE_TOKEN')
        self.assertEqual(findings[0][0], 'recognisable credential token')

    def test_rejects_symlink_members_and_expansion_over_budget(self):
        link = zipfile.ZipInfo('link')
        link.create_system = 3
        link.external_attr = (stat.S_IFLNK | 0o777) << 16
        self.assertEqual(self.run_import([(link, '../outside')])['status'], 'incomplete')
        self.output = self.parent / 'budget'
        with patch.object(secure_import, 'MAX_TOTAL', 5):
            self.assertEqual(self.run_import([('safe.txt', 'abcdef')])['status'], 'incomplete')
        self.assertFalse((self.output / 'working').exists())

    def test_keeps_supported_config_shape_and_preserves_reference(self):
        raw = b'\xff\xfe' + 'password: "made-up"\napiKey: ${FIXTURE_KEY}\n'.encode('utf-16-le')
        updated, _ = secure_import.sanitise_file(raw, 'settings.yaml')
        self.assertEqual(updated.decode('utf-16'), 'password: "DENTOMIC_REPLACE_PASSWORD"\napiKey: ${FIXTURE_KEY}\n')
        self.assertEqual(secure_import.sanitise_file(b'password: string;', 'type.ts')[0],
                         b'password: string;')
        self.assertIsNone(secure_import.sanitise_file(b'\xff\x00\xff', 'config.ini')[0])

    def test_existing_destination_is_preserved(self):
        self.output.mkdir()
        sentinel = self.output / 'sentinel'
        sentinel.write_text('fixture')
        with self.assertRaises(FileExistsError):
            self.run_import([('safe.txt', 'fixture')])
        self.assertEqual(list(self.output.iterdir()), [sentinel])

    def test_source_schema_references_and_templates_remain_unchanged(self):
        raw = b"""const auth = {
    apiKey: process.env['EXAMPLE_API_KEY'],
    token: state.sessionToken,
    authorization: `Bearer ${sessionToken}`,
    maxTokens: 4096,
};
const schema = { password: { type: "string" }, patientName: { type: "string" } };
const clinical = { patientName: "{{patient.name}}", patientId: "synthetic-patient-001", dob: "[DATE OF BIRTH]" };
const example = { patientName: "Synthetic Patient A", patientEmail: "patient@example.invalid" };
const publicSettings = { clientId: "synthetic-public-id", contact: "support@example.org" };
"""
        result, findings = secure_import.sanitise_file(raw, 'integration.js')
        self.assertEqual(result, raw)
        self.assertEqual(findings, [])

    def test_local_redaction_retains_source_but_withholds_risky_expressions_and_records(self):
        raw = b'const apiKey = "short-fiction-key";\nconst contact = "some-person@fictional.example";'
        result, findings = secure_import.sanitise_file(raw, 'app.js')
        self.assertIn(b'DENTOMIC_REPLACE_API_KEY', result)
        self.assertIn(b'redacted-contact@example.invalid', result)
        self.assertEqual(len(findings), 2)
        for risky in (
            b'const cfg = { patientName: "Ambiguous Example Name", dob: "14/09/1970" };',
            b'const cfg = { patientId: "patient-001" };',
            b'const token = process.env.TOKEN || decode("fictional-fallback");',
            b'const encoded = "w56ncRC4gvTZwxNTYq9b3HRou6ODf8Ny";',
        ):
            self.assertIsNone(secure_import.sanitise_file(risky, 'app.js')[0])

    def test_contextual_expression_templates_and_literal_fallback(self):
        raw = b"""const options = {
    headers: { authorization: `Bearer ${state.get('Authorization').trim()}` },
    token: () => (runtime.token || ''),
    credentials: {},
    maxTokens: Math.min(config.maxTokens, 4096),
};
const apiKey = process.env.API_KEY || "fictional-fallback";
"""
        output, findings = secure_import.sanitise_file(raw, 'app.js')
        self.assertEqual(output, raw.replace(b'fictional-fallback', b'DENTOMIC_REPLACE_SECRET'))
        self.assertEqual(findings, [('credential fallback literal', 'replaced with placeholder')])
        for risky in (
            b'const authorization = `Bearer ${decode("fictional-secret-material")}`;',
            b'const secret = callWithUnverifiedLiteral("fictional-secret-material");',
            b'<p>Patient Name: Fictional Doe</p>',
            b'{"password":\n"fictional-multiline-password"}',
        ):
            name = 'settings.json' if risky.startswith(b'{') else 'fixture.html'
            self.assertIsNone(secure_import.sanitise_file(risky, name)[0])

    def test_dependency_manifests_and_lockfiles_are_copied_byte_for_byte_or_withheld(self):
        manifest = b'{ "name": "fixture", "version": "1.2.3", "dependencies": {"token-helper": "^2.3.4"} }\r\n'
        lock = b'{"packages":{"node_modules/token-helper":{"version":"2.3.4","integrity":"sha512-AbC123+/="}}}'
        for name, contents in (('package.json', manifest), ('package-lock.json', lock)):
            self.assertEqual(secure_import.sanitise_file(contents, name), (contents, []))
        for raw in (
            b'{"apiKey":"1.2.3"}',
            b'{"resolved":"https://fixture:fake-password@registry.example.org/pkg"}',
            b'{"scripts":{"setup":"tool --token=fictional-dependency-token"}}',
            b'{"scripts":{"setup":"tool --token fictional-dependency-token"}}',
        ):
            output, findings = secure_import.sanitise_file(raw, 'package.json')
            self.assertIsNone(output)
            self.assertIn('withheld unchanged', findings[0][1])

    def test_branding_assets_are_listed_as_an_audit_exclusion(self):
        report = self.run_import([('img/brand.webp', b'fixture image')])
        self.assertEqual(report['findings'][0]['category'], 'binary branding asset')
        self.assertFalse((self.output / 'working/frontend/img/brand.webp').exists())

    def test_cli_reports_review_without_echoing_a_value(self):
        make_zip(self.frontend, [('config.ini', 'password=fictional-cli-value')])
        cmd = [sys.executable, '-B', str(Path(secure_import.__file__)),
               '--frontend', str(self.frontend), '--backend', str(self.backend),
               '--output', str(self.output)]
        result = subprocess.run(cmd, capture_output=True, text=True, check=False)
        self.assertEqual(result.returncode, 1, result.stderr)
        self.assertIn('review required', result.stdout)
        self.assertNotIn('fictional-cli-value', result.stdout + result.stderr)


if __name__ == '__main__':
    unittest.main()
