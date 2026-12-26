import { EvidenceService } from './evidenceService';
import { VerificationEngine, VerificationResult } from '../verification/engine';
import { hashMetadata } from '../utils/hash';
import { initDB } from '../config/db';
import { BlockchainService, follows, registrationNote, transferNote } from '../blockchain/algorandService';
import { HttpError } from '../utils/errors';

export class VerificationService {
  static async verify(evidenceId: string, fileBuffer: Buffer, metadata: {name: string; size: number}, actor?: string): Promise<VerificationResult> {
    const evidence = await EvidenceService.getEvidence(evidenceId);
    if (!evidence) throw new HttpError(404, 'Evidence not found');
    if (!fileBuffer) throw new HttpError(400, 'Evidence file required');
    const integrity = VerificationEngine.verifyHashes(fileBuffer, { sha256: evidence.file_hash, blake2b: evidence.secondary_hash });
    const metadataMatch = hashMetadata(metadata) === evidence.metadata_hash;
    const db = await initDB();
    const custody = await db.all('SELECT * FROM custody WHERE evidence_id = $1 ORDER BY id', [evidenceId]);
    let chain = false;
    if (evidence.proof_version === 2) {
      let owner = evidence.registration_owner;
      let previous = await BlockchainService.prove(evidence.txn_id, owner, owner, registrationNote(evidence.file_hash, evidence.metadata_hash));
      chain = !!previous;
      for (const event of custody) {
        if (!previous || event.from_owner !== owner) { chain = false; break; }
        const next = await BlockchainService.prove(event.txn_id, owner, event.to_owner, transferNote(evidence.file_hash, previous.id));
        if (!next || !follows(previous, next)) { chain = false; break; }
        previous = next;
        owner = event.to_owner;
      }
      chain = chain && owner === evidence.owner && previous?.id === evidence.last_txn_id;
    }
    const result = {
      integrity: integrity.sha256 && integrity.blake2b,
      metadata: metadataMatch, chain,
      trust_score: VerificationEngine.calculateTrustScore(integrity, chain, metadataMatch)
    };
    await db.run('INSERT INTO verifications (evidence_id,trust_score,result,timestamp,proof_version,actor) VALUES ($1,$2,$3,$4,2,$5)',
      [evidenceId, result.trust_score, JSON.stringify({...result, proof_version: 2}), Math.floor(Date.now()/1000), actor || null]);
    return result;
  }
}
