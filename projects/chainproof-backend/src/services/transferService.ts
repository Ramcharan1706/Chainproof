import { EvidenceService } from './evidenceService';
import { BlockchainService, transferNote, validAddress, validTxnId, follows } from '../blockchain/algorandService';
import { initDB } from '../config/db';
import { HttpError } from '../utils/errors';

export class TransferService {
  static async transferOwnership(evidenceId: string, newOwner: string, txnId: string, actor?: string) {
    if (!validAddress(newOwner) || !validTxnId(txnId)) throw new HttpError(400, 'Valid recipient and confirmed transaction ID required');
    const db = await initDB();
    const evidence = await EvidenceService.getEvidence(evidenceId);
    if (!evidence) throw new HttpError(404, 'Evidence not found');
    const existing = await db.get('SELECT * FROM custody WHERE txn_id = $1', [txnId]);
    if (existing) {
      if (existing.evidence_id === evidenceId && existing.to_owner === newOwner && (!actor || existing.from_owner === actor)) return;
      throw new HttpError(409, 'Transaction already used');
    }
    if (actor && evidence.owner !== actor) throw new HttpError(403,'Only the current owner wallet may transfer evidence');
    if (evidence.proof_version !== 2 || !evidence.last_txn_id) throw new HttpError(409, 'Legacy evidence has no validated custody anchor');
    if (evidence.owner === newOwner) throw new HttpError(400, 'Recipient must be different from current owner');
    const proof = await BlockchainService.prove(txnId, evidence.owner, newOwner, transferNote(evidence.file_hash, evidence.last_txn_id));
    const previous = await BlockchainService.lookup(evidence.last_txn_id);
    if (!proof || !previous || !follows(previous, proof)) throw new HttpError(409, 'Transfer proof not confirmed, invalid or out of order; retry with the same transaction ID');
    // PostgreSQL locks the evidence row during UPDATE and rechecks the predicate
    // after a concurrent writer. The CTE rolls back both changes on insert failure.
    const result = await db.run(
      `WITH moved AS (
        UPDATE evidence SET owner=$1, last_txn_id=$2
        WHERE id=$4 AND owner=$5 AND last_txn_id=$6
        RETURNING id
      )
      INSERT INTO custody (evidence_id,from_owner,to_owner,txn_id,timestamp)
      SELECT id,$5,$1,$2,$3 FROM moved`,
      [newOwner, txnId, proof['round-time'], evidenceId, evidence.owner, evidence.last_txn_id]
    );
    if (result.changes !== 1) {
      const saved = await db.get('SELECT * FROM custody WHERE txn_id = $1', [txnId]);
      if (saved?.evidence_id === evidenceId && saved?.to_owner === newOwner && (!actor || saved.from_owner === actor)) return;
      throw new HttpError(409, 'Custody changed while confirming transfer');
    }
  }
}
