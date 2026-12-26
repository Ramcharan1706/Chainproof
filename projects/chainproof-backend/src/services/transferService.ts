import { EvidenceService } from './evidenceService';
import { BlockchainService, transferNote, validAddress, validTxnId, follows } from '../blockchain/algorandService';
import { initDB } from '../config/db';
import { HttpError } from '../utils/errors';

export class TransferService {
  static async transferOwnership(evidenceId: string, newOwner: string, txnId: string) {
    if (!validAddress(newOwner) || !validTxnId(txnId)) throw new HttpError(400, 'Valid recipient and confirmed transaction ID required');
    const db = await initDB();
    const evidence = await EvidenceService.getEvidence(evidenceId);
    if (!evidence) throw new HttpError(404, 'Evidence not found');
    const existing = await db.get('SELECT * FROM custody WHERE txn_id = ?', txnId);
    if (existing) {
      if (existing.evidence_id === evidenceId && existing.to_owner === newOwner) return;
      throw new HttpError(409, 'Transaction already used');
    }
    if (evidence.proof_version !== 2 || !evidence.last_txn_id) throw new HttpError(409, 'Legacy evidence has no validated custody anchor');
    if (evidence.owner === newOwner) throw new HttpError(400, 'Recipient must be different from current owner');
    const proof = await BlockchainService.prove(txnId, evidence.owner, newOwner, transferNote(evidence.file_hash, evidence.last_txn_id));
    const previous = await BlockchainService.lookup(evidence.last_txn_id);
    if (!proof || !previous || !follows(previous, proof)) throw new HttpError(409, 'Transfer proof not confirmed, invalid or out of order; retry with the same transaction ID');
    // A conditional INSERT and trigger form one atomic SQLite statement; a concurrent transfer cannot overwrite the new owner.
    const result = await db.run(
      `INSERT INTO custody (evidence_id,from_owner,to_owner,txn_id,timestamp)
       SELECT id,owner,?,?,? FROM evidence WHERE id=? AND owner=? AND last_txn_id=?`,
      [newOwner, txnId, proof['round-time'], evidenceId, evidence.owner, evidence.last_txn_id]
    );
    if (result.changes !== 1) throw new HttpError(409, 'Custody changed while confirming transfer');
  }
}
