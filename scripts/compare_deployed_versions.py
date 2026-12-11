"""Compare reviewed build evidence with screened, metadata-only deployment records."""
import argparse
import base64
import json
from pathlib import Path
import re


FUNCTIONS = ('data', 'ai', 'transcribe', 'purge')


def sha256(value):
    if re.fullmatch(r'[0-9a-fA-F]{64}', value or ''):
        return bytes.fromhex(value)
    decoded = base64.b64decode(value or '', validate=True)
    if len(decoded) != 32:
        raise ValueError('Invalid SHA-256 digest')
    return decoded


def compare(build, live):
    if not build['source_revision'] or not build['environment'] or build['environment'] != live['environment']:
        raise ValueError('Build provenance and matching deployment scope required')
    yield 'frontend', sha256(build['frontend_sha256']) == sha256(live['frontend_sha256'])
    for function in FUNCTIONS:
        expected = build['lambda'][function]
        active = live['lambda'][function]
        if not isinstance(active, list) or not active:
            raise ValueError('Active Lambda targets required')
        versions = [item['version'] for item in active]
        if any(not re.fullmatch(r'\$LATEST|[1-9][0-9]*', version) for version in versions):
            raise ValueError('Invalid Lambda version')
        if len(versions) != len(set(versions)):
            raise ValueError('Duplicate Lambda version')
        weights = [item['weight'] for item in active]
        if not all(type(w) in (float, int) and 0 < w <= 1 for w in weights) or abs(sum(weights) - 1) > 1e-9:
            raise ValueError('Invalid routing weights')
        yield function, all(sha256(item['code_sha256']) == sha256(expected) for item in active)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('build', type=Path)
    parser.add_argument('deployment', type=Path)
    args = parser.parse_args()
    try:
        results = list(compare(json.loads(args.build.read_bytes()), json.loads(args.deployment.read_bytes())))
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        print('Incomplete or invalid screened evidence. No correspondence established.')
        return 2
    for component, match in results:
        print(f'{component}: {"match" if match else "different artefact"}')
    return int(not all(match for _, match in results))


if __name__ == '__main__':
    raise SystemExit(main())
