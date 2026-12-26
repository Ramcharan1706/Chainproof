import { Request, Response, NextFunction, Router } from 'express';
import rateLimit from 'express-rate-limit';
import { WalletAuth, Identity, Role } from './walletAuth';
import { HttpError } from '../utils/errors';

const cookieName = 'chainproof_session';
const cookieOptions = {httpOnly:true, secure: process.env.NODE_ENV === 'production', sameSite:'strict' as const,path:'/'};
declare global { namespace Express { interface Request { identity?: Identity; } } }
const token = (req: Request) => req.headers.cookie?.split(';').map(c=>c.trim()).find(c=>c.startsWith(cookieName+'='))?.slice(cookieName.length+1);
export const configuredOrigin = () => {
  const raw=process.env.APP_ORIGIN || process.env.RENDER_EXTERNAL_URL || 'http://localhost:5173';
  return new URL(raw).origin;
};
export const wrap = (fn:(req:Request,res:Response)=>Promise<unknown>) =>
  (req:Request,res:Response,next:NextFunction)=>{fn(req,res).catch(next);};
export const requireWallet = (req:Request,res:Response,next:NextFunction) => {
  WalletAuth.identity(token(req)).then(identity=>{
    if (!identity) return res.status(401).json({error:'Sign in with your Algorand wallet'});
    req.identity = identity;
    next();
  }).catch(next);
};
export const requireRole = (...roles: Role[]) => (req:Request,res:Response,next:NextFunction) =>
  req.identity && roles.includes(req.identity.role) ? next() : res.status(403).json({error:'Your wallet role does not permit this action'});

const router = Router();
const authLimit = rateLimit({windowMs:5*60*1000,limit:30,standardHeaders:'draft-7',legacyHeaders:false});
function assertOrigin(req:Request) {
  if(req.get('Origin') !== configuredOrigin()) throw new HttpError(403,'Invalid authentication origin');
}
router.post('/challenge', authLimit, wrap(async(req,res)=>{
  assertOrigin(req);
  res.json(await WalletAuth.challenge(req.body?.address,configuredOrigin()));
}));
router.post('/login',authLimit,wrap(async(req,res)=>{
  assertOrigin(req);
  const {token:sessionToken,identity}=await WalletAuth.login(req.body?.nonce,req.body?.signed,configuredOrigin());
  await WalletAuth.logout(token(req));
  res.cookie(cookieName,sessionToken,{...cookieOptions,maxAge:8*60*60*1000});
  res.json(identity);
}));
router.get('/session',wrap(async (req,res)=>{
  res.json(await WalletAuth.identity(token(req)));
}));
router.post('/logout',wrap(async(req,res)=>{
  assertOrigin(req);
  await WalletAuth.logout(token(req));
  res.clearCookie(cookieName,cookieOptions);
  res.json({ok:true});
}));
export default router;
