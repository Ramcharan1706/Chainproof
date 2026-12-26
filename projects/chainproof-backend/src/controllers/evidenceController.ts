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

export const registerEvidence = [upload.single('file'), wrap(async (req,res) => {
  const metadata = fileMetadata(req);
  res.status(201).json(await EvidenceService.registerEvidence(req.body.txnId, req.file!.buffer, metadata, req.body.owner));
})];
export const listEvidence = wrap(async (_,res) => {
  res.json(await (await initDB()).all('SELECT * FROM evidence ORDER BY timestamp DESC LIMIT 500'));
});
export const getEvidenceHistory = wrap(async (req,res) => {
  if (!await EvidenceService.getEvidence(req.params.id)) throw new HttpError(404,'Evidence not found');
  res.json(await (await initDB()).all('SELECT * FROM custody WHERE evidence_id = ? ORDER BY id',req.params.id));
});
export const getVerificationLogs = wrap(async (_,res) => {
  res.json(await (await initDB()).all("SELECT * FROM verifications WHERE json_valid(result) AND json_extract(result, '$.proof_version') = 2 ORDER BY timestamp DESC LIMIT 500"));
});
export const getCertificate = wrap(async (req,res) => {
  if (!await EvidenceService.getEvidence(req.params.id)) throw new HttpError(404,'Evidence not found');
  const pdf = await generateCertificate(req.params.id);
  res.attachment('certificate.pdf').type('application/pdf').send(Buffer.from(pdf));
});
export const verifyEvidence = [upload.single('file'), wrap(async (req,res) => {
  const metadata = fileMetadata(req);
  if (typeof req.body.id !== 'string') throw new HttpError(400,'Evidence ID required');
  res.json(await VerificationService.verify(req.body.id, req.file!.buffer, metadata));
})];
export const getEvidence = wrap(async (req,res) => {
  const evidence = await EvidenceService.getEvidence(req.params.id);
  if (!evidence) throw new HttpError(404,'Evidence not found');
  res.json(evidence);
});
export const transferOwnership = wrap(async (req,res) => {
  await TransferService.transferOwnership(req.params.id, req.body?.newOwner, req.body?.txnId);
  res.json({message:'Ownership transferred successfully', evidenceId:req.params.id, newOwner:req.body.newOwner});
});
