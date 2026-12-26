import algosdk from 'algosdk';
import { createPublicKey, verify } from 'node:crypto';
import { HttpError } from '../utils/errors';
import { initDB } from '../config/db';
import { nodeRequest, jsonObject, upstreamError, TESTNET_ID, TESTNET_HASH } from './nodeProvider';

export type SignedProof = {bytes:Buffer;txId:string;hash:string;kind:'register'|'transfer';previousTxn?:string};

// Only relay the exact sort of proof the application creates. Login signatures,
// arbitrary transactions, pooled/multi-sig transactions, rekeys and close-outs are rejected.
export function validateSignedProof(encoded:unknown, wallet:string):SignedProof{
  const invalid=()=>new HttpError(400,'Expected a wallet-signed ChainProof zero-ALGO TestNet proof');
  if(typeof encoded!=='string'||encoded.length>8192||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))throw invalid();
  try{
    const bytes=Buffer.from(encoded,'base64');
    const {txn,sig,msig,lsig,sgnr}=algosdk.decodeSignedTransaction(bytes);
    if(!sig||sig.length!==64||msig||lsig||sgnr||txn.type!=='pay'||txn.group||txn.reKeyTo||txn.closeRemainderTo||txn.lease?.length||
       txn.genesisID!==TESTNET_ID||Buffer.from(txn.genesisHash||[]).toString('base64')!==TESTNET_HASH||
       BigInt(txn.amount??0)!==0n||!Number.isSafeInteger(Number(txn.fee))||Number(txn.fee)<=0||
       algosdk.encodeAddress(txn.from.publicKey)!==wallet)throw invalid();
    const receiver=algosdk.encodeAddress(txn.to.publicKey);
    const note=new TextDecoder().decode(txn.note);
    const registration=/^chainproof:v2:register:([a-f0-9]{64}):[a-f0-9]{64}$/.exec(note);
    const transfer=/^chainproof:v2:transfer:([a-f0-9]{64}):([A-Z2-7]{52})$/.exec(note);
    if((!registration&&!transfer)||(registration&&receiver!==wallet)||(transfer&&receiver===wallet))throw invalid();
    const pub=createPublicKey({key:Buffer.concat([Buffer.from('302a300506032b6570032100','hex'),Buffer.from(algosdk.decodeAddress(wallet).publicKey)]),format:'der',type:'spki'});
    if(!verify(null,txn.bytesToSign(),pub,sig))throw invalid();
    return {bytes,txId:txn.txID(),kind:registration?'register':'transfer',hash:(registration||transfer)![1],previousTxn:transfer?.[2]};
  }catch{throw invalid();}
}

export async function submitProof(encoded:unknown,wallet:string):Promise<{txId:string}>{
  const proof=validateSignedProof(encoded,wallet);
  if(proof.kind==='transfer'){
    const record=await (await initDB()).get('SELECT owner,last_txn_id,proof_version FROM evidence WHERE file_hash=$1',[proof.hash]);
    if(!record||record.owner!==wallet||record.last_txn_id!==proof.previousTxn||record.proof_version!==2)
      throw new HttpError(403,'Only the current owner can submit the next custody proof');
  }
  const response=await nodeRequest('algod','/v2/transactions','proof submission',proof.bytes);
  // A duplicate submission may produce a 400. Verify that the exact transaction
  // is already known to the node before treating a retry as successful.
  if(response.status===400){
    const pending=await nodeRequest('algod','/v2/transactions/pending/'+proof.txId,'proof status');
    if(pending.ok){
      const data=await jsonObject(pending,'proof status');
      if(data.txn&& !data['pool-error'])return {txId:proof.txId};
    }
    if(!pending.ok&&pending.status!==404)throw upstreamError(pending.status,'proof status');
    throw new HttpError(400,'TestNet rejected the signed proof. Review your wallet balance and transaction validity.');
  }
  const data=await jsonObject(response,'proof submission');
  if(data.txId!==proof.txId)throw new HttpError(503,'Blockchain submission response could not be confirmed; retry the same signed proof');
  return {txId:proof.txId};
}
