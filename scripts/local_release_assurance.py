"""Screen a paired local review candidate and record scoped regression evidence."""
from argparse import ArgumentParser
import csv
from datetime import datetime, timezone
from hashlib import file_digest, sha256
import json
from pathlib import Path, PurePosixPath
import re
import stat
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import BadZipFile, ZipFile

from release_candidate_check import TEXT, TOKEN

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = 'CANDIDATE-MANIFEST.json'
CAP = 16 * 1024 * 1024
TOTAL_CAP = 100 * 1024 * 1024
NAME = re.compile(r'[A-Za-z0-9_.-]+')
UNSAFE_WIN = re.compile(r'(?:CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])(?:\.|$)', re.I)
DIGEST = re.compile(r'[0-9a-f]{64}')


def file_hash(path):
    with path.open('rb') as stream:
        return file_digest(stream, 'sha256').hexdigest()


def path_allowed(name):
    parts = name.split('/')
    return bool(name) and all(
        NAME.fullmatch(part) and part not in {'.', '..'} and not part.endswith('.') and not UNSAFE_WIN.match(part)
        for part in parts
    )


def screen(path, destination=None):
    if not path.is_file() or path.is_symlink() or path.stat().st_size > TOTAL_CAP:
        raise ValueError('Expected a bounded, regular review archive')
    with ZipFile(path) as archive:
        members = archive.infolist()
        names = [entry.filename for entry in members]
        if (len(names) > 1000 or len(set(name.casefold() for name in names)) != len(names)
                or sum(item.file_size for item in members) > TOTAL_CAP
                or any(not path_allowed(item.filename) or item.is_dir()
                       or stat.S_ISLNK(item.external_attr >> 16) or item.file_size > CAP
                       for item in members)
                or MANIFEST not in names):
            raise ValueError('Unexpected, duplicate, oversized or unsafe archive member')
        manifest = json.loads(archive.read(MANIFEST))
        hashes = manifest.get('files') if isinstance(manifest, dict) else None
        if (not isinstance(hashes, dict) or not hashes or set(hashes) != set(names) - {MANIFEST}
                or any(not isinstance(value, str) or not DIGEST.fullmatch(value) for value in hashes.values())):
            raise ValueError('Archive inventory does not match the candidate manifest')
        for name, expected in hashes.items():
            content = archive.read(name)
            if sha256(content).hexdigest() != expected:
                raise ValueError('Candidate member has a mismatched hash')
            suffix = PurePosixPath(name).suffix.lower()
            if (suffix in TEXT or PurePosixPath(name).name.startswith('.env')) and TOKEN.search(content):
                raise ValueError('Candidate contains a screened placeholder or possible credential pattern')
            if destination is not None:
                target = destination.joinpath(*name.split('/'))
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(content)
    return hashes


def registered_frontend(path, digest):
    register = ROOT / 'operations' / 'working' / 'release-register.csv'
    with register.open(encoding='utf-8-sig', newline='') as stream:
        return any(row['component'].lower()=='frontend'
                   and row['intake_status']=='Working review only'
                   and row['archive_sha256']==digest and (ROOT/row['archive']).resolve()==path
                   for row in csv.DictReader(stream))


def pair(front, back, combined):
    expected = {**{f'frontend/{name}': value for name, value in front.items()},
                **{f'backend/{name}': value for name, value in back.items()}}
    if combined != expected:
        raise ValueError('Combined candidate does not match the frontend and backend pair')


def local_backend_matches(hashes):
    root = ROOT / 'inputs' / 'application' / 't'
    runnable = {'lambda', 'tests', 'package.json', 'package-lock.json'}
    checked = {name: digest for name, digest in hashes.items() if name.split('/')[0] in runnable}
    on_disk = {path.relative_to(root).as_posix() for folder in ('lambda', 'tests')
               for path in (root / folder).rglob('*') if path.is_file()
               and not any(part.startswith('.') or part == '__pycache__' for part in path.relative_to(root).parts)}
    if checked.keys() - {'package.json', 'package-lock.json'} != on_disk:
        return False
    return bool(checked) and all((root / name).is_file() and file_hash(root / name) == value for name, value in checked.items())


def execute(command, cwd, environment=None):
    try:
        proc = subprocess.run(command, cwd=cwd, env=environment, capture_output=True, timeout=180, check=False)
    except (OSError, subprocess.TimeoutExpired):
        return {'state': 'unavailable'}
    # Store only status and numeric aggregates, never raw test/batch output.
    output = (proc.stdout + b'\n' + proc.stderr).decode('utf8', errors='replace')
    match = re.search(r'(?:[ℹ ]+pass |Ran )(\d+)', output)
    return {'state': 'passed' if proc.returncode == 0 else 'failed', 'exit': proc.returncode,
            **({'pass_count': int(match[1])} if match and proc.returncode == 0 else {})}


def main():
    parser = ArgumentParser(description=__doc__)
    for name in ('frontend', 'backend', 'combined', 'admin', 'output'):
        parser.add_argument('--'+name, type=Path, required=name != 'admin')
    parser.add_argument('--node', type=Path, help='Run the guarded local Node fixture suites')
    parser.add_argument('--compare',type=Path,help='Check which areas of an earlier offline receipt were invalidated')
    parser.add_argument('--browser', action='store_true', help='Run exact frontend and local admin browser tests with existing Edge and Playwright settings')
    args = parser.parse_args()
    if args.browser and not args.node:
        parser.error('--browser requires --node')
    if args.output.exists():
        parser.error('Evidence path already exists; use a new file')
    inputs = {area:getattr(args,area).resolve() for area in ('frontend','backend','combined','admin')
              if getattr(args,area)}
    dependencies = [Path(__file__), ROOT/'scripts/release_candidate_check.py',
                    ROOT/'inputs/application/t/tests/offline-network-guard.mjs', *sorted((ROOT/'tests').glob('test_*.mjs')),
                    *sorted((ROOT/'tests').glob('test_*.py')), ROOT/'tests/admin_portal_browser.mjs',
                    ROOT/'tests/pa_browser_scenario.mjs',
                    *sorted(p for p in (ROOT/'inputs/application/admin-portal').rglob('*')
                            if p.is_file() and p.suffix in {'.mjs','.js','.html','.css'})]
    evidence = {'utc':datetime.now(timezone.utc).isoformat(), 'scope':'offline fictional assurance',
                'account_region':'none', 'approval':'not assessed', 'archives':{},
                'test_source_sha256': {p.relative_to(ROOT).as_posix():file_hash(p) for p in dependencies},
                'checks':{}}
    checks=evidence['checks']
    results={}
    with TemporaryDirectory(prefix='dentomic-assurance-') as tmp:
        for name,path in inputs.items():
            try:
                evidence['archives'][name]={'file':path.name,'sha256':file_hash(path)}
                results[name]=screen(path,Path(tmp) if name=='frontend' and args.browser else None)
                checks[name+'_screen']={'state':'passed','file_count':len(results[name])}
            except (OSError, ValueError, RuntimeError, KeyError, BadZipFile) as error:
                checks[name+'_screen']={'state':'failed','category':str(error) if type(error) is ValueError else type(error).__name__}
        if all(k in results for k in ('frontend','backend','combined')):
            try:
                pair(results['frontend'],results['backend'],results['combined'])
                checks['pair']={'state':'passed'}
            except ValueError:
                checks['pair']={'state':'failed'}
        else:
            checks['pair']={'state':'skipped'}
        if args.node and checks['pair']['state']=='passed':
            import os
            env={k:v for k,v in os.environ.items() if not k.upper().startswith('AWS_')}
            env['AWS_EC2_METADATA_DISABLED']='true'
            guard=(ROOT/'inputs/application/t/tests/offline-network-guard.mjs').as_uri()
            node=str(args.node.resolve())
            checks['workspace_python']=execute([sys.executable,'-m','unittest','discover','-s','tests','-q'],ROOT,env)
            tests=[str(p) for p in (ROOT/'tests').glob('test_*.mjs') if p.name!='test_packaged_browser.mjs']
            checks['workspace_node']=execute([node,'--import',guard,'--test',*tests],ROOT,env)
            backend=ROOT/'inputs/application/t'
            if local_backend_matches(results['backend']):
                checks['exact_backend']=execute([node,'--permission',f'--allow-fs-read={backend}'+os.sep+'*',
                    '--test-isolation=none','--import',guard,'--test','tests/*.test.mjs'],backend,env)
            else:
                checks['exact_backend']={'state':'skipped','category':'Local test backend differs from archive'}
            if args.browser:
                if registered_frontend(inputs['frontend'], evidence['archives']['frontend']['sha256']):
                    checks['exact_frontend_browser']=execute([node,'--import',guard,'tests/test_packaged_browser.mjs',tmp],ROOT,env)
                else:
                    checks['exact_frontend_browser']={'state':'skipped','category':'Archive is not the exact registered review frontend'}
                checks['workspace_admin_browser']=execute([node,'tests/admin_portal_browser.mjs'],ROOT,env)
    if args.compare:
        before=json.loads(args.compare.read_bytes())
        evidence['comparison']={
            'archive_changes':sorted(area for area in set(before['archives'])|set(evidence['archives'])
                                     if before['archives'].get(area,{}).get('sha256')!=evidence['archives'].get(area,{}).get('sha256')),
            'test_definition_changes':sorted(name for name in set(before['test_source_sha256'])|set(evidence['test_source_sha256'])
                if before['test_source_sha256'].get(name)!=evidence['test_source_sha256'].get(name)),
        }
    evidence['limitations']=['No production verification, supplier execution or independent clinical assessment.',
                             'Workspace suites are scoped to recorded checked-in harnesses, which may exercise unarchived files.',
                             'Admin browser check exercises the workspace implementation rather than the admin archive.']
    with args.output.open('x',encoding='utf8') as stream:
        json.dump(evidence,stream,indent=2)
        stream.write('\n')
    print(args.output)
    for name,result in checks.items():
        print(name,result['state'])
    return int(any(result['state'] in {'failed','unavailable'} for result in checks.values()))


if __name__=='__main__':
    raise SystemExit(main())
