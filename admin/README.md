# Dentomic administration portal — Integration 02 review

## Run locally

In workspace PowerShell run `./scripts/preview_dentomic_admin.ps1`. Open `http://127.0.0.1:4188/`, select **Start preview session**, and use **Ctrl+C** in PowerShell to stop. The separate clinical application preview stays pinned to Integration 01. Start it with `./scripts/preview_dentomic_fictional.ps1`.

The administration preview is loopback-only. A fictional session exercises the same application-level permissions as the gateway handler. Each preview process starts a fresh local SQLite database. Review requests are written transactionally and retries return the existing outcome. The audit view records the actor, target, time and outcome. The local hash chain supports detection of inconsistent entries during review. Production requires separately protected audit retention and access.

## Implemented and disconnected capabilities

| Area | Current behaviour | Acceptance gap |
|---|---|---|
| Identity | Dedicated gateway code checks trusted authorizer issuer, audience and subject, then checks a server-side session and role. MFA, inactivity, expiry, revocation and recent authentication are enforced at the service boundary. | Live enrolment, actual MFA proof, recovery, suspicious-sign-in alerts and session issuance require independently tested dedicated identity configuration. The preview sign-in is fictional. |
| Overview and operational data | Protected pages, bounded directory search and pagination, and allowlisted account, finance, incident, privacy, support and waitlist summaries. | The displayed source records are fictional. Add dedicated screened projections for production instead of querying clinical stores. |
| Administrative actions | Confirmed same-origin requests for account, incident and erasure review. Rate-limited, idempotent and audited. | Requests do not perform suspension, revocation of customer sessions, recovery, sending, refunds, deletion or changes to feature gates. Each real operation needs its own approved permission, evidence path and failure handling. |
| Commerce | Finance presentation distinguishes posted from estimated data. There are no financial mutation endpoints. | Stripe remains authoritative when connected. Verify an approved sandbox catalogue, webhook handling and account entitlement mapping before any live commerce. |
| Privacy and support | No clinical browsing routes. Data fields are explicitly projected. Waiting-list preview displays only synthetic registration and invitation metadata. | Formal export, erasure, communications, data access and retention decisions remain under DPO and release review. |

## Deployment proposal for approval

Use a distinct London administration web origin and identity audience per environment. Pair the static site with a dedicated API and restricted Lambda invocation policy. Route application requests through a same-origin server-side session endpoint with secure cookies and request-origin protection. Implement mandatory MFA or independently verified phishing-resistant assurance on the selected dedicated identity flow. Validate the exact actual factor and recovery path before enabling any administrator. A separate staging identity and data store must never accept production sessions.

Use separate session, metadata projection and review/audit stores. The API role should read only authorised session and metadata partitions, and append only the approved request/audit transactions. Deny raw log, clinical object, customer-table scan, secrets, shell, IAM mutation and payment operations to that role. Keep the audit archive and security reviewer role separate from application writes. Disable public function URLs. Require approval for the routing, certificate, API authorizer, recovery process, retention and permission boundaries before any deploy. Validate browser reauthentication, cross-account isolation and revocation on the real dedicated identity before opening DNS access. Rollback by removing the admin route under the release gate, revoking its sessions and preserving screened audit evidence.

### Illustrative monthly operating estimate

Assume 5 admins, 10,000 HTTP API calls, 10,000 Lambda requests at 256 MB and 100 ms, 60 Amplify build minutes and 0.5 GB of served traffic. No free-tier benefit is assumed. At illustrative public unit prices this is about US$0.01 for HTTP API calls, US$0.01 for Lambda requests and compute, US$0.60 for builds and roughly US$0.08 for data served. Cognito Essentials at US$0.015 per monthly active user above its applicable allowance illustrates US$0.08. Budget a provisional **US$2–5/month before tax** for low-volume hosting, identity, small persistence, DNS and screened logs pending London price and retention verification. This excludes WAF, SMS, premium threat detection, additional monitoring, support plans and any separately approved integration charges. It is a planning estimate and does not authorise expenditure.

AWS public references: [Amplify Hosting](https://aws.amazon.com/amplify/amplifyhosting/), [API Gateway](https://aws.amazon.com/api-gateway/pricing/), [Lambda](https://aws.amazon.com/lambda/pricing/) and [Cognito](https://aws.amazon.com/cognito/pricing/).

## Integration 03 local governance update

The Action centre sorts high-priority items and verified due dates. It accepts explicit acknowledgement, self-assignment, escalation and local task completion; an action marked complete does not approve a control or policy. The Automation, Run history, Notifications, Compliance calendar, Evidence, Policies, Clinical governance and Professional review views use the protected backend. The local worker runs screened fixture checks, retains bounded retry state and queues deduplicated messages in the local inbox. There is no external mail, SNS or payment capability in this preview.

Run the standard launcher for fictional records. To use the local, screened workspace metadata projection, generate it with the checked-in exporter, stop the fictional preview instance deliberately, then run the same launcher with `-WorkspaceRegisters`. The banner identifies that mode. Projection omits evidence payloads, source paths and customer/clinical records. Hash equality means that the file matches its recorded digest. It does not establish that the item is current, accurate or approved.

| Local check | Intended connected source after gates |
|---|---|
| Service health | Existing CloudWatch aggregate API, Lambda, quota, auth and provider indicators |
| Deletion assurance | Existing purge outcome evidence and supplier-cleanup aggregate counts |
| Backup and recovery | Existing checked backup metadata and manually approved recovery exercises |
| Compliance evidence freshness | Workspace register due dates, explicit evidence dates and change triggers |
| Financial reconciliation | Existing budget and payer observations; approved Stripe sandbox reconciliation pending |
| Release and dependency evidence | Existing release receipts, scanned dependency evidence and version-bound clinical review |

Reuse an existing scoped Lambda and reviewed EventBridge schedule where possible. Do not schedule an AWS task until source completeness, missed-run telemetry, permission boundaries and costs are checked. Keep the notification delivery adapter disconnected until recipients and permissible content are approved. Do not schedule clinical generation, provider retries, deletion or external communications from these local jobs.

At one hourly and five daily jobs, the indicative schedule is about 870 executions per 30-day month. That is an execution-count estimate, not an AWS price. Reusing already collected data avoids introducing chargeable provider invocations or Cost Explorer polling. Keep the Integration 02 illustrative admin hosting estimate separate from a deployment price; quantify metric reads, log retention, encryption/storage and notification volume against verified London rates before approval. Recurring cost of this local preview adds no AWS or supplier charges.

This revision reuses the Integration 02 wordmark SVG, dark brand colour, type stacks, surfaces and control tokens in the administration app. Preview fonts resolve from Windows fallbacks without requesting external assets. The clinical frontend remains byte-for-byte the Integration 02 reviewed release.
