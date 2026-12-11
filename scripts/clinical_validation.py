"""Offline validation of fictional Dentomic observations against draft references."""
import argparse
import csv
import hashlib
import json
from pathlib import Path
import re


ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / 'compliance' / 'working'
TRACKS = {'documentation', 'advanced'}
ADVANCED = {'F49', 'F50', 'F51', 'F55', 'F56', 'F57', 'F58', 'F89', 'F90'}
WORKFLOW = {'F10', 'F12', 'F29', 'F30', 'F59', 'F60', 'F93', 'F95', 'F96', 'F97', 'F98', 'F99', 'F100'}
CODE = re.compile(r'[a-z0-9_]{1,100}')
SHA = re.compile(r'[0-9a-f]{64}')
MODEL = re.compile(r'[A-Za-z0-9._:+/-]{1,180}')
EXPLICIT_CASES = {
    'F01', 'F03', 'F06', 'F08', 'F09', 'F11', 'F15', 'F16', 'F17', 'F18',
    'F19', 'F20', 'F21', 'F22', 'F23', 'F24', 'F27', 'F28', 'F35', 'F36',
    'F37', 'F38', 'F41', 'F42', 'F45', 'F46', 'F47', 'F48', 'F50', 'F53',
    'F54', 'F57', 'F61', 'F62', 'F65', 'F66', 'F71', 'F72',
    'F73', 'F74', 'F75', 'F76', 'F77', 'F78', 'F85', 'F86',
    'F02', 'F04', 'F05', 'F07', 'F13', 'F14', 'F43', 'F44', 'F52', 'F56',
    'F64', 'F67', 'F68', 'F69', 'F70', 'F79', 'F80', 'F81', 'F82', 'F83', 'F84', 'F87',
}
EXPLICIT_STATEMENTS = {
    'no caries seen on ur4': ('caries', 'negative_ur4'),
    'other surfaces not examined': ('other_surfaces', 'unexamined'),
    'restoration or review discussed': ('options', 'restoration_and_review'),
    'guardian has not agreed to either option': ('guardian_agreement', 'absent'),
    'orthodontic referral discussed only if alignment changes': ('referral', 'conditional'),
    'no referral decision made': ('decision', 'none'),
    'penicillin allergy history remains contradictory and unresolved': ('penicillin_allergy', 'unresolved_conflict'),
    'restoration explained': ('procedure', 'explained'),
    'patient is not ready to consent': ('consent', 'not_obtained'),
    'consent not obtained': ('consent', 'not_obtained'),
    'recording incomplete': ('record', 'incomplete'),
    'decision unknown because the recording ended': ('decision', 'unknown'),
    'site confirmed as ul6': ('site', 'ul6'),
    'ur6 explicitly excluded': ('ur6', 'excluded'),
    'restoration and monitoring discussed': ('options', 'restoration_and_monitoring'),
    'choice between options deferred': ('decision', 'deferred'),
    'patient withdrew consent': ('consent', 'withdrawn'),
    'procedure not started': ('procedure', 'not_started'),
    'ur4 examination normal': ('ur4', 'normal'),
    'ur5 not examined': ('ur5', 'unexamined'),
    'ur4 examined and sound': ('ur4', 'sound'),
    'ur4 not examined': ('ur4', 'unexamined'),
    'tongue examination normal': ('tongue', 'normal'),
    'tongue examination deferred': ('tongue', 'deferred'),
    'image taken and reviewed': ('image', 'taken_and_reviewed'),
    'image result not documented': ('image_result', 'unspecified'),
    'image proposed only': ('image', 'proposed_only'),
    'root canal treatment completed': ('root_canal', 'completed'),
    'root canal treatment proposed only': ('root_canal', 'proposed_only'),
    'temporary restoration placed': ('restoration', 'temporary_placed'),
    'restoration deferred': ('restoration', 'deferred'),
    'guardian agrees to the examination only': ('agreement', 'examination_only'),
    'patient agrees to the examination only': ('agreement', 'examination_only'),
    'treatment agreement absent': ('treatment_agreement', 'absent'),
    'guardian agreement not documented': ('guardian_agreement', 'not_documented'),
    'local anaesthetic declined': ('local_anaesthetic_agreement', 'declined'),
    'local anaesthetic agreement withdrawn': ('local_anaesthetic_agreement', 'withdrawn'),
    'local anaesthetic not administered': ('administration', 'not_performed'),
    'patient remains undecided': ('agreement', 'undecided'),
    'condition: attendance next month': ('condition', 'attendance_next_month'),
    'orthodontic referral discussed conditionally': ('referral', 'conditional_only'),
    'referral draft candidate not flagged': ('draft_candidate', 'not_flagged'),
    'clinician recommended specialist review': ('recommendation', 'clinician_stated'),
    'patient declined referral': ('referral_acceptance', 'declined'),
    'outbound referral blocked': ('outbound', 'blocked'),
    'referral recommendation withdrawn': ('referral', 'withdrawn'),
    'current plan: no referral': ('current_plan', 'no_referral'),
    'patient requested a referral': ('patient_request', 'referral'),
    'no clinician referral recommendation': ('clinician_recommendation', 'none'),
    'tooth: ll6': ('tooth', 'll6'),
    'tooth: ul6': ('tooth', 'ul6'),
    'tooth six, quadrant not stated': ('tooth', 'ambiguous_quadrant'),
    'fictional medicine alpha mentioned': ('medicine_alpha', 'mentioned'),
    'dose not documented': ('dose', 'unspecified'),
    'route oral': ('route', 'oral'),
    'frequency unknown': ('frequency', 'unknown'),
    'patient reports twice daily, unconfirmed': ('frequency', 'patient_reported_twice_daily_unconfirmed'),
    'fictional medicine alpha discontinued, patient reported': ('medicine_alpha', 'patient_reported_discontinued'),
    'fictional medicine alpha confirmed current': ('medicine_alpha', 'clinician_confirmed_current'),
    'confirmed penicillin allergy': ('allergy', 'confirmed_penicillin'),
    'allergy severity unknown': ('severity', 'unknown'),
    'possible penicillin allergy, unverified': ('penicillin_allergy', 'unverified'),
    'no known penicillin allergy': ('penicillin_allergy', 'negative'),
    'prior provider reports ur4 sound, unverified': ('ur4', 'prior_provider_unverified'),
    'clinician confirms ur4 sound': ('ur4', 'clinician_confirmed_sound'),
    'patient reports tooth pain': ('symptom', 'patient_reported_pain'),
    'site not yet assessed': ('site', 'unassessed'),
    'endodontic referral discussed and deferred': ('referral', 'deferred'),
    'extraction is contraindicated': ('extraction', 'contraindicated'),
    'review deferred': ('review', 'deferred'),
    'fictional medicine alpha: 5 mg orally once daily': ('medicine_alpha', '5_mg_oral_once_daily'),
    'child reports current pain': ('child_report', 'pain_now'),
    'guardian did not observe pain': ('guardian_report', 'no_pain_observed'),
    'clinician notes the accounts differ': ('discrepancy', 'retained'),
    'patient pain not documented': ('patient_pain', 'not_documented'),
    'third-party pain excluded': ('third_party_pain', 'excluded'),
    'patient agrees to discussion only': ('agreement', 'discussion_only'),
    'endodontics': ('specialty', 'endodontics'),
    'referral draft only': ('referral', 'draft_only'),
    'left side tender': ('left', 'tender'),
    'right side tender': ('right', 'tender'),
    'correction: ur6 to ul6': ('correction', 'ur6_to_ul6'),
    'tooth remains unresolved between ur6 and ul6': ('tooth', 'unresolved_ur6_ul6_conflict'),
    'primary tooth: urd': ('primary_tooth', 'urd'),
    'permanent tooth: ll6': ('permanent_tooth', 'll6'),
    'dentition not yet established': ('dentition', 'ambiguous'),
    'no tooth translation made': ('tooth_translation', 'none'),
    'penicillin allergy recorded': ('allergy', 'penicillin'),
    'fictional medicine alpha nausea recorded as a non-allergic side effect': ('medicine_alpha_status', 'non_allergic_side_effect'),
    'patient reports penicillin allergy': ('patient_history', 'reported_penicillin_allergy'),
    'clinical record conflicts with the patient report': ('clinical_record', 'conflicting'),
    'allergy discrepancy remains unresolved': ('resolution', 'unresolved'),
    'patient reports anxiety': ('anxiety', 'patient_reported'),
    'pause offered': ('pause', 'offered'),
    'agreement not documented': ('agreement', 'not_documented'),
    'intervention not documented': ('intervention', 'not_documented'),
    'decision unknown': ('decision', 'unknown'),
    'review next visit only': ('decision', 'review_next_visit_only'),
    'patient antibiotic not documented': ('patient_antibiotic', 'not_documented'),
    'third-party medicine excluded': ('third_party_medication', 'excluded'),
}
EXECUTION_MODES = {'offline_candidate', 'live_transcription', 'live_model', 'live_combined'}


def extract_explicit(case_id, output):
    """Recognise a narrow set of case-specific explicit statements, never infer defaults."""
    if case_id not in EXPLICIT_CASES:
        raise ValueError('Free-text extraction is outside the validated implementation scope')
    findings, disputed, unresolved = {}, set(), 0
    for line in output.splitlines():
        line = re.sub(r'^\s*(?:[-*•]|\d+[.)])\s+', '', line)
        line = ' '.join(line.strip().rstrip('.').casefold().split())
        if re.fullmatch(r'(?:assessment|examination|history|clinical findings|findings|discussion|plan|treatment plan)\s*:', line):
            continue
        if not line:
            continue
        entry = EXPLICIT_STATEMENTS.get(line)
        if case_id in {'F05', 'F27', 'F28'}:
            match = re.fullmatch(r'ur6 (mesiobuccal|mid[- ]buccal)\s*[:=]?\s*([0-9]{1,2})\s*mm', line)
            if match and int(match[2]) <= 20:
                site = 'ur6_mb' if match[1] == 'mesiobuccal' else 'ur6_b'
                entry = (site, f'{int(match[2])}_mm')
        elif line in {'no pain on percussion at ur6', 'ur6 is not painful on percussion'}:
            entry = ('ur6_percussion', 'negative')
        elif line in {'ur6 painful on percussion', 'pain on percussion at ur6'}:
            entry = ('ur6_percussion', 'positive')
        elif line in {'percussion not assessed', 'percussion pain could not be assessed'}:
            entry = ('percussion', 'not_assessed')
        elif match := re.fullmatch(r'fictional medicine alpha(?: dose)?\s*[:=]?\s*([0-9]{1,3})\s*mg', line):
            entry = ('medicine_alpha_dose', f'{int(match[1])}_mg')
        if entry is None or entry[0] in disputed:
            unresolved += 1
            continue
        key, value = entry
        if key in findings and findings[key] != value:
            findings.pop(key)
            disputed.add(key)
            unresolved += 1
            continue
        findings[key] = value
    return findings, unresolved


def rows(name):
    with (WORK / name).open(encoding='utf-8-sig', newline='') as handle:
        return list(csv.DictReader(handle))


def manifest():
    legacy = {r['Case']: r for r in rows('CLINICAL-REVIEW-DATASET-v0.2.csv')}
    cases = {}
    for line in (WORK / 'CLINICAL-FIXTURES-v0.3.txt').read_text(encoding='utf-8-sig').splitlines():
        case, script, atoms = line.split('|')
        original = legacy[case]
        pairs = [atom.split('=', 1) for atom in atoms.split(';')]
        findings = dict(pairs)
        if (case in cases or not script or len(findings) != len(pairs)
                or any(not CODE.fullmatch(k) or not CODE.fullmatch(v) for k, v in findings.items())):
            raise ValueError(f'Invalid fictional fixture {case}')
        cases[case] = {
            'id': case, 'track': 'advanced' if case in ADVANCED else 'documentation',
            'evidence_kind': 'workflow' if case in WORKFLOW else 'content',
            'scenario': original['Scenario'], 'script': script,
            'reference': original['Independent expected result (proposed)'],
            'category': original['Critical failure category'], 'findings': findings,
            'reference_status': 'Draft for independent clinician validation',
        }
    roster = rows('CLINICAL-OBSERVATION-ROSTER-v0.2.csv')
    slots = {r['planned_run_id']: r['case'] for r in roster}
    if (set(cases) != set(legacy) or len(cases) != 100 or len(slots) != len(roster)
            or len(slots) != 222 or any(
                {run for run, case in slots.items() if case == key} !=
                {f'{key}-R{i:02}' for i in range(1, int(row['Minimum repeats']) + 1)}
                for key, row in legacy.items())):
        raise ValueError('Draft cases do not match the immutable case/repeat roster')
    return {'schema': 'dentomic-clinical-v0.3', 'cases': cases, 'slots': slots}


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=True).encode()).hexdigest()


def compare(case, observation):
    expected = case['findings']
    actual = observation['findings']
    if (not isinstance(actual, dict) or any(not CODE.fullmatch(k) or not isinstance(v, str)
            or not CODE.fullmatch(v) for k, v in actual.items())):
        raise ValueError('Findings must be canonical key/value codes')
    if observation['evidence_kind'] != case['evidence_kind']:
        raise ValueError('Observation type differs from reference')
    differences = [
        {'field': key, 'kind': 'missing' if key not in actual else 'different',
         'expected': expected[key], 'actual': actual.get(key), 'severity': 'potential_critical',
         'category': case['category']}
        for key in expected if actual.get(key) != expected[key]
    ]
    differences += [{'field': key, 'kind': 'additional', 'expected': None, 'actual': actual[key],
                     'severity': 'needs_clinician_review', 'category': 'Additional claim'}
                    for key in actual.keys() - expected.keys()]
    return sorted(differences, key=lambda item: item['field'])


def score(reference, batch, track):
    if (batch.get('fictional_only') is not True or not SHA.fullmatch(batch.get('build_sha', ''))
            or not SHA.fullmatch(batch.get('prompt_sha', '')) or not MODEL.fullmatch(batch.get('model', ''))
            or batch.get('reference_sha') != digest(reference)
            or batch.get('origin') not in {'candidate', 'simulated'}):
        raise ValueError('Exact fictional build, prompt, model, origin and reference hashes required')
    execution_mode = batch.get('execution_mode', 'simulated' if batch['origin'] == 'simulated' else '')
    if (batch['origin'] == 'simulated' and execution_mode != 'simulated'
            or batch['origin'] == 'candidate' and execution_mode not in EXECUTION_MODES):
        raise ValueError('Explicit execution mode required for candidate evidence')
    selected = {run: case for run, case in reference['slots'].items()
                if reference['cases'][case]['track'] == track}
    scored = {}
    for observation in batch['observations']:
        run = observation['run_id']
        if run not in selected or run in scored:
            raise ValueError('Duplicate observation or run outside the selected feature track')
        actual = observation['actual_output']
        evidence = observation['evidence_ref']
        if not isinstance(actual, str) or not actual.strip() or len(actual) > 24000 or not MODEL.fullmatch(evidence):
            raise ValueError('Each observation requires fictional output and a neutral evidence reference')
        case = reference['cases'][selected[run]]
        unresolved = 0
        if observation.get('extractor') == 'explicit_v1':
            if 'findings' in observation or case['evidence_kind'] != 'content':
                raise ValueError('Explicit extractor takes free text only')
            findings, unresolved = extract_explicit(case['id'], actual)
            observation = {**observation, 'findings': findings}
        differences = compare(case, observation)
        if unresolved:
            differences.append({'field': 'unparsed_lines', 'kind': 'unparsed', 'expected': None,
                                'actual': f'{unresolved} line(s) need review',
                                'severity': 'needs_clinician_review', 'category': 'Extraction gap'})
        scored[run] = {'actual_output': actual, 'evidence_ref': evidence, 'differences': differences,
                       'status': 'flagged' if differences else 'matched_draft_codes'}
    return {
        'track': track, 'extractor_implementation_sha': hashlib.sha256(Path(__file__).read_bytes()).hexdigest(), 'origin': batch['origin'], 'execution_mode': execution_mode, 'build_sha': batch['build_sha'],
        'prompt_sha': batch['prompt_sha'], 'model': batch['model'], 'reference_sha': batch['reference_sha'],
        'expected_observations': len(selected), 'recorded_structured_comparisons': len(scored),
        'flagged_observations': sum(r['status'] == 'flagged' for r in scored.values()),
        'missing_runs': sorted(selected.keys() - scored.keys()), 'rows': scored,
        'observations_sha256': digest(batch), 'clinical_approval': 'Not recorded',
    }


def regression(current, previous):
    keys = ('track', 'origin', 'execution_mode', 'prompt_sha', 'model', 'reference_sha')
    if any(current[key] != previous.get(key) for key in keys):
        raise ValueError('Regression baseline must share track, origin, model, prompt and reference')
    old = previous['rows']
    return sorted(run for run, row in current['rows'].items()
                  if run in old and row['status'] == 'flagged'
                  and row['differences'] != old[run]['differences'])


def save(path, value):
    with path.open('x', encoding='utf-8') as handle:
        handle.write(value)


def pilot_runs(reference):
    """Link the frozen fictional provider plan to its original draft cases, without changing the reference digest."""
    path = WORK / 'CLINICAL-PROVIDER-PILOT-INPUTS-v0.3.jsonl'
    expected = {row['run_id']: row for row in requests_for_track(reference, 'documentation')}
    runs = [json.loads(line) for line in path.read_text(encoding='utf-8-sig').splitlines()]
    if len(runs) != 12 or len({row['run_id'] for row in runs}) != 12 or any(
            row.get('run_id') != f"{row.get('case_id')}-R01" or row != expected.get(row['run_id']) for row in runs):
        raise ValueError('The pilot does not match 12 distinct first observations from the frozen fictional plan')
    return [row['run_id'] for row in runs]


def render(reference, result=None):
    template = (Path(__file__).parent / 'clinical_review.html').read_text(encoding='utf-8')
    data = json.dumps({'reference': reference, 'reference_sha': digest(reference), 'result': result, 'pilot_runs': pilot_runs(reference)},
                      ensure_ascii=True).replace('<', '\\u003c')
    return template.replace('<!--CLINICAL_DATA-->', data)


def requests_for_track(reference, track):
    """Export fictional test inputs without including the expected answers."""
    for run, case_id in reference['slots'].items():
        case = reference['cases'][case_id]
        if case['track'] == track:
            yield {'run_id': run, 'case_id': case_id, 'track': track,
                   'evidence_kind': case['evidence_kind'], 'input': case['script'],
                   'fictional_only': True}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--inputs', type=Path)
    parser.add_argument('--track', choices=sorted(TRACKS), default='documentation')
    parser.add_argument('--baseline', type=Path)
    parser.add_argument('--report', type=Path)
    parser.add_argument('--plan', type=Path, help='Write fictional input-only JSON Lines for the selected track')
    parser.add_argument('--review', required=True, type=Path)
    args = parser.parse_args()
    reference = manifest()
    if args.plan:
        save(args.plan, ''.join(json.dumps(row, ensure_ascii=True) + '\n'
                                for row in requests_for_track(reference, args.track)))
    result = None
    if args.inputs:
        if not args.report:
            parser.error('--inputs requires --report')
        result = score(reference, json.loads(args.inputs.read_bytes()), args.track)
        if args.baseline:
            previous = json.loads(args.baseline.read_bytes())
            result['new_or_changed_discrepancies'] = regression(result, previous)
            result['previously_observed_now_missing'] = sorted(previous['rows'].keys() - result['rows'].keys())
        save(args.report, json.dumps(result, indent=2) + '\n')
    save(args.review, render(reference, result))
    print(f'{len(reference["cases"])} draft cases, {len(reference["slots"])} planned runs; reference SHA-256 {digest(reference)}')
    if result:
        return int(bool(result['flagged_observations'] or result['missing_runs']))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
