import { useWallet } from '@txnlab/use-wallet-react'
import { useCallback, useRef, useState } from 'react'
import algosdk from 'algosdk'

type Params={fee:number;minFee:number;lastRound:number;genesisID:string;genesisHash:string}
type Pending={txId:string;signed:string;submitted:boolean}
class RequestError extends Error {constructor(public status:number,message:string){super(message)}}
async function request(path:string,body?:unknown){
  const response=await fetch('/api/chain/'+path,{
    method:body===undefined?'GET':'POST',credentials:'same-origin',
    headers:body===undefined?{}:{'Content-Type':'application/json'},
    body:body===undefined?undefined:JSON.stringify(body)
  })
  if(response.status===401)window.dispatchEvent(new Event('chainproof:session-expired'))
  const data=await response.json().catch(()=>null)
  if(!response.ok)throw new RequestError(response.status,data?.error||'Blockchain request failed (HTTP '+response.status+')')
  if(!data)throw new Error('Invalid blockchain response')
  return data
}
function fromBase64(value:string){return Uint8Array.from(atob(value),c=>c.charCodeAt(0))}
export const useAlgoPayment=()=>{
  const {activeAddress,signTransactions}=useWallet()
  const [loading,setLoading]=useState(false)
  const [lastTxId,setLastTxId]=useState<string|null>(null)
  const pending=useRef<Pending|null>(null)
  const ensureSubmitted=useCallback(async(txId:string)=>{
    const proof=pending.current
    if(!proof||proof.txId!==txId||proof.submitted)return
    const receipt=await request('submit',{signed:proof.signed})
    if(receipt.txId!==proof.txId)throw new Error('Could not confirm the submitted transaction ID')
    proof.submitted=true
  },[])
  const sendPayment=useCallback(async({note,receiver}:{note:string;receiver:string}):Promise<{success:boolean;txId?:string;error?:string}>=>{
    if(!activeAddress||!algosdk.isValidAddress(receiver))return {success:false,error:'Connect a wallet and enter a valid recipient'}
    setLoading(true)
    try{
      const p:Params=await request('params')
      if(p.genesisID!=='testnet-v1.0'||p.genesisHash!=='SGO1GKSzyE7IEPItTxCByw9x8FmnrCDexi9/cOUJOiI=')throw new Error('Unexpected Algorand network')
      const txn=algosdk.makePaymentTxnWithSuggestedParamsFromObject({
        sender:activeAddress,receiver,amount:0,note:new TextEncoder().encode(note),suggestedParams:{
          fee:p.fee,minFee:p.minFee,firstValid:p.lastRound,lastValid:p.lastRound+1000,
          genesisID:p.genesisID,genesisHash:fromBase64(p.genesisHash)
        }
      })
      const encoded=algosdk.encodeUnsignedTransaction(txn)
      const signed=await signTransactions([encoded])
      if(!signed[0])throw new Error('Wallet did not sign the transaction')
      const txId=txn.txID()
      if(algosdk.decodeSignedTransaction(signed[0]).txn.txID()!==txId)throw new Error('Wallet returned a different transaction')
      const proof={txId,signed:btoa(String.fromCharCode(...signed[0])),submitted:false}
      pending.current=proof;setLastTxId(txId)
      try{await ensureSubmitted(txId)}catch(e){
        // Explicit validation/ownership rejection means the backend did not accept the proof.
        // On a timeout, upstream error or rate limit the submission may already exist.
        if(e instanceof RequestError&&(e.status===400||e.status===403)){pending.current=null;return {success:false,error:e.message}}
        // Keep the exact signed bytes; the save/confirmation step can resubmit them
        // without another wallet signature or a second transaction fee.
      }
      return {success:true,txId}
    }catch(error){return {success:false,error:(error as Error).message}}
    finally{setLoading(false)}
  },[activeAddress,signTransactions,ensureSubmitted])
  return {sendPayment,ensureSubmitted,loading,lastTxId}
}
