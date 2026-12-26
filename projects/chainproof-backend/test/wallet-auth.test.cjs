const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const algosdk=require('algosdk');
process.env.NODE_ENV='test';
process.env.APP_ORIGIN='http://localhost:5173';
// A stale Render secret must not re-enable HTTP Basic authentication.
process.env.APP_ACCESS_PASSWORD='legacy-test-password';
if(process.env.TEST_DATABASE_URL)process.env.DATABASE_URL=process.env.TEST_DATABASE_URL;
else delete process.env.DATABASE_URL;
const {WalletAuth,WalletNetwork,buildLoginTransaction,verifyLoginSignature}=require('../dist/auth/walletAuth');
const {initDB,useTestDatabase}=require('../dist/config/db');
const {app}=require('../dist/server');
const {EvidenceService}=require('../dist/services/evidenceService');
const {BlockchainService,registrationNote}=require('../dist/blockchain/algorandService');
const {computeHashes,hashMetadata}=require('../dist/utils/hash');
const alice=algosdk.generateAccount(), bob=algosdk.generateAccount(), admin=algosdk.generateAccount();
process.env.ADMIN_WALLETS=admin.addr;
process.env.VERIFIER_WALLETS=bob.addr;
WalletNetwork.inspect=async()=>({round:123456,originalKey:true});
const origin=process.env.APP_ORIGIN;
let server,base;
before(async()=>{
  if(process.env.TEST_DATABASE_URL)await initDB();
  else {const {PGlite}=require('@electric-sql/pglite'); const pg=new PGlite();await useTestDatabase(pg,()=>pg.close());}
  server=app.listen(0,'127.0.0.1'); await new Promise(resolve=>server.once('listening',resolve));
  base='http://127.0.0.1:'+server.address().port;
});
after(async()=>{if(server)await new Promise(resolve=>server.close(resolve));await (await initDB()).close()});
function sign(challenge,key){return Buffer.from(algosdk.decodeUnsignedTransaction(Buffer.from(challenge.transaction,'base64')).signTxn(key.sk)).toString('base64')}
async function http(path,{body,cookie,requestOrigin=origin}={}){
  const response=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{Origin:requestOrigin,...(body===undefined?{}:{'Content-Type':'application/json'}),...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)});
  return {status:response.status,cookie:response.headers.get('set-cookie'),body:await response.json().catch(()=>null)};
}
async function login(wallet){
  const challenge=await http('/api/auth/challenge',{body:{address:wallet.addr}});
  assert.equal(challenge.status,200);
  const res=await http('/api/auth/login',{body:{nonce:challenge.body.nonce,signed:sign(challenge.body,wallet)}});
  assert.equal(res.status,200,JSON.stringify(res.body));
  return {identity:res.body,cookie:res.cookie.split(';')[0],setCookie:res.cookie,challenge:challenge.body};
}
test('wallet nonce signature verification, replay and expiry, public landing and access controls',async()=>{
  const publicPage=await fetch(base+'/');
  assert.equal(publicPage.status,200);
  assert.equal(publicPage.headers.get('www-authenticate'),null);
  const unsigned=await fetch(base+'/api/evidence');
  assert.equal(unsigned.status,401);
  assert.equal(unsigned.headers.get('www-authenticate'),null);
  assert.equal((await unsigned.json()).error,'Sign in with your Algorand wallet');
  assert.equal((await http('/api/auth/session')).body,null);
  assert.equal((await http('/api/chain/params')).status,401);
  assert.equal((await http('/api/chain/submit',{body:{signed:'invalid'}})).status,401);
  assert.equal((await http('/api/auth/challenge',{body:{address:alice.addr},requestOrigin:'https://other.example'})).status,403);
  const challenge=await WalletAuth.challenge(alice.addr,origin);
  const original=algosdk.decodeUnsignedTransaction(Buffer.from(challenge.transaction,'base64'));
  assert.equal(original.fee??0,0);assert.equal(Number(original.amount||0),0);
  const signed=sign(challenge,alice);
  assert.equal(verifyLoginSignature(alice.addr,challenge.transaction,signed),true);
  assert.equal(verifyLoginSignature(alice.addr,challenge.transaction,sign(challenge,bob)),false);
  const other=buildLoginTransaction(alice.addr,'different-challenge',origin,challenge.expiresAt,123456);
  assert.equal(verifyLoginSignature(alice.addr,challenge.transaction,Buffer.from(other.signTxn(alice.sk)).toString('base64')),false);
  await assert.rejects(WalletAuth.login(challenge.nonce,signed,'https://other.example'),/Invalid or expired/);
  const concurrent=await Promise.allSettled([WalletAuth.login(challenge.nonce,signed,origin),WalletAuth.login(challenge.nonce,signed,origin)]);
  assert.equal(concurrent.filter(x=>x.status==='fulfilled').length,1);
  await assert.rejects(WalletAuth.login(challenge.nonce,signed,origin),/Invalid or expired/);
  const expired=await WalletAuth.challenge(alice.addr,origin);
  await (await initDB()).run('UPDATE wallet_challenges SET expires_at=1 WHERE nonce=$1',[expired.nonce]);
  await assert.rejects(WalletAuth.login(expired.nonce,sign(expired,alice),origin),/Invalid or expired/);

  const a=await login(alice), b=await login(bob), c=await login(admin);
  assert.equal(a.identity.role,'investigator');assert.equal(b.identity.role,'verifier');
  assert.equal((await http('/api/chain/params',{cookie:b.cookie})).status,403);
  assert.equal((await http('/api/chain/submit',{body:{signed:'invalid'},cookie:b.cookie})).status,403);assert.equal(c.identity.role,'admin');
  assert.match(a.setCookie,/HttpOnly/);assert.match(a.setCookie,/SameSite=Strict/);
  assert.equal((await http('/api/auth/session',{cookie:a.cookie})).body.address,alice.addr);
  const file=Buffer.from('wallet-auth private record'), meta={name:'demo.txt',size:file.length}, hash=computeHashes(file).sha256;
  const idTxn='G'.repeat(52);
  BlockchainService.lookup=async txn=>txn===idTxn?{id:txn,sender:alice.addr,'confirmed-round':2,'intra-round-offset':0,'round-time':1700000001,'tx-type':'pay','payment-transaction':{receiver:alice.addr,amount:0},note:Buffer.from(registrationNote(hash,hashMetadata(meta))).toString('base64')}:undefined;
  const {evidenceId}=await EvidenceService.registerEvidence(idTxn,file,meta,alice.addr);
  assert.equal((await http('/api/evidence/'+evidenceId,{cookie:a.cookie})).status,200);
  assert.equal((await http('/api/evidence/'+evidenceId,{cookie:b.cookie})).status,404);
  assert.equal((await http('/api/evidence/'+evidenceId,{cookie:c.cookie})).status,200);
  assert.equal((await http('/api/evidence/register',{cookie:b.cookie,body:{}})).status,403);
  assert.equal((await http('/api/evidence/'+evidenceId+'/transfer',{cookie:b.cookie,body:{newOwner:bob.addr,txnId:'H'.repeat(52)}})).status,403);
  assert.equal((await http('/api/evidence/'+evidenceId+'/transfer',{cookie:c.cookie,body:{newOwner:bob.addr,txnId:'H'.repeat(52)}})).status,403);
  assert.equal((await http('/api/auth/logout',{cookie:a.cookie,body:{},requestOrigin:'https://other.example'})).status,403);
  assert.equal((await http('/api/auth/logout',{cookie:a.cookie,body:{}})).status,200);
  assert.equal((await http('/api/evidence',{cookie:a.cookie})).status,401);
});
