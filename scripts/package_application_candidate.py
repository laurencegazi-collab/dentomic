"""Assemble the screened Dentomic application handoff without executing it."""
import argparse
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.parse import unquote, urlsplit
import zipfile

from release_candidate_check import TOKEN
from secure_import import validate_local


ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / 'inputs' / 'application'
REVIEW_BASELINE = ROOT / 'operations' / 'working' / 'application-review-2026-12-05'
SUFFIXES = {'.html', '.css', '.js', '.mjs', '.json', '.svg', '.txt'}
BLOCKED = {'node_modules', 'quarantine', 'outputs.json', 'final-tests.txt', '.git'}


def sources(parent, *, accept=lambda _: True):
    paths = {}
    for path in sorted(parent.rglob('*')):
        rel = path.relative_to(parent)
        if (not path.is_file() or any(part.startswith('.') or part in BLOCKED for part in rel.parts)
                or path.suffix.lower() not in SUFFIXES or not accept(rel)):
            continue
        validate_local(path)
        raw = path.read_bytes()
        if TOKEN.search(raw):
            raise ValueError(f'Screening blocked {rel.as_posix()}')
        paths[rel.as_posix()] = raw
    return paths


class LocalAssets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.urls = set()

    def handle_starttag(self, tag, attrs):
        fields = dict(attrs)
        raw = fields.get('src') if tag in {'script', 'img'} else fields.get('href') if tag == 'link' else None
        if raw:
            parsed = urlsplit(raw)
            if not parsed.scheme and not parsed.netloc and parsed.path:
                self.urls.add(unquote(parsed.path).lstrip('/'))


def missing_assets(front):
    parser = LocalAssets()
    parser.feed(front['index.html'].decode('utf-8-sig'))
    return sorted(parser.urls - front.keys())


def write_archive(path, files, metadata):
    receipt = {**metadata, 'files': {name: hashlib.sha256(data).hexdigest() for name, data in files.items()}}
    objects = {**files, 'CANDIDATE-MANIFEST.json': (json.dumps(receipt, indent=2) + '\n').encode()}
    with zipfile.ZipFile(path, 'x', compression=zipfile.ZIP_DEFLATED) as archive:
        for name, data in sorted(objects.items()):
            archive.writestr(name, data)
    with zipfile.ZipFile(path) as archive:
        if archive.testzip() is not None or any(archive.read(name) != data for name, data in objects.items()):
            raise ValueError(f'Archive integrity check failed for {path.name}')
    return hashlib.sha256(path.read_bytes()).hexdigest()


def reviewed_archive(kind, revision='review'):
    baseline = REVIEW_BASELINE if revision == 'review' else REVIEW_BASELINE.parent / f'application-integration-2026-12-05-{revision.split("-")[-1]}'
    path = baseline / f'Dentomic-{kind}-2026-12-05-{revision}.zip'
    with zipfile.ZipFile(validate_local(path)) as archive:
        manifest = json.loads(archive.read('CANDIDATE-MANIFEST.json'))['files']
        if (len(archive.namelist()) != len(manifest) + 1
                or set(archive.namelist()) != set(manifest) | {'CANDIDATE-MANIFEST.json'}):
            raise ValueError('Reviewed baseline archive has unexpected entries')
        files = {}
        for name, expected in manifest.items():
            item = Path(name)
            if item.is_absolute() or item.drive or '..' in item.parts or '\\' in name or (item.suffix.lower() not in SUFFIXES and name != 'REVIEW-NOTES.md'):
                raise ValueError('Reviewed baseline contains an invalid source path')
            raw = archive.read(name)
            if hashlib.sha256(raw).hexdigest() != expected or TOKEN.search(raw):
                raise ValueError(f'Reviewed baseline integrity or screening failed: {name}')
            if name != 'REVIEW-NOTES.md':
                files[name] = raw
    return files


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    baseline = parser.add_mutually_exclusive_group(required=True)
    baseline.add_argument('--screened-import', type=Path)
    baseline.add_argument('--reviewed-baseline', action='store_true', help='Use the immutable matching 5 December review ZIPs')
    parser.add_argument('--revision', choices=('review', 'integration-01', 'integration-02', 'integration-03'), default='review')
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--offline-passes', type=int, nargs=3, metavar=('PYTHON','FRONTEND','BACKEND'))
    parser.add_argument('--browser-widths', type=int, nargs='+')
    args = parser.parse_args()
    if args.reviewed_baseline:
        revision = {'integration-02':'integration-01','integration-03':'integration-02'}.get(args.revision,'review')
        front = reviewed_archive('Frontend', revision)
        back = reviewed_archive('Backend', revision)
    else:
        screened = validate_local(args.screened_import)
        if screened.name != 'working' or not screened.parent.name.startswith('Dentomic-Private-Import-Refined-'):
            raise ValueError('Use the previously reviewed screened working copy')
        front = sources(screened / 'frontend')
        front.update(sources(APP / 'source-recovery-2026-12-04' / 'frontend'))
        back = sources(screened / 'backend', accept=lambda p: p.parts[0] not in {'tests', 'lambda', 'frontend'})
        back.update(sources(APP / 'source-recovery-2026-12-04' / 'backend' / 'lib'))
        if 'app-stack.js' in back:
            back['lib/app-stack.js'] = back.pop('app-stack.js')
    front.update(sources(APP / 'local-development' / 'frontend'))
    front = {name: data for name, data in front.items() if not re.search(r'face[-_]?api|face[-_]?detect|pdf(?:\.worker|\.js)', name, re.I)}
    back.update(sources(APP / 't', accept=lambda p: p.parts[0] in
                        {'lambda', 'tests', 'package.json', 'package-lock.json'}))
    missing = [name for name in ('bin/app.js', 'lib/app-stack.js', 'lib/email-stack.js', 'scripts/make-config.js',
                                'package.json', 'package-lock.json') if name not in back]
    front_missing = missing_assets(front)
    info = {'date': '2026-12-05', 'revision': args.revision, 'baseline': {'integration-03':'2026-12-05 Integration 02','integration-02':'2026-12-05 Integration 01'}.get(args.revision,'2026-12-05 matched review inputs'), 'state': 'Local review only', 'deployed_correspondence': 'Unverified',
            'source_ids': ['INTAKE-2026-12-04-02', 'LOCAL-EXEC-06', 'LOCAL-C05-STAGING-01'],
            'frontend_missing_local_refs': front_missing, 'backend_missing_entrypoints': missing,
            'limitations': ['Integrated browser/provider tests and clinical approvals outstanding',
                            'Use isolated fictional data only; no release or deploy flags approved',
                            'Do not send files externally or invoke historical npm deploy commands'],
            'verification': {'scope': 'Offline synthetic; candidate browser assets plus current overlay',
                             'python_passed': args.offline_passes[0], 'frontend_passed': args.offline_passes[1],
                             'backend_passed': args.offline_passes[2], 'browser_widths': args.browser_widths}
                            if args.offline_passes else {},
            'changes': ['Lens assessment pathway and reviewer evidence coverage verification'] if args.revision == 'integration-03' else ['Original 123-criterion Lens evidence catalog reconciled with v1.1; separate local admin preview and backend'] if args.revision == 'integration-02' else ['Context-weighted Lens with safety evidence and clinician review', 'Session-linked proactive consent and referrals, stale-draft guards and branded PDF workflows', 'Public marketing waiting-list integration using the original backend', 'Multiple practice profiles and optional registration details'] if args.revision == 'integration-01' else [],
            'deployment': 'Use the existing release gate and deployment correspondence procedure. Validate the exact candidate and separate staging approval first.',
            'rollback': 'Retain the last verified matching frontend and backend receipts. Restore the approved pair only under the existing operator rollback gate.',
            'compatibility': 'Restore dependencies from the pinned lockfile after review; pair frontend and backend using this receipt'}
    output = args.output
    output.mkdir(parents=True, exist_ok=False)
    payloads = {'Frontend': front, 'Backend': back, 'Combined': {
        **{f'frontend/{n}': d for n, d in front.items()}, **{f'backend/{n}': d for n, d in back.items()}}}
    for name, payload in payloads.items():
        package = output / f'Dentomic-{name}-2026-12-05-{args.revision}.zip'
        print(package, write_archive(package, payload, info))
    design = output / 'Frontend-design'
    for name, raw in front.items():
        path = design / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(raw)
    (design / 'DESIGN-HANDOFF.md').write_text(
        '# Local design copy\n\nEdit CSS, non-clinical layout and draft copy here. Preserve JS bindings, IDs, '
        'security headers and approved clinical wording. Return a path-level diff against the paired frontend archive. '
        'Engineering will apply reviewed changes selectively and rerun browser, security and export checks.\n',
        encoding='utf-8')
    print('Missing frontend refs:', front_missing)
    print('Missing backend entrypoints:', missing)


if __name__ == '__main__':
    main()
