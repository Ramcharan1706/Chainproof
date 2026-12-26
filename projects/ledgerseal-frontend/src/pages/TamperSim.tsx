import { useState } from 'react'
import { BeakerIcon, FingerPrintIcon, ShieldExclamationIcon } from '@heroicons/react/24/outline'
import { PageHeader,Panel,Value,EmptyState,Status,ErrorState,fileSize } from '../components/ui/Primitives'
async function sha(bytes:Uint8Array<ArrayBuffer>){const digest=await crypto.subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')}
export default function TamperSim(){
 const [file,setFile]=useState<File|null>(null)
 const [result,setResult]=useState<{original:string;modified:string}|null>(null)
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 async function simulate(){
  if(!file||busy)return
  setBusy(true);setError('');setResult(null)
  try{const bytes=new Uint8Array(await file.arrayBuffer());if(!bytes.length)throw new Error('Choose a non-empty file.');const original=await sha(bytes);const changed=new Uint8Array(bytes);changed[0]^=1;const modified=await sha(changed);setResult({original,modified})}
  catch(e){setError((e as Error).message)}
  finally{setBusy(false)}
 }
 return <section className="page">
  <PageHeader title="Tamper lab" description="Explore how a single-byte change produces a different fingerprint. This experiment runs locally in your browser."/>
  <div className="grid lg:grid-cols-2 gap-4">
    <Panel title="Choose a sample file" description="The original file is not modified or uploaded."><div className="space-y-4"><label className="field-label" htmlFor="tamper-file">Sample file</label><input id="tamper-file" type="file" className="field" disabled={busy} onChange={e=>{const selected=e.target.files?.[0];setError('');setResult(null);if(selected&&selected.size>10*1024*1024){setError('Choose a file up to 10 MB.');setFile(null);e.target.value='';return}setFile(selected||null)}}/>{file&&<div className="value-block"><BeakerIcon className="w-6 h-6 text-teal-300"/><div className="min-w-0"><p className="font-semibold break-words">{file.name}</p><p className="hint">{fileSize(file.size)}</p></div></div>}<button className="btn-primary w-full" disabled={!file||!file.size||busy} onClick={()=>void simulate()}>{busy?'Comparing fingerprints…':'Simulate one-byte change'}</button>{error&&<ErrorState message={error}/>}</div></Panel>
    <Panel title="Fingerprint comparison"><div className="space-y-4">{result?<><Status tone={result.original!==result.modified?'warning':'neutral'}>{result.original!==result.modified?'Fingerprint changed':'Fingerprint unchanged'}</Status><Value label="Original SHA-256" value={result.original}/><Value label="Modified SHA-256" value={result.modified}/><div className="notice flex items-start gap-2"><ShieldExclamationIcon className="w-6 h-6 text-amber-300"/><p className="hint">Even a tiny change to file content changes its SHA-256 fingerprint. Integrity checks can detect that difference.</p></div></>:<EmptyState icon={FingerPrintIcon} title="Ready for comparison" description="Choose a file, then run the simulation to compare its original and modified hash."/>}</div></Panel>
  </div>
 </section>
}
