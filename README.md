# dentomic

Clinician documentation assistant (Dentomic Ltd). Private.

| Folder | What it is |
|---|---|
| `frontend/` | Clinician web app (app.dentomic.co.uk, AWS Amplify) |
| `backend/` | AWS CDK app: AI drafting, transcription, data, purge (eu-west-2) |
| `admin/` | Admin portal (admin.dentomic.co.uk) |
| `tests/`, `scripts/` | Workspace tests and assurance tooling |

**First principle: never invent.** Outputs contain only what was said or entered by the clinician.

History: commit 1 is the 5 Dec 2026 integration-01 candidate (not verified as deployed). Later commits layer newer work. The live AWS deployment is the reference and will be reconciled against this repository.
