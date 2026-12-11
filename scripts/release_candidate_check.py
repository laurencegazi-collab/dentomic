"""Offline candidate hash and placeholder checks with no release action."""
import argparse
import hashlib
import json
from pathlib import Path
import re

TEXT={'.js','.mjs','.ts','.json','.html','.yaml','.yml','.env','.cjs'}
TOKEN=re.compile(rb'DENTOMIC_REPLACE_[A-Z_]+|-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|\bAKIA[A-Z0-9]{16}\b')


def inspect(folder, expected):
    blocked=[]
    seen=set()
    root=folder.resolve()
    for item in sorted(folder.rglob('*')):
        if item.is_symlink():
            blocked.append((item.relative_to(folder).as_posix(),'link outside review scope'))
        if item.is_symlink() or not item.is_file():
            continue
        relative=item.relative_to(folder).as_posix()
        if not item.resolve().is_relative_to(root):
            blocked.append((relative,'outside candidate'))
            continue
        seen.add(relative)
        if item.stat().st_size>16*1024*1024:
            blocked.append((relative,'too large for offline inspection'))
            continue
        raw=item.read_bytes()
        if expected.get(relative)!=hashlib.sha256(raw).hexdigest():
            blocked.append((relative,'missing or mismatched manifest hash'))
        if (item.suffix.lower() in TEXT or item.name.startswith('.env')) and TOKEN.search(raw):
            blocked.append((relative,'placeholder or possible credential material'))
    blocked.extend((p,'manifest entry missing from candidate') for p in sorted(set(expected)-seen))
    return blocked


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('candidate',type=Path)
    p.add_argument('--manifest',type=Path,required=True,help='JSON object mapping candidate-relative paths to reviewed SHA-256')
    a=p.parse_args()
    if not a.candidate.is_dir() or a.candidate.is_symlink():
        p.error('Specify a real isolated candidate directory.')
    expected=json.loads(a.manifest.read_bytes())
    if not isinstance(expected,dict) or not expected:
        p.error('The reviewed manifest must be a nonempty object.')
    blockers=inspect(a.candidate,expected)
    for path,issue in blockers:
        print(f'{path} | {issue}')
    print(f'{len(blockers)} file integrity or screening blockers; this check cannot authorise a release.')
    return int(bool(blockers))


if __name__=='__main__':
    raise SystemExit(main())
