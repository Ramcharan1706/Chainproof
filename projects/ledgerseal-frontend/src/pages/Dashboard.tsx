import { useQuery } from '@tanstack/react-query'
import { Link, useOutletContext } from 'react-router-dom'
import { DocumentTextIcon, ShieldCheckIcon, ClockIcon, DocumentPlusIcon, MagnifyingGlassIcon, ArrowRightIcon, ArrowsRightLeftIcon } from '@heroicons/react/24/outline'
import { evidenceAPI } from '../services/api'
import { PageHeader, Panel, Metric, ErrorState, LoadingState, Status } from '../components/ui/Primitives'
import { EvidenceRegistry, EvidenceRecord } from '../components/ui/EvidenceRegistry'
import { useWalletSession } from '../auth/WalletSession'
export default function Dashboard(){
  const {identity}=useWalletSession()
  const canRegister=useOutletContext<{canRegister?:boolean}|null>()?.canRegister!==false
  const {data:records=[],isLoading,isError,isFetching,refetch}=useQuery<EvidenceRecord[]>({queryKey:['evidence'],queryFn:evidenceAPI.list})
  const proof=records.filter(x=>x.proof_version===2).length
  const count=(value:number)=>isLoading||isError?'—':value
  return <section className="page">
    <PageHeader title="Evidence overview" description="Manage your evidence records and review their recorded proofs." actions={<><Link to="/verify" className="btn-outline"><MagnifyingGlassIcon className="w-5 h-5"/>Verify a file</Link>{canRegister&&<Link to="/upload" className="btn-primary"><DocumentPlusIcon className="w-5 h-5"/>Register evidence</Link>}</>}/>
    <div className="grid sm:grid-cols-3 gap-4">
      <Metric label="Accessible evidence" value={count(records.length)} icon={DocumentTextIcon} detail="Records available to your wallet"/>
      <Metric label="Proof recorded" value={count(proof)} icon={ShieldCheckIcon} tone="teal" detail="Version 2 registration proof"/>
      <Metric label="Legacy records" value={count(records.length-proof)} icon={ClockIcon} tone="amber" detail="Proof not established"/>
    </div>
    <div className="grid xl:grid-cols-[minmax(0,1fr)_280px] gap-4">
      <Panel title="Evidence registry" description="Search, filter, or open any accessible record." actions={<button className="btn-outline" disabled={isFetching} onClick={()=>void refetch()}>{isFetching?'Refreshing…':'Refresh'}</button>}>
        {isLoading?<LoadingState label="Loading evidence records…"/>:isError?<ErrorState message="Unable to load your evidence records." retry={()=>void refetch()}/>:<EvidenceRegistry records={records} canRegister={canRegister} limit={6}/>}
      </Panel>
      <div className="space-y-4">
        <Panel title="Your workspace"><div className="flex flex-wrap items-center gap-2"><Status tone="success">Signed in</Status><Status>{identity?.role||'Wallet'}</Status></div><div className="mt-4"><p className="hint">Algorand TestNet</p><p className="text-sm font-medium mt-1">Use only synthetic test files.</p></div><Link className="text-link flex items-center gap-2 mt-4" to="/settings">Wallet settings<ArrowRightIcon className="w-4 h-4"/></Link></Panel>
        <Panel title="Common actions"><div className="space-y-2">{[{path:'/verify',label:'Verify a fingerprint',icon:MagnifyingGlassIcon},{path:'/chain',label:'Review custody',icon:ClockIcon},...(canRegister?[{path:'/transfer',label:'Transfer ownership',icon:ArrowsRightLeftIcon}]:[])].map(({path,label,icon:Icon})=><Link key={path} to={path} className="nav-link border border-[#304356] bg-[#101923]"><Icon className="w-5 h-5"/><span className="flex-1">{label}</span><ArrowRightIcon className="w-4 h-4"/></Link>)}</div></Panel>
      </div>
    </div>
  </section>
}
