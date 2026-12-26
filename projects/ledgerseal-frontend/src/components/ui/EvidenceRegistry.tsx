import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { DocumentTextIcon, MagnifyingGlassIcon, ArrowRightIcon } from '@heroicons/react/24/outline'
import { ellipseAddress } from '../../utils/ellipseAddress'
import { dateLabel, evidenceName, EmptyState, Status } from './Primitives'

export interface EvidenceRecord { id:string; metadata:string; file_hash:string; secondary_hash:string; timestamp:number; owner:string; registration_owner?:string; txn_id:string; last_txn_id?:string; proof_version:number }
export function ProofStatus({record}:{record:EvidenceRecord}){return <Status tone={record.proof_version===2?'success':'warning'}>{record.proof_version===2?'Proof recorded':'Legacy / unproven'}</Status>}
const initials=(value:string)=>ellipseAddress(value,8)
export function EvidenceRegistry({records,limit,canRegister=true}:{records:EvidenceRecord[];limit?:number;canRegister?:boolean}){
  const [search,setSearch]=useState('')
  const [filter,setFilter]=useState<'all'|'proof'|'legacy'>('all')
  const [sort,setSort]=useState('new')
  const [page,setPage]=useState(1)
  const results=useMemo(()=>records.filter(record=>{
    const match=filter==='all'||(filter==='proof'?record.proof_version===2:record.proof_version!==2)
    return match&&[evidenceName(record.metadata),record.id,record.file_hash,record.owner].some(value=>String(value||'').toLowerCase().includes(search.trim().toLowerCase()))
  }).sort((a,b)=>sort==='new'?b.timestamp-a.timestamp:sort==='old'?a.timestamp-b.timestamp:evidenceName(a.metadata).localeCompare(evidenceName(b.metadata))),[records,search,filter,sort])
  const size=limit||12
  const totalPages=Math.max(1,Math.ceil(results.length/size))
  const safePage=Math.min(page,totalPages)
  const visible=results.slice((safePage-1)*size,safePage*size)
  if(!records.length)return <EmptyState title="No evidence records yet" description={canRegister?'Register a synthetic file to create your first proof record.':'No records are accessible to this wallet. You can verify a file using its shared evidence ID.'} icon={DocumentTextIcon} action={<Link className="btn-primary" to={canRegister?'/upload':'/verify'}>{canRegister?'Register evidence':'Verify evidence'}<ArrowRightIcon className="w-4 h-4"/></Link>}/>
  return <div className="space-y-4">
    <div className="flex flex-wrap gap-3 items-center">
      <div className="relative min-w-0 flex-1 basis-56"><MagnifyingGlassIcon className="w-4 h-4 absolute left-3 top-3.5 text-slate-400"/><input className="field pl-9" type="search" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}} aria-label="Search evidence" placeholder="Search filename, ID, hash or owner"/></div>
      <select aria-label="Filter proof status" className="field w-full sm:w-44" value={filter} onChange={e=>{setFilter(e.target.value as typeof filter);setPage(1)}}><option value="all">All proof statuses</option><option value="proof">Proof recorded</option><option value="legacy">Legacy / unproven</option></select>
      <select aria-label="Sort records" className="field w-full sm:w-36" value={sort} onChange={e=>{setSort(e.target.value);setPage(1)}}><option value="new">Newest first</option><option value="old">Oldest first</option><option value="name">Filename A–Z</option></select>
    </div>
    {!results.length?<EmptyState title="No matching evidence" description="Try another filename, owner, or proof status." action={<button className="btn-outline" onClick={()=>{setSearch('');setFilter('all');setPage(1)}}>Clear filters</button>}/>:
    <>
      <div className="hidden 2xl:block overflow-x-auto border border-[#273747] rounded-xl">
        <table className="data-table min-w-[660px]"><thead><tr><th scope="col">Evidence</th><th scope="col">Owner</th><th scope="col">Registered</th><th scope="col">Proof</th><th scope="col"><span className="sr-only">Open record</span></th></tr></thead><tbody>{visible.map(record=><tr key={record.id}><td className="max-w-[240px]"><div className="flex gap-3 items-center min-w-0"><span className="metric-icon"><DocumentTextIcon className="w-5 h-5"/></span><div className="min-w-0"><Link to={'/detail/'+encodeURIComponent(record.id)} className="font-semibold hover:text-teal-300 block truncate" title={evidenceName(record.metadata)}>{evidenceName(record.metadata)}</Link><p className="text-xs muted truncate" title={record.id}>{record.id}</p></div></div></td><td><code className="text-xs" title={record.owner}>{initials(record.owner)}</code></td><td className="text-xs muted whitespace-nowrap">{dateLabel(record.timestamp)}</td><td><ProofStatus record={record}/></td><td><Link className="icon-button" to={'/detail/'+encodeURIComponent(record.id)} aria-label={'View '+evidenceName(record.metadata)}><ArrowRightIcon className="w-4 h-4"/></Link></td></tr>)}</tbody></table>
      </div>
      <div className="2xl:hidden grid sm:grid-cols-2 gap-3">{visible.map(record=><article className="rounded-xl border border-[#304356] bg-[#0e1824] p-4 min-w-0" key={record.id}><div className="flex justify-between flex-wrap gap-2 items-center mb-3"><span className="metric-icon"><DocumentTextIcon className="w-5 h-5"/></span><ProofStatus record={record}/></div><Link className="font-semibold break-words text-link" to={'/detail/'+encodeURIComponent(record.id)}>{evidenceName(record.metadata)}</Link><p className="hint break-all mt-1">{record.id}</p><dl className="mt-3 space-y-1"><div><dt className="hint">Owner</dt><dd className="text-xs font-mono" title={record.owner}>{initials(record.owner)}</dd></div><div><dt className="hint">Registered</dt><dd className="text-xs">{dateLabel(record.timestamp)}</dd></div></dl><Link className="btn-outline w-full mt-4" to={'/detail/'+encodeURIComponent(record.id)}>View record<ArrowRightIcon className="w-4 h-4"/></Link></article>)}</div>
      <div className="flex flex-wrap justify-between gap-3 items-center"><p className="hint">Showing {(safePage-1)*size+1}–{Math.min(safePage*size,results.length)} of {results.length}</p><div className="flex items-center gap-2"><button className="btn-outline" disabled={safePage===1} onClick={()=>setPage(safePage-1)}>Previous</button><span className="hint">{safePage} / {totalPages}</span><button className="btn-outline" disabled={safePage===totalPages} onClick={()=>setPage(safePage+1)}>Next</button></div></div>
    </>}
  </div>
}
