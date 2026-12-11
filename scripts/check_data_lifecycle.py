"""Check the evidence-bound lifecycle baseline against local build receipts."""

import argparse
import csv
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / "compliance" / "working"
INVENTORY = WORK / "DATA-LIFECYCLE-INVENTORY-2026-12-05.csv"
CHECKPOINT = WORK / "DATA-LIFECYCLE-CHECKPOINT-2026-12-05.json"
FIELDS = {
    "id", "data_category", "origin", "purpose", "transmission_and_service", "processing_region",
    "storage", "encryption_and_access", "active_retention", "deletion_trigger_and_mechanism",
    "supplier_retention", "backup_retention", "logging_and_residual_exposure", "roles_for_review",
    "international_transfer_review", "evidence_state", "source_anchors", "next_verification",
}


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def check(checkpoint):
    with INVENTORY.open(encoding="utf-8-sig", newline="") as handle:
        records = list(csv.DictReader(handle))
    if (len(records) != 28 or len({row["id"] for row in records}) != 28
            or any(set(row) != FIELDS or not all(row.values()) for row in records)):
        raise ValueError("The 28 baseline categories must be unique and all required fields must be populated.")
    drift = sorted(path for path, digest in checkpoint["sources"].items()
                   if not (ROOT / path).is_file() or sha(ROOT / path) != digest)
    releases = ROOT / "operations" / "working"
    current = sorted(
        str(path.relative_to(ROOT).as_posix())
        for path in releases.glob("application-integration-*/Dentomic-Combined-*-integration-*.zip")
    )
    unreviewed = sorted(set(current) - set(checkpoint["reviewed_archives"]))
    return {
        "categories": len(records),
        "required_fields": len(FIELDS),
        "changed_or_missing_sources": drift,
        "clinical_archives_requiring_review": unreviewed,
        "status": "review required" if drift or unreviewed else "recorded local baseline unchanged",
        "limitations": "No production, clinical approval or actual deletion assertion; metadata and local hashes only.",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.parse_args()
    result = check(json.loads(CHECKPOINT.read_text(encoding="utf-8-sig")))
    print(json.dumps(result, indent=2))
    return 2 if result["status"] == "review required" else 0


if __name__ == "__main__":
    raise SystemExit(main())
