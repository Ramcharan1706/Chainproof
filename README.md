# ChainProof — Algorand TestNet evidence proof demo

ChainProof records a file fingerprint and metadata digest in a wallet-signed, confirmed Algorand TestNet transaction. It keeps a local evidence catalog and custody history, rechecks recorded chain proofs and file hashes, and generates a PDF snapshot. It does **not** establish the provenance or truth of a file, store original evidence, or provide a legally certified chain of custody. Do not use it with real forensic, private, or sensitive evidence.

## What works

- Upload one file (up to 10 MB); browser and server independently calculate SHA-256; server also records BLAKE2b-512.
- Register by signing a zero-ALGO self-payment on TestNet (network fee only), containing the SHA-256 and metadata digest.
- Transfer recorded custody by signing a zero-ALGO payment to the new owner's TestNet address, referencing the evidence hash and preceding confirmed transaction.
- Backend independently checks confirmation, type, sender, recipient, amount, exact note, and order; records custody atomically and rejects stale/replayed proofs.
- Verify a supplied file against both hashes, compare filename/size metadata, and recheck the registration and recorded transfer proofs. The check score is a deterministic checklist, not an AI probability or legal assessment.
- Download a PDF snapshot. Old/unverified records are explicitly marked legacy and are not considered validated.

The Python/AlgoKit contract is an **experimental, unused prototype**. The application currently uses transaction notes, not ASAs, contract calls, tokens, RBAC/JWT, IPFS, AI tamper detection, or multisignature approvals.

## Local development

Node 22 LTS and npm are recommended. Python/AlgoKit are not needed for the web app.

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

1. Apply the changes to your GitHub repository. In Render, choose **New → Blueprint**, connect the repository, and select the branch with `render.yaml`.
2. Review the paid Starter web service and persistent disk. Render builds both packages and serves the UI and API at a single HTTPS URL. Health checks use /health; with the CI workflow enabled, subsequent deploys wait for checks.
3. In service Environment settings, retrieve the generated APP_ACCESS_PASSWORD; sign in with username **chainproof** and that password. Do not share the secret publicly. This shared gate is for an invited demo only; it does not replace individual accounts or RBAC.
4. Test with a TestNet wallet. Register a harmless file, verify it, transfer to a second wallet, and verify the chain again. Check /health and service logs.

The SQLite database is stored at /var/data/chainproof.db on the persistent disk. Keep one instance; do not scale horizontally with this design. Free/ephemeral hosting is inappropriate for persistent evidence records. Back up SQLite using its online backup API or the sqlite3 .backup command; never copy only the live DB file while WAL writes are in flight. Test restore in an isolated service. Backups contain metadata and must be access-controlled and encrypted. The disk does not itself replace an independent backup.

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

The previously committed database is intentionally removed from source control. Preserve any authorized historical database outside Git before upgrading; use a copy, never overwrite the only record. Schema initialization preserves existing rows but labels them unproven (proof_version 0); old fabricated verification results are excluded from the new logs. Previously recorded evidence cannot be retroactively claimed valid. Reassess imported data independently. Removal from HEAD does not remove the database from Git history.

## References

- https://render.com/docs/blueprint-spec
- https://render.com/docs/disks
- https://dev.algorand.co/reference/rest-api/indexer/operations/lookuptransaction/
