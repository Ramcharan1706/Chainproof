import { Request, Response, NextFunction } from 'express';
import { EvidenceService } from '../services/evidenceService';
import { VerificationService } from '../services/verificationService';
import { TransferService } from '../services/transferService';
import { initDB } from '../config/db';
import { generateCertificate } from '../services/certificateService';
import { HttpError } from '../utils/errors';
import multer from 'multer';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 5, fieldSize: 2048, parts: 6 } });
const wrap = (handler: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => { handler(req,res).catch(next); };
const fileMetadata = (req: Request) => {
  if (!req.file) throw new HttpError(400, 'File required');
  return { name: Buffer.from(req.file.originalname, "latin1").toString("utf8"), size: req.file.size };
};
// Repository metadata is private to the current/previous custody participants
// and server-configured administrators. No caller-supplied role is accepted.
const canRead = "(e.owner=$1 OR e.registration_owner=$1 OR EXISTS (SELECT 1 FROM custody c WHERE c.evidence_id=e.id AND (c.from_owner=$1 OR c.to_owner=$1)))";
async function authorizedEvidence(req:Request,id:string) {
  const db=await initDB(), identity=req.identity!;
  const evidence=identity.role==='admin'
    ? await db.get('SELECT * FROM evidence WHERE id=$1',[id])
    : await db.get(`SELECT e.* FROM evidence e WHERE ${canRead} AND e.id=$2`,[identity.address,id]);
  if(!evidence) throw new HttpError(404,'Evidence not found or not accessible');
  return evidence;
}
export const registerEvidence = [upload.single('file'), wrap(async (req,res) => {
  const metadata = fileMetadata(req);
  if (req.body.owner !== req.identity!.address) throw new HttpError(403,'Connected wallet does not match the signed-in wallet');
  res.status(201).json(await EvidenceService.registerEvidence(req.body.txnId, req.file!.buffer, metadata, req.identity!.address));
})];
export const listEvidence = wrap(async (req,res) => {
  const db=await initDB(), identity=req.identity!;
  res.json(identity.role==='admin' ? await db.all('SELECT * FROM evidence ORDER BY timestamp DESC LIMIT 500') :
    await db.all(`SELECT e.* FROM evidence e WHERE ${canRead} ORDER BY timestamp DESC LIMIT 500`,[identity.address]));
});
export const getEvidenceHistory = wrap(async (req,res) => {
  await authorizedEvidence(req,req.params.id);
  res.json(await (await initDB()).all('SELECT * FROM custody WHERE evidence_id = $1 ORDER BY id',[req.params.id]));
});
export const getVerificationLogs = wrap(async (req,res) => {
  const db=await initDB(), identity=req.identity!;
  res.json(identity.role==='admin' ? await db.all('SELECT * FROM verifications WHERE proof_version=2 ORDER BY timestamp DESC LIMIT 500') :
    await db.all('SELECT * FROM verifications WHERE proof_version=2 AND actor=$1 ORDER BY timestamp DESC LIMIT 500',[identity.address]));
});
export const getCertificate = wrap(async (req,res) => {
  await authorizedEvidence(req,req.params.id);
  const pdf = await generateCertificate(req.params.id);
  res.attachment('certificate.pdf').type('application/pdf').send(Buffer.from(pdf));
});
export const verifyEvidence = [upload.single('file'), wrap(async (req,res) => {
  const metadata = fileMetadata(req);
  if (typeof req.body.id !== 'string') throw new HttpError(400,'Evidence ID required');
  // Any signed-in wallet can check a supplied file against an explicitly shared
  // evidence ID; this returns only result booleans, not metadata or history.
  res.json(await VerificationService.verify(req.body.id, req.file!.buffer, metadata,req.identity!.address));
})];
export const getEvidence = wrap(async (req,res) => {
  res.json(await authorizedEvidence(req,req.params.id));
});
export const transferOwnership = wrap(async (req,res) => {
  await authorizedEvidence(req,req.params.id);
  await TransferService.transferOwnership(req.params.id, req.body?.newOwner, req.body?.txnId,req.identity!.address);
  res.json({message:'Ownership transferred successfully', evidenceId:req.params.id, newOwner:req.body.newOwner});
});
