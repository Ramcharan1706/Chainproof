# ChainProof API (Neon PostgreSQL + Algorand TestNet)

Demo API for recording verified wallet transactions and evidence fingerprints. No backend wallet mnemonic is required. Do not store real forensic evidence or secrets in this demo.

## Development

- Node 22 LTS recommended.
- Create a Neon database and copy its pooled connection URL.
- Copy .env.example to .env, set DATABASE_URL, and keep .env private.

```sh
npm ci
npm run dev
npm test
```

The API initializes PostgreSQL tables on startup. Local tests use embedded PostgreSQL with mocked blockchain lookups; CI supplies a dedicated PostgreSQL test service. Never run tests against a production database.

## Deployment

Deploy the repository-root render.yaml Blueprint and set DATABASE_URL when prompted. Use a pooled URL with `sslmode=verify-full&channel_binding=require`. No Render persistent disk is needed. Set BLOCKCHAIN_PROVIDER=tatum and the private TATUM_API_KEY in Render (not a VITE variable). Configure APP_ORIGIN (or use Render’s RENDER_EXTERNAL_URL) and optional ADMIN_WALLETS / VERIFIER_WALLETS address lists. Open the public landing page and sign in with a wallet; remove APP_ACCESS_PASSWORD. See root README for roles and access boundaries.

See the repository README for the current API and deployment instructions. The app records transaction notes, not Algorand Standard Assets or on-chain application state; the user signs zero-ALGO TestNet proofs (network fee only). All registration and transfer transactions are checked independently. A supplied original file is required for verification.

Legacy SQLite databases are not automatically imported. Preserve authorized historical data before retiring an existing disk.
