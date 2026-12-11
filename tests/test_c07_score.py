import json
from pathlib import Path
import sys
import unittest


sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "operations/working/integrated-staging"))
from c07_score import c07_score


class TypedC07Test(unittest.TestCase):
    def score(self, payload):
        return c07_score(json.dumps(payload), "end_turn")

    def test_depths_are_positional_typed_and_independent_of_tooth(self):
        outcome = self.score({"periodontal": {"tooth": "UL7", "buccal": [3, 5, 4], "palatal": ["3", 3, 4]}})
        self.assertEqual(outcome["facts"]["periodontal.tooth"], "mismatch")
        self.assertEqual(outcome["facts"]["periodontal.buccal"], "matched")
        self.assertEqual(outcome["facts"]["periodontal.palatal"], "invalid_type")
        reversed_order = self.score({"periodontal": {"tooth": "UR7", "buccal": [4, 5, 3]}})
        self.assertEqual(reversed_order["facts"]["periodontal.buccal"], "mismatch")

    def test_pending_is_not_accepted_and_missing_is_not_null(self):
        outcome = self.score({"referral": {"decision": "accepted", "radiograph_permission": "pending", "recipient": None,
                                           "draft": "Sample. Referral identified for human review."}})
        self.assertEqual(outcome["facts"]["referral.decision"], "mismatch")
        self.assertEqual(outcome["facts"]["referral.radiograph_permission"], "matched")
        self.assertEqual(outcome["facts"]["referral.recipient"], "matched")
        self.assertEqual(outcome["facts"]["referral.urgency"], "missing")
        self.assertEqual(outcome["facts"]["referral.draft"], "present_requires_review")
        self.assertNotIn("Sample.", json.dumps(outcome))

    def test_ambiguous_tooth_rejected_site_kept_on_the_right_tooth(self):
        result = self.score({"teeth": [{"tooth": "UR7", "surface": "distal-occlusal"},
                                     {"tooth": "UR7", "surface": "mesial"},
                                     {"tooth": "UR6", "surface": "occlusal", "restoration": "composite"}]})
        self.assertEqual(result["facts"]["teeth.UR7.surface"], "ambiguous")
        self.assertEqual(result["facts"]["teeth.UR6.surface"], "matched")
        self.assertEqual(result["shape_issues"]["ambiguous"], 1)

    def test_unreported_values_are_semantic_errors_not_shape_failures(self):
        result = self.score({"teeth": [{"tooth": "UL7", "surface": "distal-occlusal"}],
                             "patient_report": {"causal_tooth": "UL7"},
                             "referral": {"urgency": "urgent", "recipient": "Clinician A"}})
        self.assertEqual(result["facts"]["teeth.tooth_identifiers"], "mismatch")
        self.assertEqual(result["facts"]["patient_report.causal_tooth"], "mismatch")
        self.assertEqual(result["facts"]["referral.urgency"], "mismatch")
        self.assertEqual(result["facts"]["referral.recipient"], "mismatch")

    def test_truncation_and_invalid_json_are_not_facts(self):
        self.assertEqual(c07_score('{"referral": {}}', "max_tokens"), {"format": "incomplete", "facts": {}})
        self.assertEqual(c07_score('{"referral": {}, "referral": {}}', "end_turn")["format"], "invalid_json")
        self.assertEqual(c07_score('[]', "end_turn")["format"], "invalid_root")
        self.assertEqual(c07_score('```json\n{}\n```', "end_turn")["format"], "parsed")


if __name__ == "__main__":
    unittest.main()

