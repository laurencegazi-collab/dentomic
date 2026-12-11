"""Materialise runtime packages from an npm lockfile without running npm scripts."""
import argparse
import base64
from concurrent.futures import ThreadPoolExecutor
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import re
import tarfile
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def fetch(url, integrity):
    parsed = urlsplit(url)
    if parsed.scheme != 'https' or parsed.netloc != 'registry.npmjs.org' or parsed.query or parsed.fragment:
        raise ValueError('Non-registry package URL')
    algorithm, separator, digest = integrity.partition('-')
    if not separator or algorithm not in {'sha256', 'sha384', 'sha512'}:
        raise ValueError('Unsupported integrity digest')
    with build_opener(ProxyHandler({}), NoRedirect()).open(url, timeout=35) as response:
        payload = response.read(128 * 1024 * 1024 + 1)
    if len(payload) > 128 * 1024 * 1024:
        raise ValueError('Package archive exceeds limit')
    if hashlib.new(algorithm, payload).digest() != base64.b64decode(digest, validate=True):
        raise ValueError('Package integrity mismatch')
    return payload


def install(root, name, entry):
    if not re.fullmatch(r'node_modules/(?:@[-\w.]+/)?[-\w.]+(?:/node_modules/(?:@[-\w.]+/)?[-\w.]+)*', name):
        raise ValueError('Invalid package location')
    destination = root / name
    if not destination.resolve().is_relative_to(root):
        raise ValueError('Invalid package destination')
    archive = fetch(entry['resolved'], entry['integrity'])
    with tarfile.open(fileobj=io.BytesIO(archive), mode='r:gz') as stream:
        members = stream.getmembers()
        if sum(member.size for member in members) > 512 * 1024 * 1024:
            raise ValueError('Uncompressed package exceeds limit')
        for member in members:
            path = PurePosixPath(member.name)
            if path.parts[:1] != ('package',) or '..' in path.parts or any(
                any(c in part for c in ':\\') or Path(part).is_reserved()
                for part in path.parts
            ) or not (member.isdir() or member.isfile()):
                raise ValueError('Unsupported package entry')
            target = destination.joinpath(*path.parts[1:])
            if member.isdir():
                target.mkdir(parents=True, exist_ok=True)
            else:
                target.parent.mkdir(parents=True, exist_ok=True)
                source = stream.extractfile(member)
                with target.open('xb') as output:
                    while chunk := source.read(1024 * 1024):
                        output.write(chunk)
    metadata = json.loads((destination / 'package.json').read_bytes())
    if metadata.get('version') != entry['version']:
        raise ValueError('Installed version differs from lockfile')
    return {'path': name, 'version': entry['version'], 'integrity': entry['integrity']}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('isolated_copy', type=Path)
    root = parser.parse_args().isolated_copy.resolve()
    lockfile = root / 'package-lock.json'
    lock_bytes = lockfile.read_bytes()
    lock = json.loads(lock_bytes)
    if lock.get('lockfileVersion') != 3 or (root / 'node_modules').exists():
        parser.error('Use a fresh isolated copy with an npm v3 lockfile')
    entries = [(name, entry) for name, entry in lock['packages'].items()
               if name and not entry.get('dev') and not entry.get('inBundle')]
    with ThreadPoolExecutor(max_workers=8) as executor:
        verified = list(executor.map(lambda item: install(root, *item), entries))
    for name, entry in lock['packages'].items():
        if entry.get('inBundle') and not entry.get('dev'):
            metadata = json.loads((root / name / 'package.json').read_bytes())
            if metadata.get('version') != entry['version']:
                raise ValueError('Bundled version differs from lockfile')
            verified.append({'path': name, 'version': entry['version'], 'integrity': 'Verified parent archive'})
    (root / 'dependency-evidence.json').write_text(json.dumps({
        'lockfile_sha256': hashlib.sha256(lock_bytes).hexdigest(),
        'packages': verified,
        'lifecycle_scripts_run': False,
    }, indent=2) + '\n', encoding='utf-8')
    print(f'Verified {len(verified)} locked runtime packages')


if __name__ == '__main__':
    main()
