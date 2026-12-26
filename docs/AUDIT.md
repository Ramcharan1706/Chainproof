# ChainProof technical audit and roadmap

Reviewed original source at commit af5ca6b (main). Findings are based on the actual code, not the previous README claims. This is an application source review and local regression test, not an independent forensic or security certification.

| Priority | Finding | Status in this change |
| --- | --- | --- |
| P0 | Registration persisted arbitrary txnId, owner and metadata without blockchain verification | Fixed: strict address/ID validation and exact confirmed self-payment proof binding file and metadata SHA-256. |
| P0 | Transfer allowed anyone to update ownership with no wallet signature or on-chain check | Fixed: signed TestNet payment from stored owner to recipient, tied to evidence hash and prior transaction; PostgreSQL atomic conditional UPDATE + custody INSERT. |
| P0 | Verification assumed missing files and blockchain valid; generated misleading 100% | Fixed: mandatory upload, both hashes required for integrity, recorded chain queried and ordered, metadata explicitly checked, score is checklist. |
| P0 | Public reads exposed files' names, hashes, owner and logs | Demo mitigation: wallet signature challenges, per-wallet hashed sessions, role allowlists, participant-scoped evidence access, same-origin mutation guard and no-store API responses. External identity/security review still required for real data. |
| P0 | SQLite DB publicly committed | Removed from new tree and ignored; review history for sensitive info, preserve authorized copies first, coordinate history cleanup if appropriate. |
| P1 | Wrong indexer host and response schema, hardcoded fees and destination | Fixed: TestNet indexer lookup shape; configurable indexer URL/token; zero principal self-payment or recipient payment, no hardcoded fee recipient. |
| P1 | Duplicate proof reuse, short 32-bit IDs and non-atomic custody writes | Fixed: full SHA-256 IDs, unique proof index, idempotent retries, conditional atomic write. Legacy rows retained but unproven. |
| P1 | Every DB call opened a connection; DB_PATH ignored | Fixed: managed PostgreSQL pool with DATABASE_URL, foreign keys, startup schema checks, timeouts and indexes. |
| P1 | Upload parsing, 500/error leakage and async failures | Fixed: constrained multipart and JSON, centralized error handling, no transaction/hash logging, generic service failures. |
| P1 | Frontend could fail build; needed AlgoKit CLI unnecessarily; localhost-only API | Fixed: remove stale Hello World and fake blockchain-data demo; standalone builds; relative /api; stable providers and TestNet config. |
| P1 | Misleading dashboard/timeline/certificate claims | Improved: legacy flagged, unrelated network transactions removed, metadata JSON interpreted, PDF marked snapshot and correct hash labels. |
| P1 | No deployment configuration / persistent storage / automated checks | Added Render Blueprint with external Neon DATABASE_URL and no disk, health endpoint, GitHub Actions build + PostgreSQL regression tests, Dependabot updates, runbook. |
| P2 | Dependency age, oversized frontend bundle, incomplete types | Upgraded Multer; ongoing dependency review, SDK alignment, lazy loading and typed API are follow-up. |
| P2 | README claimed ASA, smart contracts, JWT/RBAC, AI, IPFS, multisig and QR capabilities not implemented | Replaced with truthful project scope and deployment docs. |

## Remaining production gates (ordered)

1. **Identity, privacy and authorization.** Wallet challenge-response, demo verifier/investigator/admin roles, session revocation, same-origin controls and verification actor attribution are now implemented. Add real case-level authorization, identity provider / MFA as appropriate, invitation and account revocation, comprehensive actor audit and security review. Data classification, retention, consent, jurisdiction and encryption/access policy must be defined before sensitive data. File hashing is not anonymization; public TestNet notes reveal hashes and wallet associations.
2. **Authoritative custody.** Transaction notes are public proofs, not unique ownership state. Concurrent valid signed transfers can exist on TestNet; DB chooses the first accepted proof. A compromised operator could hide history or alter local records. Implement and independently audit a contract with unique evidence state and predecessor/nonce enforcement, owner authorization, replay protection, append-only custody, upgrade policy and reconciliation/reorg handling. Existing experimental Algopy contract registration allows caller-supplied owner, log overwrites and creator deletion; it is not wired into the app and must not be deployed as authoritative. Metadata uses JSON serialization and filename/size only; define canonical records and versioned schema. Confirm proof chain network/genesis before enabling any other network.
3. **Durable workflow.** Store pending signed transaction IDs and request state across refreshes, distinguish rejected vs pending vs unavailable indexer; reconcile delayed and orphaned transactions with a background job. Current retry is in-page only. Introduce tests for live wallet signing, confirmation delay, rate limits, network outage, process crash, Unicode and concurrent uploads. Use an isolated funded TestNet account and fake evidence.
4. **Storage and operations.** Neon PostgreSQL is now used instead of local SQLite. For multi-instance/real use add versioned schema migrations, append-only audit ledger, encrypted object storage with retention/immutability if needed, KMS key management, independent backup and restore drills. No original files are retained by this app. Protect all backups and logs. Use monitoring, alerts, structured request IDs, uptime and quota/abuse alarms. Verify proxy configuration and rate limiting with live traffic. Current list/log limits need cursor pagination.
5. **Supply-chain and UX.** Review all dependency audit results and pin supported versions, protect main and required CI, add secret scanning and code scanning, browser E2E tests with a mock wallet and accessibility checks. Improve narrow-screen layout, error/empty/loading states, accessible form labels, resumable transactions, verification explanations, and lazy-load route modules. Replace score thresholds with explicit pass/fail/unknown states rather than forensic confidence.
6. **Certificates and validation.** PDF is a snapshot, not signed certificate; if needed implement a verifiable signed manifest, full hash, network and transaction hyperlinks, issuer ID, timestamps in UTC, verification method/version, QR deep link, revocation and accessibility. Test certificate generation for long or non-ASCII strings. No claim of deepfake or AI detection: hash matching cannot detect manipulation before registration. Independent legal and forensic review is mandatory before real-world use.

## Hosting decision

Render native web service + Neon PostgreSQL: single HTTPS endpoint, one build, no API-origin configuration, managed database persistence, health checks and Git deploy. No persistent Render disk is required. This is for a restricted demo, not real case evidence. Select a suitable service/database plan. Higher workloads require operational and storage controls.

## Validation

Local regression suite uses deterministic mock Indexer responses and an embedded PostgreSQL engine (PGlite) locally and a PostgreSQL service in CI: invalid/missing proof, wrong sender, altered note, missing file, tampering, invalid transfer, concurrent transfers, idempotent retry, ordered custody, missing registration proof. Check the branch CI after applying these changes. Live Pera Wallet and a hosted Render deploy require user-controlled accounts and are not verified by this suite.

### Local check results

- Clean backend and frontend dependency installations and TypeScript builds: passed (Node 24 local runner; CI and Render target Node 22).
- Proof lifecycle regression suite: passed against PGlite PostgreSQL and mocked Indexer; CI now targets a PostgreSQL service via pg.
- Prior SQLite revision passed production-mode smoke checks; this revision needs a live Neon smoke test with user-provided service credentials.
- Previously reduced dependency advisories; the pg migration removes SQLite native dependencies. Remaining wallet libraries need a tested major upgrade; reassess dependency advisories before release. No claim of vulnerability-free deployment.
- Frontend production bundle builds, but Vite warns about a >2 MB chunk; lazy-loading wallet libraries and routes should be tested.
- No live funded wallet transaction, real Indexer integration, Render account deployment, or contract audit performed.

## Neon migration

The new database starts empty. No legacy SQLite data has been copied or reclassified; preserve any existing database separately before decommissioning a disk. Runtime uses the pooled Neon PostgreSQL URL, certificate verification, and atomic custody updates. Live Neon connectivity requires a connection string configured directly in Render, not submitted to chat.

## Wallet authentication follow-up

Removed shared Basic authentication. Sign-in uses a fee-zero, off-chain single-signature TestNet challenge tied to the service origin and a one-time nonce. Neon stores expiring challenge and hashed session records. Role allowlists are managed in Render environment settings; admin cannot fake ownership. Open registration is a demo policy, not institution-grade identity management. Actual mobile-wallet signing compatibility, rekey/multisig support, comprehensive authorization, and live Neon deployment need validation before production.
