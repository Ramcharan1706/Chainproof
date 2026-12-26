const {test,after}=require('node:test');
const assert=require('node:assert/strict');
const algosdk=require('algosdk');
const {getTestnetParams,nodeRequest,TESTNET_ID,TESTNET_HASH}=require('../dist/blockchain/nodeProvider');
const {WalletNetwork,buildLoginTransaction}=require('../dist/auth/walletAuth');
const {BlockchainService}=require('../dist/blockchain/algorandService');
const {validateSignedProof,submitProof}=require('../dist/blockchain/proofSubmission');
const oldFetch=global.fetch;
const wallet=algosdk.generateAccount(),other=algosdk.generateAccount();
const ALGOD='https://algorand-testnet-algod.gateway.tatum.io';
const INDEXER='https://algorand-testnet-indexer.gateway.tatum.io';
const testKey='mock-tatum-key-not-a-real-secret';
let calls=[];
const params={'genesis-id':TESTNET_ID,'genesis-hash':TESTNET_HASH,'last-round':123456,'fee':0,'min-fee':1000};
function json(value,status=200){return new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}})}
function mock(handler){
  calls=[];process.env.BLOCKCHAIN_PROVIDER='tatum';process.env.TATUM_API_KEY=testKey;
  process.env.ALGOD_SERVER='https://wrong.example';process.env.INDEXER_SERVER='https://wrong.example';process.env.ALGOD_TOKEN='legacy-value';
  global.fetch=async(url,options)=>{
    calls.push({url,options});
    assert.equal(options.headers['x-api-key'],testKey);
    assert.equal(options.headers['X-Algo-API-Token'],undefined);
    assert.equal(options.redirect,'error');
    assert.ok(url.startsWith(ALGOD+'/')||url.startsWith(INDEXER+'/'));
    return handler(url,options);
  };
}
after(()=>{global.fetch=oldFetch});
test('uses official Tatum gateways and header, including indexer proof',async()=>{
  mock(url=>url===ALGOD+'/v2/transactions/params'?json(params):json({transaction:{id:'A'.repeat(52)}}));
  const p=await getTestnetParams(); assert.equal(p.lastRound,123456);assert.equal(p.fee,0);
  const tx=await BlockchainService.lookup('A'.repeat(52)); assert.equal(tx.id,'A'.repeat(52));assert.equal(calls[1].url,INDEXER+'/v2/transactions/'+'A'.repeat(52));
  delete process.env.TATUM_API_KEY;
  await assert.rejects(getTestnetParams(),/TATUM_API_KEY is missing/);
});
test('wallet authorization checks reject rekeys, malformed response and gateway failures',async()=>{
  const account={address:wallet.addr,amount:0,round:123456};
  mock(url=>url.includes('/params')?json(params):json(account));
  assert.deepEqual(await WalletNetwork.inspect(wallet.addr),{round:123456,originalKey:true});
  mock(url=>url.includes('/params')?json(params):json({...account,'auth-addr':other.addr}));
  assert.equal((await WalletNetwork.inspect(wallet.addr)).originalKey,false);
  mock(url=>url.includes('/params')?json(params):url.includes('?exclude=all')?json({error:'unsupported filter'},400):json(account));
  assert.equal((await WalletNetwork.inspect(wallet.addr)).originalKey,true);assert.equal(calls.length,3);
  for(const status of [401,403,429,404,503]){
    mock(url=>url.includes('/params')?json(params):json({error:'upstream unavailable'},status));
    await assert.rejects(WalletNetwork.inspect(wallet.addr),new RegExp('HTTP '+status));
    assert.equal(calls.length,2);
  }
  mock(url=>url.includes('/params')?json(params):json({address:other.addr}));
  await assert.rejects(WalletNetwork.inspect(wallet.addr),/Invalid account authorization/);
  mock(()=>json({...params,'genesis-id':'mainnet-v1.0'}));
  await assert.rejects(WalletNetwork.inspect(wallet.addr),/Unexpected Algorand TestNet/);assert.equal(calls.length,1);
});
function signProof({sender=wallet,to=wallet.addr,amount=0,note='chainproof:v2:register:'+'a'.repeat(64)+':'+'b'.repeat(64),fee=1000,reKeyTo}={}){
  const txn=algosdk.makePaymentTxnWithSuggestedParamsFromObject({from:sender.addr,to,amount,note:new TextEncoder().encode(note),rekeyTo:reKeyTo,suggestedParams:{fee,flatFee:true,firstRound:123456,lastRound:123556,genesisID:TESTNET_ID,genesisHash:TESTNET_HASH}});
  return {txn,signed:Buffer.from(txn.signTxn(sender.sk)).toString('base64')};
}
test('relays a valid signed registration proof and refuses unrelated or login transactions',async()=>{
  const proof=signProof();
  assert.equal(validateSignedProof(proof.signed,wallet.addr).txId,proof.txn.txID());
  mock((url,options)=>{
    assert.equal(url,ALGOD+'/v2/transactions');
    assert.equal(options.method,'POST');
    assert.equal(options.headers['Content-Type'],'application/x-binary');
    assert.deepEqual(Buffer.from(options.body),Buffer.from(proof.signed,'base64'));
    return json({txId:proof.txn.txID()});
  });
  assert.deepEqual(await submitProof(proof.signed,wallet.addr),{txId:proof.txn.txID()});
  const login=buildLoginTransaction(wallet.addr,'n','http://localhost:5173',123,123456);
  for(const signed of [
    Buffer.from(login.signTxn(wallet.sk)).toString('base64'),
    signProof({sender:other,to:other.addr}).signed,
    signProof({amount:100}).signed,
    signProof({note:'not a ChainProof proof'}).signed,
    signProof({to:other.addr}).signed,
    signProof({reKeyTo:other.addr}).signed
  ])assert.throws(()=>validateSignedProof(signed,wallet.addr),/Expected a wallet-signed/);
  assert.equal(calls.length,1);
  mock(url=>url.endsWith('/v2/transactions')?json({message:'duplicate'},400):json({txn:{},'confirmed-round':123457,'pool-error':''}));
  assert.deepEqual(await submitProof(proof.signed,wallet.addr),{txId:proof.txn.txID()});assert.equal(calls.length,2);
});
