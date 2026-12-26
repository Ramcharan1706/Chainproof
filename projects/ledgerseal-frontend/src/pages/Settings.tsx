import { useWallet } from '@txnlab/use-wallet-react'
import { useWalletSession } from '../auth/WalletSession'
import { getAlgodConfigFromViteEnvironment } from '../utils/network/getAlgoClientConfigs'
import { ArrowLeftOnRectangleIcon, WalletIcon, ShieldCheckIcon } from '@heroicons/react/24/outline'
import { PageHeader,Panel,Value,Status,dateLabel,ErrorState } from '../components/ui/Primitives'
import { useState } from 'react'
import ConnectWalletModal from '../components/ConnectWalletModal'
export default function Settings(){
 const {activeAddress,wallets}=useWallet()
 const {identity,busy,signOut,error}=useWalletSession()
 const [open,setOpen]=useState(false)
 const active=wallets?.find(w=>w.isActive)
 const network=getAlgodConfigFromViteEnvironment().network
 return <section className="page">
  <PageHeader title="Settings" description="Manage your wallet connection and current ChainProof session."/>
  <div className="grid lg:grid-cols-2 gap-4">
    <Panel title="Wallet connection" description="Your public wallet address identifies your individual account."><div className="space-y-4"><div className="flex gap-3 items-center"><span className="metric-icon teal"><WalletIcon className="w-6 h-6"/></span><div className="min-w-0"><p className="font-semibold">{active?.metadata.name||'Wallet'}</p><Status tone={activeAddress?'success':'neutral'}>{activeAddress?'Connected':'Disconnected'}</Status></div></div><Value label="Public wallet address" value={activeAddress}/><button className="btn-outline w-full" onClick={()=>setOpen(true)}>Manage wallet connection</button></div></Panel>
    <Panel title="Session and access" description="Session permissions are assigned by the backend, not the browser."><div className="space-y-4"><div className="flex items-center gap-3"><span className="metric-icon teal"><ShieldCheckIcon className="w-6 h-6"/></span><div><p className="font-semibold capitalize">{identity?.role||'No active session'}</p><p className="hint">Access expires {dateLabel(identity?.expiresAt)}</p></div></div><div className="notice"><p className="hint">{identity?.role==='admin'?'Administrator: inspect records and logs; cannot transfer evidence owned by another wallet.':identity?.role==='verifier'?'Verifier: check shared evidence IDs; cannot register or transfer.':'Investigator: register and transfer your own evidence, and verify shared evidence IDs.'}</p></div>{error&&<ErrorState message={error}/>}<button className="btn-outline w-full" disabled={busy} onClick={()=>void signOut()}><ArrowLeftOnRectangleIcon className="w-5 h-5"/>Sign out of ChainProof</button></div></Panel>
    <Panel title="Network"><dl className="space-y-3"><div className="flex justify-between items-center gap-3"><dt className="muted">Blockchain</dt><dd>Algorand</dd></div><div className="flex justify-between items-center gap-3"><dt className="muted">Network</dt><dd className="capitalize">{network}</dd></div><div className="flex justify-between items-center gap-3"><dt className="muted">Mode</dt><dd><Status tone="warning">Demonstration</Status></dd></div></dl></Panel>
    <Panel title="Supported wallets"><ul className="space-y-2">{wallets?.map(w=><li key={w.id} className="value-block"><img className="w-6 h-6 object-contain" alt="" src={w.metadata.icon}/><span className="flex-1">{w.metadata.name}</span>{w.isActive&&<Status tone="success">Active</Status>}</li>)}</ul>{!wallets?.length&&<p className="hint">No providers configured.</p>}</Panel>
  </div>
  <ConnectWalletModal isOpen={open} onClose={()=>setOpen(false)}/>
 </section>
}
