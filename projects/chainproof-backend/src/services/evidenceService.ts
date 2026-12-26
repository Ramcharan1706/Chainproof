import { initDB } from '../config/db';
import { computeHashes, hashMetadata } from '../utils/hash';
import { BlockchainService, registrationNote, validAddress, validTxnId } from '../blockchain/algorandService';
import { HttpError } from '../utils/errors';

export class EvidenceService {
  static async registerEvidence(txnId: string, fileBuffer: Buffer, metadata: {name: string; size: number}, owner: string) {
    if (!validTxnId(txnId) || !validAddress(owner)) throw new HttpError(400, 'Invalid transaction ID or owner');
    const db = await initDB();
    const hashes = computeHashes(fileBuffer);
    const metadataHash = hashMetadata(metadata);
    const proof = await BlockchainService.prove(txnId, owner, owner, registrationNote(hashes.sha256, metadataHash));
    if (!proof) throw new HttpError(409, 'Registration proof not confirmed or does not match. Retry with the same transaction ID.');
    const evidenceId = `ev_${hashes.sha256}`;
    await db.run(
      `INSERT INTO evidence (id,file_hash,secondary_hash,metadata_hash,metadata,owner,txn_id,timestamp,registration_owner,last_txn_id,proof_version)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,2) ON CONFLICT(file_hash) DO NOTHING`,
      [evidenceId, hashes.sha256, hashes.blake2b, metadataHash, JSON.stringify(metadata), owner, txnId, proof['round-time'], owner, txnId]
    );
    const existing = await db.get('SELECT id, txn_id, proof_version FROM evidence WHERE file_hash = $1', [hashes.sha256]);
    if (existing?.txn_id !== txnId || existing?.proof_version !== 2) throw new HttpError(409, 'This file already has a different registration. Legacy evidence requires review.');
    return { evidenceId: existing.id, hash: hashes.sha256, txnId };
  }

  static async getEvidence(evidenceId: string) {
    return (await initDB()).get('SELECT * FROM evidence WHERE id = $1', [evidenceId]);
  }
}
