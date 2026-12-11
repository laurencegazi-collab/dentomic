import hashlib
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import local_release_assurance as assurance

class ReleaseAssuranceTests(unittest.TestCase):
    def archive(self, root, name, data, *, manifest=None, extra=()):
        filename=root / name
        sizes={k:hashlib.sha256(v).hexdigest() for k,v in data.items()}
        with ZipFile(filename,'w') as archive:
            archive.writestr(assurance.MANIFEST,json.dumps({'files':sizes if manifest is None else manifest}))
            for path, value in data.items():
                archive.writestr(path,value)
            for path,value in extra:
                archive.writestr(path,value)
        return filename

    def test_matching_pair_and_controlled_materialisation(self):
        with TemporaryDirectory() as temporary:
            root=Path(temporary)
            frontend=assurance.screen(self.archive(root,'front.zip',{'index.html':b'<p>Fixture</p>'}),root/'isolated')
            backend=assurance.screen(self.archive(root,'back.zip',{'lambda/index.mjs':b'export {};'}))
            together=assurance.screen(self.archive(root,'combined.zip',{'frontend/index.html':b'<p>Fixture</p>',
                                                                        'backend/lambda/index.mjs':b'export {};'}))
            assurance.pair(frontend,backend,together)
            self.assertEqual((root/'isolated/index.html').read_bytes(),b'<p>Fixture</p>')
            with self.assertRaisesRegex(ValueError,'does not match'):
                assurance.pair(frontend,backend,{'frontend/index.html':frontend['index.html']})

    def test_refuses_path_traversal_and_case_collision(self):
        with TemporaryDirectory() as temporary:
            root=Path(temporary)
            for name in ('../outside.js','C:/absolute.mjs','CON.txt','dir\\escape.js'):
                self.assertFalse(assurance.path_allowed(name))
                archive=self.archive(root,'bad.zip',{name:b'input'})
                with self.assertRaisesRegex(ValueError,'unsafe archive|does not match'):
                    assurance.screen(archive,root/'isolated')
            archive=self.archive(root,'collision.zip',{'page.html':b'a'},extra=(('PAGE.HTML',b'b'),))
            with self.assertRaisesRegex(ValueError,'duplicate'):
                assurance.screen(archive)
            self.assertFalse((root/'outside.js').exists())

    def test_refuses_hash_mismatch_and_screened_placeholder(self):
        with TemporaryDirectory() as temporary:
            root=Path(temporary)
            changed=self.archive(root,'changed.zip',{'index.mjs':b'export {};'},manifest={'index.mjs':'a'*64})
            with self.assertRaisesRegex(ValueError,'mismatched hash'):
                assurance.screen(changed)
            pending=self.archive(root,'pending.zip',{'index.mjs':b'DENTOMIC_REPLACE_FIXTURE'})
            with self.assertRaisesRegex(ValueError,'placeholder'):
                assurance.screen(pending)
