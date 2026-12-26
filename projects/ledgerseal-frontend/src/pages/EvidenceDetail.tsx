import { Link,useParams,useOutletContext } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeftIcon,DocumentTextIcon,MagnifyingGlassIcon, ArrowsRightLeftIcon, ClockIcon } from '@heroicons/react/24/outline'
import { useWalletSession } from '../auth/WalletSession'
import { evidenceAPI } from '../services/api'
import { dateLabel,evidenceName,PageHeader,Panel,Value,LoadingState,ErrorState } from '../components/ui/Primitives'
import { EvidenceRecord,ProofStatus } from '../components/ui/EvidenceRegistry'
export default function EvidenceDetail(){
  const {id}=useParams()
  const {identity}=useWalletSession()
  const canRegister=useOutletContext<{canRegister?:boolean}|null>()?.canRegister!==false
  const {data:record,isLoading,isError,refetch}=useQuery<EvidenceRecord>({queryKey:['evidence',id],queryFn:()=>evidenceAPI.get(id!),enabled:!!id})
  if(isLoading)return <LoadingState label="Loading evidence details…"/>
  if(isError||!record)return <section className="page"><PageHeader title="Evidence details"/><ErrorState message="This evidence record could not be loaded or is not accessible to your wallet." retry={()=>void refetch()}/><Link className="btn-outline self-start" to="/history">Back to registry</Link></section>
  let metadata:Record<string,unknown>={}
  try{const value=JSON.parse(record.metadata);if(value&&typeof value==='object'&&!Array.isArray(value))metadata=value}catch{}
  const canTransfer=canRegister&&record.owner===identity?.address&&record.proof_version===2
  return <section className="page">
    <Link to="/history" className="text-link flex items-center gap-2 self-start"><ArrowLeftIcon className="w-4 h-4"/>Evidence registry</Link>
    <PageHeader title={evidenceName(record.metadata)} description="Evidence detail and registration proof." actions={<ProofStatus record={record}/>}/>
    <div className="grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-4">
      <Panel title="Evidence identity"><div className="space-y-4"><Value label="Evidence ID" value={record.id}/><Value label="SHA-256 fingerprint" value={record.file_hash}/><Value label="BLAKE2b fingerprint" value={record.secondary_hash}/></div></Panel>
      <Panel title="Registration"><div className="space-y-4"><div><p className="hint">Registered</p><p className="font-semibold mt-1">{dateLabel(record.timestamp)}</p></div><Value label="Current owner" value={record.owner}/><Value label="Registration transaction" value={record.txn_id}/>{record.last_txn_id&&record.last_txn_id!==record.txn_id&&<Value label="Latest custody transaction" value={record.last_txn_id}/>}</div></Panel>
    </div>
    <Panel title="Recorded metadata" description="Metadata is informational and is not a standalone integrity verdict."><dl className="grid sm:grid-cols-2 gap-3">{Object.entries(metadata).length?Object.entries(metadata).map(([key,value])=><div key={key} className="value-block block"><dt className="hint capitalize">{key}</dt><dd className="mt-1 text-sm break-words">{typeof value==='object'?JSON.stringify(value):String(value)}</dd></div>):<div className="hint">No readable metadata recorded.</div>}</dl></Panel>
    <Panel title="Next actions"><div className="flex flex-wrap gap-3"><Link className="btn-primary" to={'/verify?id='+encodeURIComponent(record.id)}><MagnifyingGlassIcon className="w-5 h-5"/>Verify file</Link><Link className="btn-outline" to={'/chain?id='+encodeURIComponent(record.id)}><ClockIcon className="w-5 h-5"/>View custody</Link><Link className="btn-outline" to={'/certificate/'+encodeURIComponent(record.id)}><DocumentTextIcon className="w-5 h-5"/>Generate certificate</Link>{canTransfer&&<Link className="btn-outline" to={'/transfer?id='+encodeURIComponent(record.id)}><ArrowsRightLeftIcon className="w-5 h-5"/>Transfer custody</Link>}</div></Panel>
  </section>
}
