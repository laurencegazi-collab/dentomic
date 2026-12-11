"""Build a versioned provisional export from an explicit screened allowlist."""

import argparse
import csv
from datetime import date
import hashlib
import posixpath
from pathlib import Path
import re
import shutil
import tempfile
from urllib.parse import quote, unquote, urlsplit
from zipfile import ZIP_DEFLATED, ZipFile


ROOT = Path(__file__).resolve().parents[1]
W = 'compliance/working/'
E = 'compliance/evidence/'
GROUPS = {
    '00 - START HERE': [W+'LAUNCH-READINESS.md', W+'LAUNCH-MANAGEMENT-STATUS.txt',
        W+'FOUNDER-ACTIONS-v0.4.md', W+'FOUNDER-WORK-CHECKPOINT.md'],
    '01 - Company and Governance': ['compliance/policies/PHASE-3-RECONCILIATION.md',
        E+'phase3-screened-inventory-2026-12-04.json', W+'policy-register.csv'],
    '02 - Data Protection': ['compliance/policies/DP-*-v0.2.*', W+'RETENTION-MATRIX.csv'],
    '03 - Suppliers and International Transfers': [W+'SUPPLIER-ASSURANCE.csv', W+'SUPPLIER-DPO-REVIEW.md'],
    '04 - Information Security': [W+'SECURITY-FINDINGS.csv', W+'ENGINEERING-ASSURANCE.md'],
    '05 - AWS Infrastructure Evidence': [W+'PHASE-4-AWS-VERIFICATION.md', W+'APPLICATION-DISCOVERY.md',
        W+'DISCOVERY-BACKEND.md', W+'DISCOVERY-FRONTEND.md', W+'aws-control-crosswalk.csv',
        E+'aws-configuration-*.json', E+'aws-phase4-*.json', E+'aws-phase4-validation-*.txt', E+'aws-launch-metadata-*.json',
        E+'aws-retention-classification-*.json', W+'INFRASTRUCTURE-CHANGE-MANIFEST-v0.4.csv'],
    '06 - Clinical Safety and AI Governance': ['compliance/policies/DP-05-*-v0.2.*', W+'SYNTHETIC-CLINICAL-FIXTURES.csv',
        W+'CLINICAL-BLOCKER-REVIEW.md', W+'CLINICIAN-REVIEW-v0.2.xlsx', W+'CLINICAL-REVIEW-DATASET-v0.2.csv',
        W+'CLINICAL-REGRESSION-v0.2.md', W+'CLINICAL-REPEAT-RESULTS-TEMPLATE.csv'],
    '07 - Application Testing': [E+'launch-assurance-tests-*.txt', E+'blocker-verification-tests-*.txt',
        'operations/working/issue-register.csv', W+'ISOLATED-E2E-VERIFICATION.md'],
    '08 - Operational Maintenance': [W+'OPERATIONS-AND-NHS.md', W+'recurring-register.csv',
        W+'recurring-history.csv', W+'COST-SCENARIO-INPUT.csv',
        'operations/working/maintenance-register.csv', 'operations/working/maintenance-history.csv',
        W+'OPERATIONAL-CHANGE-PROPOSAL.md', 'operations/templates/assurance-heartbeat-proposal.json'],
    '09 - Certifications and Renewals': [W+'recurring-register.csv', W+'master-document-register.csv'],
    '10 - Risk and Compliance Registers': [W+'MASTER-LAUNCH-CONTROLS.csv', W+'control-register.csv',
        W+'CANONICAL-FACTS.csv', W+'risk-register.csv', W+'evidence-register.csv', W+'CHANGE-LOG.csv'],
    '11 - Release and Deployment': ['operations/working/release-register.csv',
        'operations/templates/release-gate.csv', W+'ENGINEERING-ASSURANCE.md', W+'BLOCKER-SOURCE-RECOVERY.md'],
    '12 - NHS Readiness': [W+'OPERATIONS-AND-NHS.md'],
    '13 - Outstanding Actions and Approvals': [W+'FOUNDER-DECISIONS-AND-APPROVALS.md', W+'QUESTIONS.md',
        W+'FOUNDER-APPROVAL-GROUPS.md', W+'FOUNDER-APPROVAL-GROUPS.docx', W+'FOUNDER-ACTIONS-v0.4.md',
        W+'ADMIN-SCREENED-EXPORT.md', W+'STAGING-SCOPE-v0.4.md'],
    '14 - Automation and Verification Tools': ['AWS-AUDIT.md', 'OPERATIONS.md', 'RECURRING-COMPLIANCE.md',
        'AGENTS.md', 'scripts/aws*.py', 'scripts/*report.py', 'scripts/assurance_cost_model.py', 'scripts/export_launch_assurance.py',
        'scripts/blocker_maintenance.py', 'scripts/prepare_operational_change.py', 'scripts/assurance_schedule.py',
        'scripts/release_candidate_check.py', W+'FOUNDER-OPERATING-STANDARDS.csv', W+'VERIFIED-RENEWAL-DATES.csv',
        E+'founder-work-*.txt'],
    '15 - Historical Evidence Index': [W+'SESSION.md', E+'withheld-file-review-2026-12-04/manual-review-guide.md'],
}
RESTRICTED_ENGINEERING = [
    W+'ENGINEERING-ASSURANCE.md',W+'ISOLATED-E2E-VERIFICATION.md',W+'BLOCKER-SOURCE-RECOVERY.md',
    W+'ADMIN-SCREENED-EXPORT.md',W+'STAGING-SCOPE-v0.4.md',W+'INFRASTRUCTURE-CHANGE-MANIFEST-v0.4.csv',
    'inputs/application/assurance-patches-2026-12-04/*.patch',
    'inputs/application/assurance-patches-2026-12-04/SOURCE-HASHES.txt',
    'inputs/application/blocker-verification-2026-12-04/MANIFEST.txt',
    'inputs/application/blocker-verification-2026-12-04/frontend/session-write-fence.mjs',
    'tests/test_session_write_fence.mjs','scripts/release_candidate_check.py',
    'operations/templates/assurance-heartbeat-proposal.json',E+'founder-work-*.txt',
]
LINK = re.compile(r'\]\(([^)]+)\)')
SECRET = re.compile(rb'-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|\b(?:AKIA|ASIA)[A-Z0-9]{16}\b'
                    rb'|\bgh[pousr]_[A-Za-z0-9]{25,}\b|\bsk_live_[A-Za-z0-9]{20,}')


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def copy_group(workspace, patterns):
    paths = set()
    for pattern in patterns:
        matches = sorted(ROOT.glob(pattern))
        if not matches:
            raise FileNotFoundError(pattern)
        for source in matches:
            relative = source.relative_to(ROOT)
            if not source.is_file() or source.is_symlink() or not source.resolve().is_relative_to(ROOT):
                raise ValueError(f'Invalid export source {relative}')
            if source.suffix != '.docx' and SECRET.search(source.read_bytes()):
                raise ValueError(f'Potential credential pattern in {relative}')
            target = workspace / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            if not target.exists():
                shutil.copyfile(source, target)
            paths.add(relative.as_posix())
    return sorted(paths)


def verify_links(directory):
    total = 0
    for source in directory.rglob('*.md'):
        for link in LINK.findall(source.read_text(encoding='utf-8')):
            url = urlsplit(link)
            if url.scheme or not url.path:
                continue
            path = (source.parent / unquote(url.path)).resolve()
            if not path.is_relative_to(directory) or not path.is_file():
                raise ValueError(f'Broken packaged link in {source.relative_to(directory)}: {link}')
            total += 1
    return total


def archive(directory, zip_path, version):
    inventory = {p.relative_to(directory).as_posix(): sha256(p)
                 for p in sorted(directory.rglob('*')) if p.is_file()}
    manifest = directory / 'MANIFEST.csv'
    with manifest.open('x', encoding='utf-8', newline='') as stream:
        writer = csv.writer(stream)
        writer.writerow(('relative_path', 'export_version', 'status', 'sha256'))
        for name, digest in inventory.items():
            status = 'Draft' if 'v0.2' in name or 'ASSURANCE-DRAFT' in name else 'Provisional reference'
            writer.writerow((name, version, status, digest))
    inventory[manifest.name] = sha256(manifest)
    checked_links = verify_links(directory)
    with ZipFile(zip_path, 'x', ZIP_DEFLATED) as zipped:
        for name in inventory:
            zipped.write(directory / name, f'{directory.name}/{name}')
    # Keep Windows extraction paths below the legacy limit used by some sandboxes.
    with tempfile.TemporaryDirectory(dir=ROOT, prefix='.qa-') as temp, ZipFile(zip_path) as zipped:
        expected = {f'{directory.name}/{name}' for name in inventory}
        if set(zipped.namelist()) != expected or zipped.testzip() is not None:
            raise ValueError('Export archive structure or CRC differs from manifest')
        zipped.extractall(temp)
        extracted = Path(temp) / directory.name
        for name, digest in inventory.items():
            if sha256(extracted / name) != digest:
                raise ValueError(f'Extracted hash differs for {name}')
        if verify_links(extracted) != checked_links:
            raise ValueError('Extracted archive navigation differs')
    return len(inventory), checked_links


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--date', type=date.fromisoformat, required=True)
    parser.add_argument('--version', required=True)
    parser.add_argument('--restricted-engineering', action='store_true')
    args = parser.parse_args()
    if not re.fullmatch(r'v\d+\.\d+-provisional', args.version):
        parser.error('Use a version such as v0.1-provisional.')
    stem = f'Dentomic-Launch-Assurance-Pack-{args.date}-{args.version}'
    internal = ROOT / stem
    external = ROOT / f'Dentomic-External-Assurance-Draft-{args.date}-{args.version}'
    internal.mkdir(exist_ok=False)
    workspace = internal / 'workspace'
    directory_index = ['# Internal review copy', '', 'Start with the current launch assessment and founder decisions.',
                       'Historic register locators refer to preserved workspace evidence where it is outside this export.', '']
    for group, patterns in GROUPS.items():
        directory = internal / group
        directory.mkdir()
        covered = copy_group(workspace, patterns)
        with (directory / 'INDEX.md').open('x', encoding='utf-8') as stream:
            stream.write(f'# {group}\n\n')
            if group.startswith('09'):
                stream.write('Certificate type and expiry verification remain open. No original certificates are included.\n\n')
            for name in covered:
                stream.write(f'- [{Path(name).name}](../workspace/{quote(name)})\n')
        directory_index.append(f'- [{group}]({quote(group)}/INDEX.md)')
    (internal / 'START-HERE.md').write_text('\n'.join(directory_index)+'\n', encoding='utf-8')
    external.mkdir(exist_ok=False)
    shutil.copyfile(ROOT / W / 'EXTERNAL-ASSURANCE-DRAFT.md', external / 'EXTERNAL-ASSURANCE-DRAFT.md')
    validations = []
    outputs=[internal, external]
    if args.restricted_engineering:
        restricted=ROOT/f'Dentomic-Restricted-Engineering-{args.date}-{args.version}'
        restricted.mkdir(exist_ok=False)
        sources=copy_group(restricted,RESTRICTED_ENGINEERING)
        index=['# Restricted engineering review', '',
               'Screened engineering diffs, isolated guard, hashes and verification plans. No raw archive or deployable build.', '']
        index.extend(f'- [{Path(name).name}]({quote(name)})' for name in sources)
        (restricted/'START-HERE.md').write_text('\n'.join(index)+'\n',encoding='utf-8')
        outputs.append(restricted)
    for directory in outputs:
        zipped = directory.with_suffix(directory.suffix + '.zip')
        count, links = archive(directory, zipped, args.version)
        validations.append((zipped, count, links))
    validation = ROOT / (stem + '-VALIDATION.txt')
    with validation.open('x', encoding='utf-8') as stream:
        for zipped, count, links in validations:
            line = f'{zipped.name} | SHA-256 {sha256(zipped)} | {count} members | {links} relative links'
            print(line, file=stream)
            print(line)
        print('CRC, extraction, all entry hashes and relative Markdown navigation passed. Word layout and functional application evidence remain open.', file=stream)


if __name__ == '__main__':
    main()
