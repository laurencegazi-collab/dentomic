"""Report candidate impact and focused test paths from an explicit changed-file list."""
import argparse
from pathlib import PurePosixPath


RULES = (
    (('frontend/index.html', 'frontend/js/app.js', 'frontend/js/letters.js', 'frontend/js/consent.js',
      'frontend/lib/jspdf'),
     ('test-document-output.mjs', 'test-photo-review.mjs', 'test-pdf-vendor.mjs', 'test-session-deletion.mjs'),
     ('letter and consent output', 'clinical image review'), ('PRIV-02', 'DPIA-01', 'SAFE-01'), ('AWS Bedrock',),
     ('D05', 'D20', 'D21', 'D28')),
    (('frontend/js/signin.js', 'frontend/js/signup.js', 'frontend/js/aws-shim.js'),
     ('integrated fictional identity and tenant tests',), ('session and practice access',),
     ('PRIV-01', 'SEC-01'), ('AWS Cognito',), ('D03', 'D04', 'D28')),
    (('lambda/data/', 'lambda/purge/', 'lambda/transcribe/', 'lambda/shared/retention',
      'lambda/shared/audio', 'lambda/shared/speechmatics'),
     ('audio.test.mjs', 'delete-paths.test.mjs', 'purge.test.mjs', 'retention.test.mjs', 'transcript.test.mjs'),
     ('residual records', 'tenant isolation', 'speech transcription'),
     ('DPIA-01', 'RET-01', 'SEC-01'), ('AWS', 'Speechmatics'), ('D01', 'D04', 'D10', 'D19', 'D28')),
    (('frontend/js/perio.js',), ('test_assurance_patches.mjs', 'clinician-reviewed periodontal fixtures'),
     ('periodontal transcription and entry',), ('CLIN-01', 'SAFE-01'), ('Speechmatics',), ('D20', 'D21')),
    (('lambda/ai/', 'lambda/shared/ai-policy', 'lambda/shared/ai-stream'),
     ('ai-policy.test.mjs', 'ai-stream.test.mjs', 'final-hardening.test.mjs'),
     ('clinical generation and model selection',), ('CLIN-01', 'SAFE-01', 'DPIA-01'),
     ('AWS Bedrock',), ('D01', 'D20', 'D21')),
)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('paths', nargs='+')
    args = parser.parse_args()
    results = [set() for _ in range(5)]
    unmapped = []
    for raw in args.paths:
        path = PurePosixPath(raw.replace('\\', '/')).as_posix().removeprefix('backend/')
        matches = [rule for rule in RULES if any(path.startswith(pattern) for pattern in rule[0])]
        if not matches:
            unmapped.append(path)
        for rule in matches:
            for result, values in zip(results, rule[1:]):
                result.update(values)
    for label, result in zip(('Focused tests', 'Clinical and operational review', 'Policies',
                              'Suppliers', 'Controls'), results):
        print(f'{label}: {", ".join(sorted(result)) or "Review required"}')
    for path in unmapped:
        print(f'Unmapped path: {path}')
    return int(bool(unmapped))


if __name__ == '__main__':
    raise SystemExit(main())
