# ChainProof — Algorand TestNet evidence proof demo

ChainProof records a file fingerprint and metadata digest in a wallet-signed, confirmed Algorand TestNet transaction. It keeps a Neon PostgreSQL evidence catalog and custody history, rechecks recorded chain proofs and file hashes, and generates a PDF snapshot. It does **not** establish the provenance or truth of a file, store original evidence, or provide a legally certified chain of custody. Do not use it with real forensic, private, or sensitive evidence.

## What works

- Upload one file (up to 10 MB); browser and server independently calculate SHA-256; server also records BLAKE2b-512.
- Register by signing a zero-ALGO self-payment on TestNet (network fee only), containing the SHA-256 and metadata digest.
- Transfer recorded custody by signing a zero-ALGO payment to the new owner's TestNet address, referencing the evidence hash and preceding confirmed transaction.
- Backend independently checks confirmation, type, sender, recipient, amount, exact note, and order; records custody atomically and rejects stale/replayed proofs.
- Verify a supplied file against both hashes, compare filename/size metadata, and recheck the registration and recorded transfer proofs. The check score is a deterministic checklist, not an AI probability or legal assessment.
- Download a PDF snapshot. Old/unverified records are explicitly marked legacy and are not considered validated.

The Python/AlgoKit contract is an **experimental, unused prototype**. The application currently uses transaction notes, not ASAs, contract calls, tokens, RBAC/JWT, IPFS, AI tamper detection, or multisignature approvals.

## Local development

Node 22 LTS and npm are recommended. Python/AlgoKit are not needed for the web app. Create a Neon development database (or local PostgreSQL), copy `projects/chainproof-backend/.env.example` to `.env` in that directory, and set `DATABASE_URL` before starting. The backend initializes the tables.

```sh
npm ci --prefix projects/chainproof-backend
npm ci --prefix projects/ledgerseal-frontend
npm run dev --prefix projects/chainproof-backend
# In another terminal:
npm run dev --prefix projects/ledgerseal-frontend
```

Open http://localhost:5173. Connect a TestNet wallet funded with test ALGO for the network fee. Use synthetic test files only. If the indexer hasn't caught up after signing, retry the same transaction rather than signing again.

The frontend proxies /api to the backend locally. In a hosted build, the backend serves both API and frontend. Copy backend .env.example to .env to override settings. Do not commit passwords, tokens, database files, or wallet seeds. The app is TestNet-only; don't point the backend at a different chain.

## Deploy and maintain (Render)

1. Create a [Neon](https://console.neon.tech/) project and database. Choose an available region close to the Render service. In **Connect**, enable connection pooling and copy the PostgreSQL URL. Use a separate database or branch for development/testing.
2. Apply the changes to your GitHub repository. In Render, choose **New → Blueprint**, connect the repository, and select the branch with `render.yaml`.
3. Enter the Neon connection URL as `DATABASE_URL` when Render prompts. Review the web service plan. No Render persistent disk or Render-hosted Postgres is required. Render builds both packages and serves the UI and API at a single HTTPS URL. Health checks use /health.
4. In service Environment settings, retrieve the generated APP_ACCESS_PASSWORD; sign in with username **chainproof** and that password. Do not share either secret publicly. This shared gate is for an invited demo only; it does not replace individual accounts or RBAC.
5. Test with a TestNet wallet. Register a harmless file, verify it, transfer to a second wallet, and verify the chain again. Check /health and service logs.

For manual setup, use language Node, blank Root Directory, and the build/start commands in `render.yaml`. Render's local filesystem is no longer where database records live. Remove DB_PATH and any obsolete disk only after backing up authorized historical data.

Use the pooled Neon URL for runtime connections. The backend verifies production TLS certificates and hostnames; never disable TLS. The database must permit initial table/index creation. The app creates a small connection pool and explicitly checks PostgreSQL for health. For backup/restore use Neon's supported tools, a protected independent backup, and tested restores in a separate database. Neon does not make forensic records immutable or replace authorization and audit controls.

Run the checks before deploying:

```sh
npm test --prefix projects/chainproof-backend
npm run build --prefix projects/ledgerseal-frontend
```

## API

All /api routes share the demo gate in production.

- GET /health — DB liveness
- GET /api/evidence — up to 500 evidence records
- GET /api/evidence/:id — record
- GET /api/evidence/:id/history — custody proof records
- GET /api/evidence/logs — recent new-style check records
- GET /api/evidence/:id/certificate — PDF snapshot
- POST /api/evidence/register — multipart file, owner, txnId
- POST /api/evidence/verify — multipart id and file
- POST /api/evidence/:id/transfer — JSON newOwner, txnId

See [audit and improvement roadmap](docs/AUDIT.md) for limitations and remaining work.

## Legacy database

The previously committed database is intentionally removed from source control. Preserve any authorized historical database outside Git before upgrading; use a copy, never overwrite the only record. The new PostgreSQL database starts empty unless you separately migrate records. SQLite files are not imported automatically. Preserve any authorized historical database outside Git; do not delete an old Render disk containing data before a migration and comparison. Unvalidated legacy rows must retain proof_version 0 and old fabricated verification results must stay excluded from new logs. Previously recorded evidence cannot be retroactively claimed valid. Removal from HEAD does not remove the database from Git history.

## References

- https://render.com/docs/blueprint-spec
- https://neon.com/docs/connect/connection-pooling
- https://neon.com/docs/connect/connect-securely
- https://dev.algorand.co/reference/rest-api/indexer/operations/lookuptransaction/
