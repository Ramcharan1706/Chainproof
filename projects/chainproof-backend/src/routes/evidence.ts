import { requireRole } from '../auth/httpAuth';
import { Router } from 'express';
import { listEvidence, getEvidenceHistory, getVerificationLogs, registerEvidence, verifyEvidence, getEvidence, transferOwnership, getCertificate } from '../controllers/evidenceController';

const router = Router();

router.get('/', listEvidence);
router.post('/register', requireRole('admin','investigator'), registerEvidence);
router.get('/logs', getVerificationLogs);
router.get('/:id/history', getEvidenceHistory);
router.get('/:id/certificate', getCertificate);
router.get('/:id', getEvidence);
router.post('/verify', verifyEvidence);
router.post('/:id/transfer', requireRole('admin','investigator'), transferOwnership);

export default router;
