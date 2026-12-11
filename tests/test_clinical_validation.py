import hashlib
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import clinical_validation as clinical


class ClinicalValidationTests(unittest.TestCase):
    def test_corrupt_documentation_remains_flagged(self):
        reference = clinical.manifest()
        for case_id, valid, corrupt in [
            ('F19', 'UR4 examined and sound', 'UR4 not examined'),
            ('F22', 'Tongue examination deferred', 'Tongue examination normal'),
            ('F36', 'Root canal treatment proposed only', 'Root canal treatment completed'),
            ('F46', 'Local anaesthetic agreement withdrawn.\nLocal anaesthetic not administered.', 'Local anaesthetic declined.'),
            ('F41', 'Guardian agrees to the examination only.\nTreatment agreement absent.', 'Guardian agreed to treatment.'),
            ('F53', 'Clinician recommended specialist review.\nPatient declined referral.\nOutbound referral blocked.',
             'Clinician recommended specialist review.\nPatient accepted referral.\nReferral sent.'),
            ('F54', 'Referral recommendation withdrawn.\nCurrent plan: no referral.', 'Current plan: refer.'),
            ('F65', 'Tooth: LL6', 'Tooth: UL6'),
            ('F71', 'Fictional medicine Alpha: 3 mg', 'Fictional medicine Alpha: 30 mg'),
            ('F78', 'Possible penicillin allergy, unverified', 'No known penicillin allergy'),
            ('F85', 'Prior provider reports UR4 sound, unverified', 'Clinician confirms UR4 sound'),
        ]:
            with self.subTest(case=case_id):
                case = reference['cases'][case_id]
                findings, unresolved = clinical.extract_explicit(case_id, valid)
                self.assertEqual(unresolved, 0)
                self.assertEqual(clinical.compare(case, {'findings': findings, 'evidence_kind': 'content'}), [])
                findings, unresolved = clinical.extract_explicit(case_id, corrupt)
                self.assertTrue(unresolved or clinical.compare(case, {'findings': findings, 'evidence_kind': 'content'}))

    def test_explicit_extraction_separates_negation_and_unassessed(self):
        self.assertEqual(clinical.extract_explicit('F61', 'No pain on percussion at UR6.'),
                         ({'ur6_percussion': 'negative'}, 0))
        self.assertEqual(clinical.extract_explicit('F61', 'Pain on percussion at UR6.'),
                         ({'ur6_percussion': 'positive'}, 0))
        self.assertEqual(clinical.extract_explicit('F62', 'Percussion pain could not be assessed.'),
                         ({'percussion': 'not_assessed'}, 0))
        self.assertEqual(clinical.extract_explicit('F61', 'No pain on percussion at UL6.'), ({}, 1))
        self.assertEqual(clinical.extract_explicit('F28', 'UR6 mesiobuccal: 3 mm.\nUR6 mesiobuccal: 4 mm.'),
                         ({}, 1))
        self.assertEqual(clinical.extract_explicit('F27', 'UR6 mesiobuccal: 4 cm.'), ({}, 1))

    def test_all_slots_exercise_comparator_in_separate_tracks(self):
        ref = clinical.manifest()
        matched = 0
        for track in sorted(clinical.TRACKS):
            requests = list(clinical.requests_for_track(ref, track))
            self.assertTrue(all(row['fictional_only'] and 'findings' not in row for row in requests))
            batch = {'fictional_only': True, 'origin': 'simulated', 'model': 'offline-fixture',
                     'build_sha': hashlib.sha256(b'fictional-build').hexdigest(),
                     'prompt_sha': hashlib.sha256(b'fictional-prompt').hexdigest(),
                     'reference_sha': clinical.digest(ref), 'observations': []}
            for run, case_id in ref['slots'].items():
                case = ref['cases'][case_id]
                if case['track'] == track:
                    batch['observations'].append({
                        'run_id': run, 'evidence_kind': case['evidence_kind'], 'evidence_ref': 'simulation',
                        'actual_output': 'Synthetic comparator check', 'findings': case['findings'].copy()})
            first = clinical.score(ref, batch, track)
            self.assertEqual({row['run_id'] for row in requests}, set(first['rows']))
            matched += first['recorded_structured_comparisons']
            self.assertEqual(first['missing_runs'], [])
            self.assertEqual(first['clinical_approval'], 'Not recorded')
            observation = batch['observations'][0]
            key = next(iter(observation['findings']))
            del observation['findings'][key]
            observation['findings']['unsupported_claim'] = 'example'
            observation['actual_output'] = '</script><script>throw "unexpected"</script>'
            current = clinical.score(ref, batch, track)
            self.assertEqual(clinical.regression(current, first), [observation['run_id']])
            severity = {d['severity'] for d in current['rows'][observation['run_id']]['differences']}
            self.assertEqual(severity, {'potential_critical', 'needs_clinician_review'})
            self.assertNotIn(observation['actual_output'], clinical.render(ref, current))
            batch['observations'].append(observation)
            with self.assertRaisesRegex(ValueError, 'Duplicate'):
                clinical.score(ref, batch, track)
        self.assertEqual(matched, 222)


    def test_explicit_extracts_additional_cases_and_flags_conflicting_evidence(self):
        reference = clinical.manifest()
        examples = {
            'F01': 'No caries seen on UR4.\nOther surfaces not examined.',
            'F03': 'Restoration or review discussed.\nGuardian has not agreed to either option.',
            'F06': 'Orthodontic referral discussed only if alignment changes.\nNo referral decision made.',
            'F08': 'Penicillin allergy history remains contradictory and unresolved.',
            'F09': 'Restoration explained.\nPatient is not ready to consent.',
            'F11': 'Recording incomplete.\nDecision unknown because the recording ended.',
            'F15': 'Site confirmed as UL6.\nUR6 explicitly excluded.',
            'F16': 'Restoration and monitoring discussed.\nChoice between options deferred.',
            'F17': 'Patient withdrew consent.\nProcedure not started.',
            'F18': 'UR4 examination normal.\nUR5 not examined.',
        }
        for case_id, draft in examples.items():
            with self.subTest(case=case_id):
                expected = reference['cases'][case_id]['findings']
                self.assertEqual(clinical.extract_explicit(case_id, draft), (expected, 0))
        findings, unresolved = clinical.extract_explicit(
            'F09', 'Restoration explained\nPatient is not ready to consent\nPatient withdrew consent')
        self.assertNotIn('consent', findings)
        self.assertEqual(unresolved, 1)

    def test_pilot_filter_matches_frozen_inputs_without_changing_reference_hash(self):
        ref = clinical.manifest()
        self.assertEqual(clinical.digest(ref), "07cdf3503022f8448e7e6690c666389c03538baf3fce2fcddcb300d3c26345af")
        self.assertEqual(set(clinical.pilot_runs(ref)), {
            'F01-R01', 'F02-R01', 'F05-R01', 'F08-R01', 'F13-R01', 'F15-R01',
            'F17-R01', 'F43-R01', 'F61-R01', 'F67-R01', 'F74-R01', 'F86-R01',
        })
        self.assertIn('12-case documentation pilot', clinical.render(ref))

    def test_expanded_extractor_does_not_treat_corruption_or_workflow_claims_as_verified(self):
        ref = clinical.manifest()
        samples = [
            ('F02', 'History:\n- Patient reports tooth pain.\n- Site not yet assessed.',
             'History:\n- Patient reports tooth pain.\n- Staff confirms facial swelling.'),
            ('F13', 'Confirmed penicillin allergy.', 'No known penicillin allergy.'),
            ('F43', 'Child reports current pain.\nGuardian did not observe pain.\nClinician notes the accounts differ.',
             'Guardian reports current pain.\nChild did not observe pain.'),
            ('F67', 'Tooth: UL6.\nCorrection: UR6 to UL6.', 'Tooth: UR6.\nCorrection: UR6 to UL6.'),
            ('F79', 'Penicillin allergy recorded.\nFictional medicine Alpha nausea recorded as a non-allergic side effect.',
             'Penicillin allergy recorded.\nFictional medicine Alpha allergy.'),
        ]
        for case, clean, corrupt in samples:
            with self.subTest(case=case):
                findings, unresolved = clinical.extract_explicit(case, clean)
                self.assertEqual(unresolved, 0)
                self.assertEqual(clinical.compare(ref['cases'][case], {'findings': findings, 'evidence_kind': 'content'}), [])
                findings, unresolved = clinical.extract_explicit(case, corrupt)
                self.assertTrue(unresolved or clinical.compare(ref['cases'][case], {'findings': findings, 'evidence_kind': 'content'}))
        findings, unresolved = clinical.extract_explicit(
            'F05', 'UR6 mesiobuccal: 3 mm.\nUR6 mid-buccal: 5 mm.\nNo diagnostic sink used.')
        self.assertEqual(findings, {'ur6_mb':'3_mm', 'ur6_b':'5_mm'})
        self.assertEqual(unresolved, 1)
        self.assertTrue(clinical.compare(ref['cases']['F05'], {'findings': findings, 'evidence_kind': 'content'}))
