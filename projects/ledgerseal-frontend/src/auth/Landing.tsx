import { useState } from 'react'
import { useWallet } from '@txnlab/use-wallet-react'
import { useWalletSession } from './WalletSession'
import ConnectWalletModal from '../components/ConnectWalletModal'
import { ArrowRightIcon, ShieldCheckIcon, FingerPrintIcon, LinkIcon, DocumentTextIcon, WalletIcon, CheckCircleIcon, LockClosedIcon } from '@heroicons/react/24/outline'
import { Status, ErrorState } from '../components/ui/Primitives'

export default function Landing(){
  const {activeAddress}=useWallet()
  const {loading,busy,signIn,error}=useWalletSession()
  const [open,setOpen]=useState(false)
  const path=[{icon:DocumentTextIcon,title:'Register an evidence file',desc:'Generate a fingerprint from its contents.'},{icon:FingerPrintIcon,title:'Anchor the fingerprint',desc:'Wallet-signed proof on Algorand TestNet.'},{icon:ShieldCheckIcon,title:'Verify and track custody',desc:'Compare the original file and recorded proofs.'}]
  return <div className="max-w-6xl mx-auto page">
    <section className="landing-hero grid lg:grid-cols-[1.15fr_0.85fr] items-center gap-10">
      <div className="space-y-5">
        <Status tone="success">Wallet-powered evidence</Status>
        <h1 className="landing-title">Know your evidence.<br/><span>Prove its integrity.</span></h1>
        <p className="text-base sm:text-lg muted max-w-lg leading-relaxed">Register digital evidence, verify its contents, and trace the chain of custody using Algorand TestNet.</p>
        <div className="flex flex-wrap gap-3 items-center">
          <button type="button" className="btn-primary" disabled={loading||busy} onClick={()=>activeAddress?void signIn():setOpen(true)}><WalletIcon className="w-5 h-5"/>{loading?'Checking session…':busy?'Approve in your wallet…':activeAddress?'Sign in with wallet':'Connect your wallet'}<ArrowRightIcon className="w-4 h-4"/></button>
        </div>
        <div className="flex items-start gap-2 hint"><LockClosedIcon className="w-4 h-4 mt-0.5 text-teal-300"/><span>{activeAddress ? "Your wallet is connected. Approve the sign-in signature to open the workspace." : "Connect a supported Algorand wallet, then approve a sign-in signature."}</span></div>
        <p className="hint">No email or password required. Sign-in is fee-free and is not submitted on-chain.</p>
        {activeAddress&&<div className="text-xs muted break-all">Connected wallet: {activeAddress}</div>}
        {error&&<ErrorState message={error}/>}
      </div>
      <div className="proof-card">
        <div className="flex justify-between items-center gap-2 mb-5"><h2 className="text-lg font-semibold">How evidence flows</h2><ShieldCheckIcon className="w-6 h-6 text-teal-300"/></div>
        <div className="proof-path">{path.map(({icon:Icon,title,desc},index)=><div key={title}><div className="proof-node"><span className="metric-icon teal"><Icon className="w-5 h-5"/></span><div className="min-w-0"><h3 className="font-semibold text-sm">{title}</h3><p className="hint mt-1">{desc}</p></div></div>{index<path.length-1&&<div className="h-4 w-px bg-teal-500/40 ml-8"/>}</div>)}</div>
        <div className="flex gap-2 items-start mt-5 pt-4 border-t border-white/10"><CheckCircleIcon className="w-5 h-5 text-teal-300"/><p className="hint">Your original file stays under your control. ChainProof records proof data, not an on-chain copy of the file.</p></div>
      </div>
    </section>
    <div className="grid md:grid-cols-3 gap-4">
      {[{icon:FingerPrintIcon,title:'File fingerprint',desc:'Compare SHA-256 and BLAKE2b fingerprints with a stored record.'},{icon:LinkIcon,title:'Chain of custody',desc:'Review recorded wallet-signed custody transfers.'},{icon:DocumentTextIcon,title:'Evidence certificates',desc:'Generate a PDF summary of proof and verification checks.'}].map(({icon:Icon,title,desc})=><article key={title} className="panel"><span className="metric-icon teal"><Icon className="w-5 h-5"/></span><h2 className="panel-title mt-4">{title}</h2><p className="panel-description">{desc}</p></article>)}
    </div>
    <p className="text-center hint">TestNet demonstration · Use synthetic, non-sensitive evidence only.</p>
    <ConnectWalletModal isOpen={open} onClose={()=>setOpen(false)}/>
  </div>
}
