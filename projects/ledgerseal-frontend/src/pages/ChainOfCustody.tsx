import { useSearchParams,Link } from 'react-router-dom'
import { useEffect,useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ClockIcon, ArrowsRightLeftIcon, ShieldCheckIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline'
import { evidenceAPI } from '../services/api'
import { PageHeader,Panel,ErrorState,LoadingState,EmptyState,Value,dateLabel,Status,evidenceName } from '../components/ui/Primitives'
import type { EvidenceRecord } from '../components/ui/EvidenceRegistry'
type Custody={id:number|string;from_owner:string;to_owner:string;timestamp:number;txn_id:string}
export default function ChainOfCustody(){
 const [params,setParams]=useSearchParams()
 const id=params.get('id')||''
 const [draft,setDraft]=useState(id)
 useEffect(()=>setDraft(id),[id])
 const {data,isLoading,isError,error,refetch}=useQuery<{record:EvidenceRecord;events:Custody[]}>({queryKey:['custody',id],queryFn:async()=>{const [record,events]=await Promise.all([evidenceAPI.get(id),evidenceAPI.history(id)]);return {record,events}},enabled:!!id})
 const events=data?.events||[]
 return <section className="page">
  <PageHeader title="Chain of custody" description="Inspect the registration and subsequent custody events recorded for evidence."/>
  <Panel title="Find evidence"><form className="flex flex-wrap gap-3 items-end" onSubmit={e=>{e.preventDefault();if(draft.trim())setParams({id:draft.trim()})}}><div className="flex-1 basis-56 min-w-0"><label htmlFor="custody-id" className="field-label">Evidence ID</label><input id="custody-id" className="field" value={draft} onChange={e=>setDraft(e.target.value)} placeholder="ev_…" spellCheck={false}/></div><button type="submit" className="btn-primary" disabled={!draft.trim()}><MagnifyingGlassIcon className="w-5 h-5"/>Load timeline</button><button type="button" className="btn-outline" onClick={()=>{setDraft('');setParams({})}}>Clear</button></form></Panel>
  {!id?<Panel title="Custody timeline"><EmptyState icon={ClockIcon} title="Select an evidence record" description="Enter an evidence ID or open a record from the registry." action={<Link className="btn-outline" to="/history">Open registry</Link>}/></Panel>:isLoading?<LoadingState label="Loading recorded custody events…"/>:isError?<ErrorState message={(error as Error)?.message||'Unable to load custody records.'} retry={()=>void refetch()}/>:data&&<div className="grid lg:grid-cols-[minmax(0,1fr)_290px] gap-4">
    <Panel title="Custody timeline" description="Stored events in registration and transfer order.">
      <div className="timeline-item"><span className="timeline-marker"><ShieldCheckIcon className="w-5 h-5"/></span><div className="rounded-xl border border-[#304356] bg-[#0e1824] p-4 space-y-3"><div className="flex flex-wrap justify-between items-center gap-2"><h3 className="font-semibold">Original registration</h3><p className="hint">{dateLabel(data.record.timestamp)}</p></div><Status tone={data.record.proof_version===2?'success':'warning'}>{data.record.proof_version===2?'Proof recorded':'Legacy record'}</Status><Value label="Registration owner" value={data.record.registration_owner||data.record.owner}/><Value label="Registration transaction" value={data.record.txn_id}/></div></div>
      {events.map(ev=><div className="timeline-item" key={ev.id}><span className="timeline-marker"><ArrowsRightLeftIcon className="w-5 h-5"/></span><div className="rounded-xl border border-[#304356] bg-[#0e1824] p-4 space-y-3"><div className="flex flex-wrap justify-between items-center gap-2"><h3 className="font-semibold">Custody transfer recorded</h3><p className="hint">{dateLabel(ev.timestamp)}</p></div><Value label="From" value={ev.from_owner}/><Value label="To" value={ev.to_owner}/><Value label="Transaction ID" value={ev.txn_id}/></div></div>)}
      {!events.length&&<p className="hint ml-12 mt-2">No subsequent custody transfers recorded.</p>}
    </Panel>
    <Panel title="Evidence summary"><p className="font-semibold break-words">{evidenceName(data.record.metadata)}</p><p className="hint break-all mt-1">{data.record.id}</p><div className="mt-4 space-y-4"><div><p className="hint">Recorded transfers</p><p className="metric-value mt-1">{events.length}</p></div><Value label="Current owner" value={data.record.owner}/><Link to={'/detail/'+encodeURIComponent(data.record.id)} className="btn-outline w-full">Open evidence</Link><Link to={'/verify?id='+encodeURIComponent(data.record.id)} className="btn-primary w-full">Verify file and proof</Link></div></Panel>
  </div>}
 </section>
}
