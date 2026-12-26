import { useParams } from 'react-router-dom'
import { useState,useEffect } from 'react'
import { ArrowDownTrayIcon,ArrowTopRightOnSquareIcon,DocumentTextIcon,ShieldCheckIcon } from '@heroicons/react/24/outline'
import { evidenceAPI } from '../services/api'
import { PageHeader,Panel,EmptyState,ErrorState } from '../components/ui/Primitives'
export default function Certificate(){
 const {id}=useParams()
 const [evidenceId,setEvidenceId]=useState(id||'')
 const [certificate,setCertificate]=useState<string|null>(null)
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 useEffect(()=>()=>{if(certificate)URL.revokeObjectURL(certificate)},[certificate])
 async function generate(){
   if(!evidenceId.trim()||busy)return
   setBusy(true);setError('');setCertificate(null)
   try{const bytes=await evidenceAPI.certificate(evidenceId.trim());setCertificate(URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})))}
   catch(e){setError((e as Error).message||'Could not generate the certificate.')}
   finally{setBusy(false)}
 }
 return <section className="page">
  <PageHeader title="Evidence certificates" description="Generate a PDF snapshot of the evidence record and its latest verification checks."/>
  <div className="grid lg:grid-cols-2 gap-4">
    <Panel title="Generate certificate" description="Only records accessible to your wallet can be used."><form className="space-y-4" onSubmit={e=>{e.preventDefault();void generate()}}><div><label htmlFor="cert-id" className="field-label">Evidence ID</label><input id="cert-id" className="field" value={evidenceId} disabled={busy} spellCheck={false} placeholder="ev_…" onChange={e=>{setEvidenceId(e.target.value);setCertificate(null);setError('')}}/></div><button type="submit" className="btn-primary w-full" disabled={busy||!evidenceId.trim()}><DocumentTextIcon className="w-5 h-5"/>{busy?'Generating PDF…':'Generate PDF certificate'}</button>{error&&<ErrorState message={error}/>}</form><div className="notice mt-5"><h3 className="font-semibold flex gap-2 items-center"><ShieldCheckIcon className="w-5 h-5"/>About this certificate</h3><p className="hint mt-2">It summarizes recorded proof information. It is not a legally certified forensic report or guarantee of evidentiary admissibility.</p></div></Panel>
    <Panel title="Certificate output">
      {!certificate?<EmptyState icon={DocumentTextIcon} title={busy?'Preparing certificate':'No certificate generated'} description="Generate a PDF using an evidence ID to view or download it."/>:<div className="space-y-4"><div className="notice notice-success"><p className="font-semibold">PDF is ready</p><p className="text-sm break-all mt-1">{evidenceId.trim()}</p></div><div className="rounded-xl bg-[#0b121c] overflow-hidden border border-slate-700"><object data={certificate} type="application/pdf" aria-label="PDF certificate preview" className="w-full h-[430px]"><p className="p-4 muted">PDF preview is not supported in this browser. Use the open or download buttons.</p></object></div><div className="flex flex-wrap gap-3"><a href={certificate} target="_blank" rel="noopener noreferrer" className="btn-outline"><ArrowTopRightOnSquareIcon className="w-4 h-4"/>Open PDF</a><a href={certificate} download={'certificate-'+evidenceId.trim()+'.pdf'} className="btn-primary"><ArrowDownTrayIcon className="w-4 h-4"/>Download PDF</a></div></div>}
    </Panel>
  </div>
 </section>
}
