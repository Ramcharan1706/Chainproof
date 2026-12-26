import { ArrowLeftOnRectangleIcon, XMarkIcon, WalletIcon } from '@heroicons/react/24/outline'
import { useWallet } from '@txnlab/use-wallet-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import CopyButton from './CopyButton'
import { getAlgodConfigFromViteEnvironment } from '../utils/network/getAlgoClientConfigs'

export default function ConnectWalletModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { wallets, activeAddress } = useWallet()
  const activeWallet = wallets?.find(w => w.isActive)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    const el = dialog.current
    if (!el || !isOpen || pending) return
    el.showModal()
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { el.close(); document.body.style.overflow = previous }
  }, [isOpen, pending])
  useEffect(() => { if (isOpen) setError('') }, [isOpen])
  async function run(action: () => Promise<unknown>) {
    setError('')
    setPending(true)
    // Close the native dialog immediately so a wallet's own QR modal can receive input.
    dialog.current?.close()
    try { await action(); closeRef.current() }
    catch (e) { setError((e as Error).message || 'Unable to connect wallet. Please retry.') }
    finally { setPending(false) }
  }
  if (!isOpen) return null
  return createPortal(
    <dialog ref={dialog} aria-labelledby="wallet-modal-title" onCancel={e => { e.preventDefault(); onClose() }} className="w-[calc(100%-2rem)] max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto bg-[#111a26] text-slate-100 border border-slate-600 rounded-2xl p-5 sm:p-6 backdrop:bg-black/70">
      <div className="flex items-center justify-between gap-3 mb-5">
        <h2 id="wallet-modal-title" className="text-xl font-semibold tracking-tight">{activeAddress ? 'Connected wallet' : 'Connect wallet'}</h2>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close wallet dialog"><XMarkIcon className="w-5 h-5" /></button>
      </div>
      <p className="muted text-sm mb-4">Connect an Algorand wallet configured for {getAlgodConfigFromViteEnvironment().network}.</p>
      {error && <p role="alert" className="error-panel mb-4">{error}</p>}
      {activeAddress ? <div className="space-y-4">
        <div className="flex gap-2 items-center p-3 bg-slate-950/40 rounded-lg border border-slate-700"><code className="text-xs break-all flex-1 min-w-0">{activeAddress}</code><CopyButton text={activeAddress} label="Copy wallet address" /></div>
        <button className="btn-outline w-full" disabled={!activeWallet || pending} onClick={() => { if (activeWallet) void run(() => activeWallet.disconnect()) }}><ArrowLeftOnRectangleIcon className="w-5 h-5" /> Disconnect wallet</button>
      </div> : <div className="space-y-2">
        {wallets?.map(wallet => <button disabled={pending} key={wallet.id} onClick={() => void run(() => wallet.connect())} className="w-full flex items-center gap-3 p-4 rounded-xl text-left border border-slate-700 bg-[#0b121c] hover:bg-slate-700/50">
          {wallet.metadata.icon ? <img src={wallet.metadata.icon} alt="" className="w-7 h-7 object-contain" /> : <WalletIcon className="w-6 h-6" />}
          <span className="font-medium flex-1">{wallet.metadata.name}</span><span className="text-teal-300 text-xs">Connect</span>
        </button>)}
        {!wallets?.length && <p className="muted">No wallet providers are configured.</p>}
      </div>}
      <button className="btn-outline w-full mt-5" onClick={onClose}>Close</button>
    </dialog>, document.body)
}
