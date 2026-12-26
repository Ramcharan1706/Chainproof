import { useQuery } from '@tanstack/react-query'
import { Link, useOutletContext } from 'react-router-dom'
import { DocumentPlusIcon } from '@heroicons/react/24/outline'
import { evidenceAPI } from '../services/api'
import { PageHeader, Panel, ErrorState, LoadingState } from '../components/ui/Primitives'
import { EvidenceRecord, EvidenceRegistry } from '../components/ui/EvidenceRegistry'
export default function EvidenceHistory(){
  const {data:records=[],isLoading,isError,isFetching,refetch}=useQuery<EvidenceRecord[]>({queryKey:['evidence'],queryFn:evidenceAPI.list})
  const canRegister=useOutletContext<{canRegister?:boolean}|null>()?.canRegister!==false
  return <section className="page"><PageHeader title="Evidence registry" description="Browse the latest registered records you are authorized to access." actions={canRegister&&<Link to="/upload" className="btn-primary"><DocumentPlusIcon className="w-5 h-5"/>Register evidence</Link>}/>
    <Panel title="All accessible records" description={isLoading||isError?'':records.length+' records (up to the latest 500)'} actions={<button className="btn-outline" disabled={isFetching} onClick={()=>void refetch()}>{isFetching?'Refreshing…':'Refresh'}</button>}>{isLoading?<LoadingState/>:isError?<ErrorState message="Could not load evidence history." retry={()=>void refetch()}/>:<EvidenceRegistry records={records} canRegister={canRegister}/>}</Panel></section>
}
