import { useSearchParams } from 'react-router-dom'
import { useState, useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { CheckCircleIcon, XCircleIcon, MagnifyingGlassIcon, DocumentIcon, ShieldCheckIcon } from '@heroicons/react/24/outline'
import { evidenceAPI } from '../services/api'
import { PageHeader,Panel,EmptyState,ErrorState,Value,Status,fileSize } from '../components/ui/Primitives'
interface VerificationResult{integrity:boolean;metadata:boolean;chain:boolean;trust_score:number}
export default function Verify(){
 const [params]=useSearchParams()
 const [evidenceId,setEvidenceId]=useState(params.get('id')||'')
 const [file,setFile]=useState<File|null>(null)
 const [preview,setPreview]=useState('')
 const [hash,setHash]=useState('')
 const [result,setResult]=useState<VerificationResult|null>(null)
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const queryClient=useQueryClient()
 const clearResult=()=>{setResult(null);setHash('');setError('')}
 useEffect(()=>{if(!file||!file.type.startsWith('image/')){setPreview('');return}const url=URL.createObjectURL(file);setPreview(url);return()=>URL.revokeObjectURL(url)},[file])
 async function verify(){
  if(!file||!evidenceId.trim()||busy)return
  setBusy(true);clearResult()
  try{
    const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer())
    setHash(Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join(''))
    setResult(await evidenceAPI.verify(evidenceId.trim(),file))
    void queryClient.invalidateQueries({queryKey:['verification-logs']})
  }catch(e){setError((e as Error).message||'Verification could not be completed.')}
  finally{setBusy(false)}
 }
 const verified=!!result&&result.integrity&&result.chain
 return <section className="page">
   <PageHeader title="Verify evidence" description="Compare a supplied file with its registered fingerprint and custody proof."/>
   <div className="grid lg:grid-cols-2 gap-4">
     <Panel title="Verification request" description="Enter a shared evidence ID and upload the original or suspected file.">
       <form className="space-y-5" onSubmit={e=>{e.preventDefault();void verify()}}>
         <div><label className="field-label" htmlFor="verify-id">Evidence ID</label><input id="verify-id" className="field" autoComplete="off" spellCheck={false} value={evidenceId} disabled={busy} onChange={e=>{setEvidenceId(e.target.value);clearResult()}} placeholder="ev_…"/></div>
         <div><label className="field-label" htmlFor="verify-file">Evidence file</label><input id="verify-file" type="file" className="field" disabled={busy} onChange={e=>{const next=e.target.files?.[0];clearResult();if(next&&next.size>10*1024*1024){setFile(null);setError('Choose a file no larger than 10 MB.');e.target.value='';return}setFile(next||null)}}/><p className="hint mt-2">Maximum 10 MB. Use test data only.</p></div>
         {file&&<div className="value-block"><DocumentIcon className="w-7 h-7 text-teal-300"/><div className="min-w-0"><p className="font-semibold break-words">{file.name}</p><p className="hint">{fileSize(file.size)}</p></div></div>}
         {preview&&<img src={preview} className="max-h-44 w-full object-contain rounded-lg bg-[#0b121c]" alt="Selected file preview"/>}
         <button className="btn-primary w-full" type="submit" disabled={!file||!evidenceId.trim()||busy}><MagnifyingGlassIcon className="w-5 h-5"/>{busy?'Checking fingerprint and chain…':'Run verification'}</button>
         {error&&<ErrorState message={error}/>}
       </form>
     </Panel>
     <Panel title="Verification result" description="File integrity and chain proof are evaluated independently.">
       {busy?<EmptyState icon={MagnifyingGlassIcon} title="Verification in progress" description="Checking hashes and blockchain records…"/>:!result?<EmptyState icon={ShieldCheckIcon} title="Ready to verify" description="Your results will appear here when you run a check."/>:<div className="space-y-4" role="status">
         <div className={'notice '+(verified?'notice-success':'notice-warning')}><div className="flex items-start gap-3">{verified?<CheckCircleIcon className="w-8 h-8"/>:<XCircleIcon className="w-8 h-8"/>}<div><h3 className="font-semibold">{verified?'Integrity and chain checks passed':'Evidence checks incomplete or failed'}</h3><p className="text-sm mt-1">{verified?'Both content fingerprints and recorded custody proof validated.':'Review the independent check results below.'}</p></div></div></div>
         <div className="metric-card"><div className="flex justify-between items-end"><span className="muted">Check score</span><span className="metric-value">{result.trust_score}%</span></div><div className="bg-slate-800 h-2 rounded-full mt-3 overflow-hidden"><div className={'h-full rounded-full '+(verified?'bg-teal-400':'bg-amber-400')} style={{width:Math.max(0,Math.min(100,result.trust_score))+'%'}}/></div><p className="hint mt-2">A check score is not a legal or authenticity certification.</p></div>
         <div className="divide-y divide-slate-700">{[{label:'File integrity',pass:result.integrity,info:false},{label:'Chain proof',pass:result.chain,info:false},{label:'Metadata match (informational)',pass:result.metadata,info:true}].map(c=><div className="flex flex-wrap justify-between gap-2 items-center py-3" key={c.label}><span className="text-sm">{c.label}</span><Status tone={c.pass?'success':c.info?'neutral':'danger'}>{c.pass?'Match / valid':c.info?'Mismatch':'Failed'}</Status></div>)}</div>
         <Value label="Computed SHA-256" value={hash}/>
       </div>}
     </Panel>
   </div>
   <div className="notice text-sm">This process checks fingerprints and the recorded registration/custody proof. It does not prove the original file was accurate or establish legal admissibility.</div>
 </section>
}
