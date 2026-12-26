const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const algosdk = require('algosdk');
process.env.NODE_ENV = 'test';
// No production credentials are used by default. CI supplies a dedicated local test DB.
if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
else delete process.env.DATABASE_URL;
const {BlockchainService, registrationNote, transferNote, matchesProof} = require('../dist/blockchain/algorandService');
const {EvidenceService} = require('../dist/services/evidenceService');
const {TransferService} = require('../dist/services/transferService');
const {VerificationService} = require('../dist/services/verificationService');
const {computeHashes,hashMetadata} = require('../dist/utils/hash');
const {initDB,useTestDatabase} = require('../dist/config/db');
const alice = algosdk.generateAccount().addr;
const bob = algosdk.generateAccount().addr;
const carol = algosdk.generateAccount().addr;
const proofs = new Map();
BlockchainService.lookup = async id => proofs.get(id);
const txid = char => char.repeat(52);
const file = Buffer.from('example evidence');
const metadata = {name:'demo.txt',size:file.length};
const hash = computeHashes(file).sha256;
function pay(id, sender, receiver, note, round) {
  return {id, sender, 'confirmed-round':round,'intra-round-offset':0,'round-time':1700000000+round,'tx-type':'pay','payment-transaction':{receiver,amount:0},note:Buffer.from(note).toString('base64')};
}
before(async () => {
  if (process.env.TEST_DATABASE_URL) { await initDB(); return; }
  const {PGlite} = require('@electric-sql/pglite');
  const pg = new PGlite();
  await useTestDatabase(pg, () => pg.close());
});
after(async () => (await initDB()).close());
test('proof matcher and full custody lifecycle reject invalid records', async () => {
  const reg = txid('A'), transfer = txid('B'), rival = txid('C'), next = txid('D');
  const note = registrationNote(hash, hashMetadata(metadata));
  const p = pay(reg, alice, alice, note, 1);
  assert.equal(matchesProof(p,reg,alice,alice,note),true);
  assert.equal(matchesProof({...p,'confirmed-round':0},reg,alice,alice,note),false);
  assert.equal(matchesProof({...p,note:Buffer.from(note+'extra').toString('base64')},reg,alice,alice,note),false);
  assert.equal(matchesProof({...p,'rekey-to':bob},reg,alice,alice,note),false);
  assert.equal(matchesProof({...p,'payment-transaction':{receiver:bob,amount:0}},reg,alice,alice,note),false);
  await assert.rejects(EvidenceService.registerEvidence(reg,file,metadata,alice), /proof not confirmed/);
  proofs.set(reg,p);
  await assert.rejects(EvidenceService.registerEvidence(reg,file,metadata,bob), /proof not confirmed/);
  const {evidenceId:id} = await EvidenceService.registerEvidence(reg,file,metadata,alice);
  assert.equal((await EvidenceService.registerEvidence(reg,file,metadata,alice)).evidenceId,id);
  await assert.rejects(VerificationService.verify(id,undefined,metadata), /file required/);
  assert.equal((await VerificationService.verify(id,file,metadata)).trust_score,100);
  const tampered=await VerificationService.verify(id,Buffer.from('tampered'),metadata);
  assert.equal(tampered.integrity,false); assert.ok(tampered.trust_score<100);
  await assert.rejects(TransferService.transferOwnership(id,bob,transfer),/not confirmed/);
  proofs.set(transfer,pay(transfer,alice,bob,transferNote('wrong hash',reg),2));
  await assert.rejects(TransferService.transferOwnership(id,bob,transfer),/invalid/);
  proofs.set(transfer,pay(transfer,alice,bob,transferNote(hash,reg),2));
  proofs.set(rival,pay(rival,alice,carol,transferNote(hash,reg),3));
  const results=await Promise.allSettled([TransferService.transferOwnership(id,bob,transfer),TransferService.transferOwnership(id,carol,rival)]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  const evidence=await EvidenceService.getEvidence(id);
  const owner=evidence.owner, last=evidence.last_txn_id;
  await TransferService.transferOwnership(id,owner,last); // idempotent retry
  assert.equal((await (await initDB()).all('SELECT * FROM custody')).length,1);
  proofs.set(next,pay(next,owner,alice,transferNote(hash,last),4));
  await TransferService.transferOwnership(id,alice,next);
  assert.equal((await EvidenceService.getEvidence(id)).owner,alice);
  assert.equal((await VerificationService.verify(id,file,metadata)).chain,true);
  proofs.delete(reg);
  const missing=await VerificationService.verify(id,file,metadata);
  assert.equal(missing.chain,false); assert.ok(missing.trust_score<100);
});
