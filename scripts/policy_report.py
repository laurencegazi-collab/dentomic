"""Validate the draft policy register and identify reviews prompted by changed files."""

import argparse
import csv
from datetime import date
from pathlib import Path
import re
from zipfile import BadZipFile, ZipFile
from xml.etree import ElementTree


ROOT = Path(__file__).resolve().parents[1]
WORD = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
PATH_TOPICS = (
    (r'bedrock|ai-policy|lambda/ai|model|config|app-stack', 'inference transfers suppliers security clinical release'),
    (r'speechmatics|transcrib|audio|supplier', 'asr transfers suppliers retention logging clinical'),
    (r'purge|retention|lambda/data|backup|app-stack', 'retention recovery rights security'),
    (r'auth|signin|signup|aws-shim|app-stack|iam', 'security transfers privacy'),
    (r'perio|workspace|template|referral|app\.js|consent|index\.html', 'privacy clinical release logging'),
    (r'policy|policies|terms|privacy|dpa|register', 'governance privacy contracts'),
    (r'breach|incident|logging|cloudwatch', 'incidents logging recovery privacy'),
    (r'package|lock|requirements|tests/', 'release security'),
)
DANGEROUS_CLAIMS = re.compile(
    r'\b(?:all (?:practice|patient) data is deleted within (?:7|seven) days|'
    r'all (?:practice|patient) data (?:remains|stays) in the uk|'
    r'we guarantee zero retention|we never use patient data to train)\b', re.I
)


def read_csv(relative):
    with (ROOT / relative).open(encoding='utf-8-sig', newline='') as stream:
        return list(csv.DictReader(stream))


def terms(value):
    return set(value.split())


def changed_topics(paths):
    result = set()
    for path in paths:
        normalised = path.replace('\\', '/').lower()
        matches = set().union(*(terms(topics) for pattern, topics in PATH_TOPICS
                                if re.search(pattern, normalised)))
        result.update(matches or {'unmapped'})
    return result


def document_contains(path, source_text, title, version):
    """Check exported paragraphs against the maintained source without loading Word."""
    with ZipFile(path) as package:
        doc = ElementTree.fromstring(package.read('word/document.xml'))
    lines = [''.join(t.text or '' for t in p.iter(WORD + 't')) for p in doc.iter(WORD + 'p')]
    expected = [line.removeprefix('## ').removeprefix('# ').replace(' | ', '. ')
                for line in source_text.splitlines() if line.strip()]
    return lines == expected and title in lines and any(f'DRAFT v{version}' in line for line in lines)


def validate(policies, known_controls, known_evidence, as_of):
    errors = []
    seen = set()
    for policy in policies:
        id_ = policy['policy_id']
        if not id_ or id_ in seen:
            errors.append(f'{id_ or "[blank]"} duplicate or missing policy ID')
        seen.add(id_)
        for field, known in (('controls', known_controls), ('evidence_ids', known_evidence)):
            missing = terms(policy[field]) - known
            if missing:
                errors.append(f'{id_} unknown {field} {", ".join(sorted(missing))}')
        for field in ('owner', 'reviewers', 'review_interval', 'triggers', 'evidence_required', 'topics'):
            if not policy[field].strip():
                errors.append(f'{id_} missing {field}')
        if policy['status'] == 'Draft' and policy['approval_date']:
            errors.append(f'{id_} draft carries an approval date')
        dates = {}
        for field in ('approval_date', 'last_review', 'next_review'):
            if policy[field]:
                try:
                    dates[field] = date.fromisoformat(policy[field])
                except ValueError:
                    errors.append(f'{id_} invalid date in {field}')
        if dates.get('last_review', as_of) > as_of or (
            'next_review' in dates and dates['next_review'] < dates.get('last_review', date.min)
        ):
            errors.append(f'{id_} inconsistent review dates')
        source, output = (ROOT / policy[key] for key in ('source_path', 'word_path'))
        if not source.is_file() or not output.is_file():
            errors.append(f'{id_} missing source or Word export')
            continue
        source_text = source.read_text(encoding='utf-8')
        if DANGEROUS_CLAIMS.search(source_text):
            errors.append(f'{id_} flagged absolute claim in source')
        try:
            if not document_contains(output, source_text, f"{id_} {policy['title']}", policy['version']):
                errors.append(f'{id_} Word export differs from source or register')
        except (OSError, ValueError, KeyError, BadZipFile, ElementTree.ParseError):
            errors.append(f'{id_} unreadable Word export')
    return errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--as-of', type=date.fromisoformat, default=date.today())
    parser.add_argument('--changed-topic', action='append', default=[])
    parser.add_argument('--changed-path', action='append', default=[])
    args = parser.parse_args()
    policies = read_csv('compliance/working/policy-register.csv')
    controls = {r['control_id'] for r in read_csv('compliance/working/control-register.csv')}
    evidence = {r['evidence_id'] for r in read_csv('compliance/working/evidence-register.csv')}
    errors = validate(policies, controls, evidence, args.as_of)
    facts_path = ROOT / 'compliance/working/CANONICAL-FACTS.csv'
    if facts_path.is_file():
        known_policies = {row['policy_id'] for row in policies}
        seen_facts = set()
        for fact in read_csv('compliance/working/CANONICAL-FACTS.csv'):
            id_ = fact['fact_id']
            if id_ in seen_facts or not id_:
                errors.append(f'{id_} duplicate or missing canonical fact ID')
            seen_facts.add(id_)
            if terms(fact['policy_dependencies']) - known_policies or fact['evidence'] not in evidence:
                errors.append(f'{id_} unresolved policy or evidence dependency')
            if not fact['state'] or not fact['open_verification']:
                errors.append(f'{id_} missing evidence state or verification limit')
    topics = set(args.changed_topic) | changed_topics(args.changed_path)
    for row in policies:
        due = row['next_review']
        due_flag = 'review date unassigned' if not due else f'next review {due}'
        if due and due <= args.as_of.isoformat():
            due_flag += ' (due)'
        if topics & terms(row['topics']) or 'unmapped' in topics:
            print(f"{row['policy_id']} | REVIEW CHANGE | {row['owner']}")
        print(f"{row['policy_id']} | {row['status']} | {due_flag}")
    for error in errors:
        print(error)
    print(f'{len(policies)} entries, {len(errors)} validation errors.')
    return int(bool(errors))


if __name__ == '__main__':
    raise SystemExit(main())
