# What was live on 11 Dec 2026 (before Claude's changes)

- `frontend/`: static files served at app.dentomic.co.uk (build tag 20261202), captured over HTTPS. Pool and client IDs redacted.
- `backend/DentomicApp.template.json`: the live CloudFormation template for stack DentomicApp (last updated 2 Dec 2026).
- `backend/lambda-bundle-sha256.txt`: hashes of the deployed Lambda bundles (Ai, Data, Transcribe, Purge, waitlist).

Live configuration at capture: Speechmatics EU1 chunked batch (melia-1); Bedrock EU cross-region profiles (Sonnet 4.6, Haiku 4.5).
This folder is the rollback reference for the frontend and the comparison point for the backend.
