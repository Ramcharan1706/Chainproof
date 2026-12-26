import algosdk from 'algosdk';
import { randomBytes, createHash, createPublicKey, verify } from 'node:crypto';
import { initDB } from '../config/db';
import { validAddress } from '../blockchain/algorandService';
import { HttpError } from '../utils/errors';

export type Role = 'admin' | 'investigator' | 'verifier';
export interface Identity { address: string; role: Role; expiresAt: number }
const TESTNET_HASH = 'SGO1GKSzyE7IEPItTxCByw9x8FmnrCDexi9/cOUJOiI=';
const SESSION_SECONDS = 8 * 60 * 60;
export const CHALLENGE_SECONDS = 5 * 60;
const now = () => Math.floor(Date.now()/1000);
const randomToken = () => randomBytes(32).toString('hex');
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const allowlist = (value?: string) => (value || '').split(',').map(x=>x.trim()).filter(Boolean);
export function roleFor(address: string): Role {
  if (allowlist(process.env.ADMIN_WALLETS).includes(address)) return 'admin';
  if (allowlist(process.env.VERIFIER_WALLETS).includes(address)) return 'verifier';
  // Open demo onboarding; investigator may register and transfer only their own evidence.
  return 'investigator';
}
const algod = () => (process.env.ALGOD_SERVER || 'https://testnet-api.algonode.cloud').replace(/\/$/, '');
async function algodGet(path: string) {
  return fetch(algod()+path, {signal:AbortSignal.timeout(8000),
    headers: process.env.ALGOD_TOKEN ? {'X-Algo-API-Token':process.env.ALGOD_TOKEN}:{}});
}
export class WalletNetwork {
  static async lastRound() {
    const result = await algodGet('/v2/transactions/params');
    if (!result.ok) throw new HttpError(503,'TestNet unavailable; retry wallet sign-in');
    const p = await result.json() as any;
    if (p['genesis-id'] !== 'testnet-v1.0' || p['genesis-hash'] !== TESTNET_HASH || !Number.isSafeInteger(p['last-round'])) {
      throw new HttpError(503,'Unexpected Algorand network');
    }
    return Number(p['last-round']);
  }
  static async isOriginalKey(address: string) {
    const result = await algodGet('/v2/accounts/'+address+'?exclude=all');
    if (result.status === 404) return true; // An unfunded, not-yet-created account has no rekey.
    if (!result.ok) throw new HttpError(503,'Wallet authorization could not be checked');
    const data = await result.json() as any;
    return !data['auth-addr'] || data['auth-addr'] === address;
  }
}

export function buildLoginTransaction(address: string, nonce: string, origin: string, expires: number, round: number) {
  return algosdk.makePaymentTxnWithSuggestedParamsFromObject({
    from: address, to: address, amount: 0,
    note: new TextEncoder().encode(`ChainProof sign-in only; no funds or broadcast. Origin: ${origin}; challenge: ${nonce}; expires: ${expires}`),
    suggestedParams:{fee:0,flatFee:true,firstRound:round,lastRound:round+100,genesisID:'testnet-v1.0',genesisHash:TESTNET_HASH}
  });
}

// Compare the entire unsigned transaction, not only the note. Verify the
// Ed25519 signature over the SDK's domain-separated transaction bytes.
export function verifyLoginSignature(address: string, expected: string, signed: string) {
  try {
    if (typeof signed !== 'string' || signed.length > 8192 || !/^[A-Za-z0-9+/]+={0,2}$/.test(signed)) return false;
    const {txn,sig,msig,lsig,sgnr} = algosdk.decodeSignedTransaction(Buffer.from(signed,'base64'));
    if (!sig || sig.length !== 64 || msig || lsig || sgnr) return false;
    if (!Buffer.from(algosdk.encodeUnsignedTransaction(txn)).equals(Buffer.from(expected,'base64'))) return false;
    if ((txn.fee ?? 0) !== 0 || BigInt(txn.amount ?? 0) !== 0n || txn.group || txn.reKeyTo || txn.closeRemainderTo ||
        algosdk.encodeAddress(txn.from.publicKey) !== address || algosdk.encodeAddress(txn.to.publicKey) !== address) return false;
    const pub = createPublicKey({key:Buffer.concat([Buffer.from('302a300506032b6570032100','hex'),Buffer.from(algosdk.decodeAddress(address).publicKey)]),format:'der',type:'spki'});
    return verify(null,txn.bytesToSign(),pub,sig);
  } catch { return false; }
}
export class WalletAuth {
  static async challenge(address: unknown, origin: string) {
    if (!validAddress(address)) throw new HttpError(400,'Valid Algorand address required');
    if (!await WalletNetwork.isOriginalKey(address)) throw new HttpError(400,'Rekeyed and multisignature wallets are not supported by this sign-in version');
    const round = await WalletNetwork.lastRound();
    const nonce = randomToken(), expiresAt = now()+CHALLENGE_SECONDS;
    const transaction = Buffer.from(algosdk.encodeUnsignedTransaction(buildLoginTransaction(address,nonce,origin,expiresAt,round))).toString('base64');
    const db = await initDB();
    await db.run('DELETE FROM wallet_challenges WHERE expires_at <= $1',[now()]);
    await db.run('DELETE FROM wallet_sessions WHERE expires_at <= $1',[now()]);
    await db.run('INSERT INTO wallet_challenges (nonce,address,unsigned_tx,origin,expires_at) VALUES ($1,$2,$3,$4,$5)',[nonce,address,transaction,origin,expiresAt]);
    return {nonce,transaction,expiresAt};
  }
  static async login(nonce: unknown, signed: unknown, origin: string) {
    if (typeof nonce !== 'string' || !/^[a-f0-9]{64}$/.test(nonce) || typeof signed !== 'string') throw new HttpError(400,'Missing or invalid wallet signature');
    const db = await initDB(), challenge = await db.get('SELECT * FROM wallet_challenges WHERE nonce=$1 AND origin=$2 AND expires_at>$3',[nonce,origin,now()]);
    if (!challenge || !verifyLoginSignature(challenge.address,challenge.unsigned_tx,signed)) throw new HttpError(401,'Invalid or expired wallet challenge');
    if (!await WalletNetwork.isOriginalKey(challenge.address)) throw new HttpError(401,'Wallet authorization changed');
    const token = randomToken(), expiresAt = now()+SESSION_SECONDS;
    // Consume and create a session atomically, even across multiple backend instances.
    const result = await db.run(`WITH consumed AS (
      DELETE FROM wallet_challenges WHERE nonce=$1 AND origin=$2 AND expires_at>$3 RETURNING address
    ) INSERT INTO wallet_sessions (token_hash,address,expires_at) SELECT $4,address,$5 FROM consumed`,
      [nonce,origin,now(),digest(token),expiresAt]);
    if(result.changes !== 1) throw new HttpError(401,'Wallet challenge already used or expired');
    return {token,identity:{address:challenge.address,role:roleFor(challenge.address),expiresAt}};
  }
  static async identity(token?: string): Promise<Identity | null> {
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
    const session=await (await initDB()).get('SELECT address, expires_at FROM wallet_sessions WHERE token_hash=$1 AND expires_at>$2',[digest(token),now()]);
    return session ? {address:session.address,role:roleFor(session.address),expiresAt:Number(session.expires_at)} : null;
  }
  static async logout(token?: string) {
    if (token && /^[a-f0-9]{64}$/.test(token)) await (await initDB()).run('DELETE FROM wallet_sessions WHERE token_hash=$1',[digest(token)]);
  }
}
