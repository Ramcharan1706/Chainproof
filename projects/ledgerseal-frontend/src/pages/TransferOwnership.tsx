import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { useWallet } from '@txnlab/use-wallet-react'
import { useAlgoPayment } from '../utils/algoPayment'
import { evidenceAPI } from '../services/api'
import algosdk from 'algosdk'
import { ArrowRightIcon, ArrowsRightLeftIcon, CheckCircleIcon } from '@heroicons/react/24/outline'
import { PageHeader,Panel,Value,Status,ErrorState,evidenceName } from '../components/ui/Primitives'
type Pending={id:string;recipient:string;txnId:string}
export default function TransferOwnership(){
 const [params]=useSearchParams()
 const queryClient=useQueryClient()
 const [id,setId]=useState(params.get('id')||'')
 const [recipient,setRecipient]=useState('')
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [pending,setPending]=useState<Pending|null>(null)
 const [complete,setComplete]=useState<Pending|null>(null)
 const [review,setReview]=useState<{id:string;name:string;recipient:string}|null>(null)
 const {activeAddress}=useWallet()
 const {sendPayment,ensureSubmitted}=useAlgoPayment()
 const valid=!!activeAddress&&!!id.trim()&&algosdk.isValidAddress(recipient.trim())&&recipient.trim()!==activeAddress
 function change(){setReview(null);setError('');setComplete(null)}
 async function reviewTransfer(){
  if(!valid||busy)return
  setBusy(true);setError('');setReview(null)
  try{const record=await evidenceAPI.get(id.trim());if(record.owner!==activeAddress||record.proof_version!==2||!record.last_txn_id)throw new Error('Only the current owner of validated evidence can transfer custody.');setReview({id:id.trim(),name:evidenceName(record.metadata),recipient:recipient.trim()})}
  catch(e){setError((e as Error).message)}
  finally{setBusy(false)}
 }
 async function transfer(){
  if(busy||(!review&&!pending))return
  const details=pending||review!
  setBusy(true);setError('')
  try{
   let txnId=pending?.txnId
   if(!txnId){
    const record=await evidenceAPI.get(details.id)
    if(record.owner!==activeAddress||record.proof_version!==2||!record.last_txn_id||details.recipient===activeAddress)throw new Error('Current ownership or proof changed. Review the transfer again.')
    const proof=await sendPayment({receiver:details.recipient,note:'chainproof:v2:transfer:'+record.file_hash+':'+record.last_txn_id})
    if(!proof.success||!proof.txId)throw new Error(proof.error||'Wallet signing failed.')
    txnId=proof.txId;setPending({id:details.id,recipient:details.recipient,txnId})
   }
   await ensureSubmitted(txnId)
   await evidenceAPI.transfer(details.id,details.recipient,txnId)
   setComplete({id:details.id,recipient:details.recipient,txnId});setPending(null);setReview(null);setId('');setRecipient('')
   void queryClient.invalidateQueries({queryKey:['evidence']});void queryClient.invalidateQueries({queryKey:['custody',details.id]})
  }catch(e){setError((e as Error).message||'Transfer could not be completed.')}
  finally{setBusy(false)}
 }
 return <section className="page">
  <PageHeader title="Transfer custody" description="Review a recipient and sign an ownership transfer for evidence you currently own."/>
  <div className="grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,.9fr)] gap-4">
    <Panel title="Transfer request" description="A wallet-signed TestNet transaction is required."><div className="space-y-4">
      <div><label htmlFor="transfer-id" className="field-label">Evidence ID</label><input id="transfer-id" className="field" value={id} placeholder="ev_…" disabled={busy||!!pending} onChange={e=>{setId(e.target.value);change()}} spellCheck={false}/></div>
      <div><label htmlFor="recipient-wallet" className="field-label">Recipient's Algorand address</label><input id="recipient-wallet" className="field" value={recipient} placeholder="58-character wallet address" disabled={busy||!!pending} onChange={e=>{setRecipient(e.target.value);change()}} spellCheck={false} autoComplete="off"/>{recipient&&!algosdk.isValidAddress(recipient.trim())&&<p className="hint mt-2 text-amber-200">Enter a valid Algorand address.</p>}{recipient.trim()===activeAddress&&<p className="hint mt-2 text-amber-200">Recipient must be different from your wallet.</p>}</div>
      {!pending&&!review&&<button className="btn-primary w-full" disabled={!valid||busy} onClick={()=>void reviewTransfer()}>{busy?'Checking ownership…':'Review transfer'}<ArrowRightIcon className="w-4 h-4"/></button>}
      {review&&!pending&&<div className="notice notice-warning space-y-3"><p className="font-semibold">Review before signing</p><Value label="Evidence" value={review.name}/><Value label="Recipient" value={review.recipient}/><p className="text-sm">This changes recorded custody after successful blockchain confirmation. The transaction uses zero ALGO plus the network fee.</p><div className="flex flex-wrap gap-2"><button className="btn-outline" disabled={busy} onClick={()=>setReview(null)}>Edit</button><button className="btn-primary flex-1" disabled={busy} onClick={()=>void transfer()}>{busy?'Waiting for wallet / network…':'Sign and transfer'}</button></div></div>}
      {pending&&<div className="notice notice-warning space-y-3"><p className="font-semibold">Transaction signed — confirmation pending</p><p className="text-sm">Retry the existing proof rather than signing a new transaction.</p><Value label="Transaction ID" value={pending.txnId}/><button className="btn-primary w-full" disabled={busy} onClick={()=>void transfer()}>{busy?'Confirming…':'Retry confirmation'}</button></div>}
      {error&&<ErrorState message={error}/>}
    </div></Panel>
    <div className="space-y-4">
      <Panel title="Transfer overview"><div className="space-y-4"><Status tone="neutral">Algorand TestNet</Status><Value label="Current wallet" value={activeAddress}/><div className="flex items-center gap-2 hint"><ArrowsRightLeftIcon className="w-5 h-5 text-teal-300"/>Recipient becomes current owner after validated proof.</div><Value label="Recipient" value={recipient.trim()||complete?.recipient}/></div></Panel>
      {complete&&<Panel title="Transfer complete"><div className="notice notice-success flex gap-2 items-center mb-4"><CheckCircleIcon className="w-6 h-6"/>Custody transfer recorded.</div><Value label="Transaction ID" value={complete.txnId}/><Link className="btn-outline w-full mt-4" to={'/chain?id='+encodeURIComponent(complete.id)}>View custody timeline</Link></Panel>}
    </div>
  </div>
 </section>
}
