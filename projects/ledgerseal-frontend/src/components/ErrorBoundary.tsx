import React,{ReactNode} from 'react'
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline'
export default class ErrorBoundary extends React.Component<{children:ReactNode},{hasError:boolean}>{
  state={hasError:false}
  static getDerivedStateFromError(){return {hasError:true}}
  render():ReactNode{
    if(this.state.hasError)return <div className="min-h-screen flex items-center justify-center p-5"><section className="panel max-w-lg w-full text-center space-y-4"><span className="empty-icon mx-auto"><ExclamationTriangleIcon className="w-6 h-6"/></span><h1 className="page-heading">Something went wrong</h1><p className="muted">The workspace could not load correctly. Reload to try again.</p><button className="btn-primary" onClick={()=>window.location.reload()}>Reload workspace</button></section></div>
    return this.props.children
  }
}
