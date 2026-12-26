# ChainProof — Algorand TestNet evidence proof demo

ChainProof records a file fingerprint and metadata digest in a wallet-signed, confirmed Algorand TestNet transaction. It keeps a Neon PostgreSQL evidence catalog and custody history, rechecks recorded chain proofs and file hashes, and generates a PDF snapshot. It does **not** establish the provenance or truth of a file, store original evidence, or provide a legally certified chain of custody. Do not use it with real forensic, private, or sensitive evidence.

## Blockchain provider: Tatum

On Render set `BLOCKCHAIN_PROVIDER=tatum` and `TATUM_API_KEY` to your private Tatum RPC key. Do not add the key to Git, `VITE_*` variables, or the frontend. Tatum mode uses the official Algorand TestNet Algod and Indexer gateways with the `x-api-key` request header. Legacy ALGOD_SERVER/INDEXER_SERVER and their tokens are ignored in this mode. Local development may explicitly select `BLOCKCHAIN_PROVIDER=algonode`.

Wallet authorization checks and transaction parameters are retrieved through the selected backend provider. The browser still signs with its own wallet; `GET /api/chain/params` and `POST /api/chain/submit` are restricted to authenticated investigators/administrators. The backend relays only signed zero-ALGO TestNet evidence proofs, never the login signature, and queries the configured indexer to independently establish the proof. The frontend may still use the wallet SDK's public Algorand network configuration for wallet initialization; it never receives the Tatum credential.

## Redesigned workspace

The public landing screen explains wallet onboarding before opening the private evidence workspace. The desktop sidebar groups evidence, verification and operations; the compact mobile navigation uses the same routes. Overview and registry display actual accessible database records, with search, proof filters, sorting, pagination and a distinction between recorded proof and legacy records. Registration, verification, custody, transfers, certificates, verification logs, settings, evidence details and the local tamper lab share reusable panels, status indicators, copyable fingerprints and loading/error states.

The old HTTP Basic authentication middleware is removed. Even if the obsolete Render password variable still exists, it does not gate the new application. Remove it from Render after deploying this version. No user should use the old shared credentials. Private operations require a signed-in wallet session.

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
4. Open the public app. Connect your Algorand TestNet wallet and approve the fee-free sign-in challenge (never broadcast). You get an expiring wallet session instead of a shared password. Remove any old APP_ACCESS_PASSWORD variable. Set APP_ORIGIN to the exact public HTTPS origin only if overriding the Render default RENDER_EXTERNAL_URL. See the wallet sign-in guide below.
5. Test with a TestNet wallet. Register a harmless file, verify it, transfer to a second wallet, and verify the chain again. Check /health and service logs.

For manual setup, use language Node, blank Root Directory, and the build/start commands in `render.yaml`. Render's local filesystem is no longer where database records live. Remove DB_PATH and any obsolete disk only after backing up authorized historical data.

Use the pooled Neon URL for runtime connections. The backend verifies production TLS certificates and hostnames; never disable TLS. The database must permit initial table/index creation. The app creates a small connection pool and explicitly checks PostgreSQL for health. For backup/restore use Neon's supported tools, a protected independent backup, and tested restores in a separate database. Neon does not make forensic records immutable or replace authorization and audit controls.

Run the checks before deploying:

```sh
npm test --prefix projects/chainproof-backend
npm run build --prefix projects/ledgerseal-frontend
```

## Wallet sign-in and roles

- Landing page is public; evidence APIs require a signed-in wallet. Users connect their wallet then sign an off-chain zero-fee, zero-amount self-payment challenge generated by the server. It is never broadcast. The server verifies the exact challenge and signature, consumes the nonce atomically, and creates an eight-hour revocable session with an HttpOnly, Secure (production), SameSite=Strict cookie; only the hash of its random token is stored in Neon.
- Default new user: **investigator** (register and transfer their own evidence). **Verifier**: can verify with a known evidence ID and supplied file, but cannot register or transfer. **Admin**: can view all evidence/logs; still cannot transfer evidence owned by another wallet.
- Configure optional `ADMIN_WALLETS` and `VERIFIER_WALLETS` as comma-separated Algorand addresses in Render's environment. Admin wins if an address is in both lists. The app derives role server-side; users cannot assign themselves roles. Role changes take effect on subsequent API requests.
- Ordinary metadata/custody/certificate access is limited to current/previous custody participants and administrators. Users see their own verification logs; admin sees all. Signed-in users can verify a supplied file by explicit evidence ID without listing someone else's records. Users discover IDs only if provided/shared.
- `APP_ORIGIN` defaults to Render's `RENDER_EXTERNAL_URL` or localhost:5173 in local development. It must match the app URL exactly (scheme and hostname). Same-origin deployment is required.
- No login ALGO fee is charged by this app. The challenge uses a transaction signature with fee 0 and no group, not a broadcast. Actual evidence registration/transfer still uses a network transaction with fee.
- Single-signature non-rekeyed accounts only. Live mobile wallet acceptance of a standalone fee-zero challenge needs testing on Pera/Defly before rollout. No private key or seed phrases are requested.
- This remains a TestNet demo with open onboarding. Do not use sensitive evidence without an independent security review, invitation and case access policies.

## API

Evidence API routes require a valid per-wallet session. All state-changing API requests enforce the configured same origin. Authentication endpoints are POST /api/auth/challenge, POST /api/auth/login, GET /api/auth/session and POST /api/auth/logout.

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
