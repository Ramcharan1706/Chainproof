import type { ComponentType, ReactNode } from 'react'
import { ExclamationTriangleIcon, CircleStackIcon } from '@heroicons/react/24/outline'
import CopyButton from '../CopyButton'

type Icon = ComponentType<{className?: string; 'aria-hidden'?: boolean | 'true' | 'false'}>
export function PageHeader({title,description,actions}: {title: string;description?: string;actions?: ReactNode}) {
  return <header className="page-header"><div className="min-w-0"><h1 className="page-heading">{title}</h1>{description && <p className="page-description">{description}</p>}</div>{actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}</header>
}
export function Panel({title,description,actions,children,className=''}:{title?:string;description?:string;actions?:ReactNode;children:ReactNode;className?:string}) {
  return <section className={'panel '+className}>{(title||description||actions) && <div className="panel-header"><div className="min-w-0">{title && <h2 className="panel-title">{title}</h2>}{description && <p className="panel-description">{description}</p>}</div>{actions}</div>}{children}</section>
}
export function EmptyState({icon:Icon=CircleStackIcon,title,description,action}:{icon?:Icon;title:string;description?:string;action?:ReactNode}){
  return <div className="empty-state"><span className="empty-icon"><Icon className="w-6 h-6" aria-hidden="true"/></span><h3 className="font-semibold text-base">{title}</h3>{description&&<p className="muted text-sm max-w-sm">{description}</p>}{action&&<div className="mt-2">{action}</div>}</div>
}
export function ErrorState({message,retry}:{message:string;retry?:()=>void}){
  return <div role="alert" className="error-panel flex flex-wrap justify-between gap-3 items-start"><div className="flex gap-2 min-w-0"><ExclamationTriangleIcon className="w-5 h-5 mt-0.5"/><p className="text-sm">{message}</p></div>{retry&&<button className="btn-outline" onClick={retry}>Retry</button>}</div>
}
export function LoadingState({label='Loading…'}:{label?:string}){
  return <div role="status" className="empty-state"><span aria-hidden="true" className="w-7 h-7 rounded-full border-2 border-teal-400/25 border-t-teal-300 animate-spin"/><span className="muted">{label}</span></div>
}
export function Metric({label,value,icon:Icon,tone='',detail}:{label:string;value:number|string;icon:Icon;tone?:string;detail?:string}){
  return <article className="metric-card"><div className="flex justify-between items-center gap-3 mb-4"><p className="muted text-sm font-medium">{label}</p><span className={'metric-icon '+tone}><Icon className="w-5 h-5" aria-hidden="true"/></span></div><div className="metric-value">{value}</div>{detail&&<p className="hint mt-2">{detail}</p>}</article>
}
export function Value({value,label}:{value?:string|null;label:string}){
  return <div className="min-w-0"><p className="field-label">{label}</p><div className="value-block"><code>{value||'Not available'}</code>{value&&<CopyButton text={value} label={'Copy '+label}/>}</div></div>
}
export function Status({children,tone='neutral'}:{children:ReactNode;tone?:'success'|'warning'|'danger'|'neutral'}){
  return <span className={'pill pill-'+tone}><span className="h-1.5 w-1.5 rounded-full bg-current shrink-0" aria-hidden="true"/>{children}</span>
}
export function dateLabel(seconds?:number){return typeof seconds==='number'&&Number.isFinite(seconds)?new Date(seconds*1000).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'—'}
export function fileSize(bytes:number){return bytes<1024?bytes+' B':bytes<1024*1024?(bytes/1024).toFixed(1)+' KB':(bytes/(1024*1024)).toFixed(1)+' MB'}
export function evidenceName(metadata?:string){try{const name=JSON.parse(metadata||'{}').name;return typeof name==='string'&&name.trim()?name:'Untitled evidence'}catch{return 'Untitled evidence'}}
