import { computeHashes } from '../utils/hash';
export interface VerificationResult { integrity: boolean; metadata: boolean; chain: boolean; trust_score: number; }
export interface HashesMatch { sha256: boolean; blake2b: boolean; }
export class VerificationEngine {
  static verifyHashes(buffer: Buffer, stored: {sha256: string; blake2b: string}): HashesMatch {
    const computed = computeHashes(buffer);
    return { sha256: computed.sha256 === stored.sha256, blake2b: computed.blake2b === stored.blake2b };
  }
  static calculateTrustScore(integrity: HashesMatch, chain: boolean, metadata: boolean): number {
    return (integrity.sha256 && integrity.blake2b ? 50 : 0) + (chain ? 40 : 0) + (metadata ? 10 : 0);
  }
}
