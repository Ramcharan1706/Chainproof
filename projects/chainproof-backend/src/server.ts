import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { timingSafeEqual, createHash } from 'node:crypto';
import { resolve, join } from 'node:path';
import { existsSync } from 'node:fs';
import evidenceRoutes from './routes/evidence';
import { initDB } from './config/db';
import { HttpError } from './utils/errors';

const app = express();
const port = Number(process.env.PORT || 3001);
const password = process.env.APP_ACCESS_PASSWORD;
if (process.env.NODE_ENV === 'production' && (!password || password.length < 16)) throw new Error('Set APP_ACCESS_PASSWORD to a strong secret (at least 16 characters).');

app.disable('x-powered-by');
if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false, crossOriginOpenerPolicy: {policy: 'same-origin-allow-popups'} }));
app.get('/health', async (_,res) => {
  try { await (await initDB()).get('SELECT 1'); res.json({status:'ok'}); }
  catch { res.status(503).json({status:'unavailable'}); }
});
app.use(rateLimit({windowMs: 15*60*1000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false}));
if (process.env.CORS_ORIGIN) app.use(cors({origin: process.env.CORS_ORIGIN, credentials: true}));
if (password) app.use((req,res,next) => {
  const actual = req.get('Authorization') || '';
  const expected = 'Basic ' + Buffer.from('chainproof:' + password).toString('base64');
  const digest = (value: string) => createHash('sha256').update(value).digest();
  if (timingSafeEqual(digest(actual), digest(expected))) return next();
  res.set('WWW-Authenticate', 'Basic realm="ChainProof demo"');
  res.status(401).send('Authentication required');
});
app.use('/api', (_,res,next) => { res.set('Cache-Control','no-store'); next(); });
app.use('/api', (req,res,next) => {
  const origin = req.get('Origin');
  if (!['GET','HEAD','OPTIONS'].includes(req.method) && origin && origin !== `${req.protocol}://${req.get('host')}` && origin !== process.env.CORS_ORIGIN) {
    return res.status(403).json({error:'Invalid request origin'});
  }
  next();
});
app.use(express.json({limit:'32kb'}));
app.use('/api/evidence', evidenceRoutes);
app.use('/api', (_,res) => res.status(404).json({error:'Not found'}));
const frontend = resolve(process.env.FRONTEND_DIST || '../ledgerseal-frontend/dist');
if (existsSync(join(frontend, 'index.html'))) {
  app.use(express.static(frontend));
  app.get('*', (_,res) => res.sendFile(join(frontend,'index.html')));
} else app.get('/', (_,res) => res.json({status:'ChainProof API'}));

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err instanceof HttpError) return res.status(err.status).json({error:err.message});
  if (err instanceof multer.MulterError) return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({error:'Invalid upload (one file, max 10 MB)'});
  if (err instanceof SyntaxError) return res.status(400).json({error:'Invalid request body'});
  console.error('Request failed:', err instanceof Error ? err.message : 'Unknown error');
  res.status(503).json({error:'Operation unavailable. Retry without submitting a new blockchain transaction.'});
});

async function start() {
  const db = await initDB();
  const server = app.listen(port, '0.0.0.0', () => console.log(`ChainProof listening on ${port}`));
  const shutdown = () => { server.close(async () => { await db.close(); process.exit(0); }); };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}
start().catch(error => { console.error("Database startup failed:", error instanceof Error ? error.message : "Unknown error"); process.exit(1); });
