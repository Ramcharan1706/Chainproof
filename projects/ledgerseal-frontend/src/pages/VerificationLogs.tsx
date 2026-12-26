import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ClipboardDocumentListIcon, ChartBarIcon, CheckCircleIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline'
import { evidenceAPI } from '../services/api'
import { PageHeader,Panel,Metric,Status,EmptyState,ErrorState,LoadingState,dateLabel } from '../components/ui/Primitives'
interface Log{id:number; evidence_id:string; trust_score:number; result:string; timestamp:number}
function checks(raw:string):{integrity?:boolean;chain?:boolean;metadata?:boolean}{try{return JSON.parse(raw)||{}}catch{return {}}}
export default function VerificationLogs(){
 const {data:logs=[],isLoading,isError,isFetching,refetch}=useQuery<Log[]>({queryKey:['verification-logs'],queryFn:evidenceAPI.logs})
 const [search,setSearch]=useState('')
 const [filter,setFilter]=useState<'all'|'pass'|'attention'>('all')
 const [page,setPage]=useState(1)
 const pass=(log:Log)=>{const r=checks(log.result);return r.integrity===true&&r.chain===true}
 const passed=logs.filter(pass).length
 const avg=logs.length?Math.round(logs.reduce((sum,l)=>sum+l.trust_score,0)/logs.length):null
 const visible=logs.filter(l=>(filter==='all'||(filter==='pass'?pass(l):!pass(l)))&&l.evidence_id.toLowerCase().includes(search.trim().toLowerCase()))
 const pages=Math.max(1,Math.ceil(visible.length/12)),current=Math.min(page,pages)
 const rows=visible.slice((current-1)*12,current*12)
 const val=(n:string|number)=>isLoading||isError?'—':n
 return <section className="page">
  <PageHeader title="Verification logs" description="Review checks recorded for your wallet and their independent results." actions={<Link className="btn-primary" to="/verify">Verify evidence</Link>}/>
  <div className="grid sm:grid-cols-3 gap-4"><Metric icon={ClipboardDocumentListIcon} label="Recorded checks" value={val(logs.length)}/><Metric icon={CheckCircleIcon} tone="teal" label="Both checks passed" value={val(passed)}/><Metric icon={ChartBarIcon} label="Average check score" value={val(avg===null?'—':avg+'%')}/></div>
  <Panel title="Check history" actions={<button className="btn-outline" disabled={isFetching} onClick={()=>void refetch()}>{isFetching?'Refreshing…':'Refresh'}</button>}>
    {isLoading?<LoadingState/>:isError?<ErrorState message="Could not load your verification logs." retry={()=>void refetch()}/>:<>
      <div className="flex flex-wrap gap-3 items-center mb-4"><div className="relative min-w-0 flex-1 basis-52"><MagnifyingGlassIcon className="absolute w-4 h-4 left-3 top-3.5 text-slate-400"/><input type="search" className="field pl-9" aria-label="Search by evidence ID" placeholder="Search by evidence ID" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/></div><div className="segmented">{(['all','pass','attention'] as const).map(f=><button key={f} aria-pressed={filter===f} onClick={()=>{setFilter(f);setPage(1)}}>{f==='all'?'All':f==='pass'?'Passed':'Needs review'}</button>)}</div></div>
      {!rows.length?<EmptyState title={logs.length?'No matching checks':'No verification logs yet'} description={logs.length?'Change the search or filter.':'Run a verification to create a check record.'} action={<Link className="btn-outline" to="/verify">Verify a file</Link>}/>:<div className="space-y-3">{rows.map(log=>{const r=checks(log.result);return <article key={log.id} className="p-4 rounded-xl border border-[#304356] bg-[#0e1824] min-w-0"><div className="flex flex-wrap justify-between items-start gap-3"><div className="min-w-0 flex-1"><p className="hint">{dateLabel(log.timestamp)}</p><p className="text-sm font-semibold break-all mt-1">{log.evidence_id}</p></div><Status tone={pass(log)?'success':'warning'}>{pass(log)?'Passed':'Needs review'}</Status><div className="text-xl font-bold tabular-nums">{log.trust_score}%</div></div><div className="flex flex-wrap gap-2 mt-4"><Status tone={r.integrity===true?'success':r.integrity===false?'danger':'neutral'}>Integrity: {r.integrity===true?'valid':r.integrity===false?'failed':'unknown'}</Status><Status tone={r.chain===true?'success':r.chain===false?'danger':'neutral'}>Chain: {r.chain===true?'valid':r.chain===false?'failed':'unknown'}</Status><Status>Metadata: {r.metadata===true?'match':r.metadata===false?'mismatch':'unknown'}</Status></div><div className="h-1.5 rounded-full bg-slate-800 overflow-hidden mt-4"><div className={'h-full '+(pass(log)?'bg-teal-400':'bg-amber-400')} style={{width:Math.max(0,Math.min(100,log.trust_score))+'%'}}/></div><Link to={'/verify?id='+encodeURIComponent(log.evidence_id)} className="text-link mt-3 inline-block text-sm">Verify again</Link></article>})}</div>}
      {visible.length>0&&<div className="flex flex-wrap justify-between items-center gap-3 mt-4"><span className="hint">{visible.length} checks · Page {current} of {pages}</span><div className="flex gap-2"><button className="btn-outline" disabled={current===1} onClick={()=>setPage(current-1)}>Previous</button><button className="btn-outline" disabled={current===pages} onClick={()=>setPage(current+1)}>Next</button></div></div>}
    </>}
  </Panel>
 </section>
}
