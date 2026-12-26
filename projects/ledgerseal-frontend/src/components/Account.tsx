import { useWallet } from '@txnlab/use-wallet-react'
import { ArrowLeftOnRectangleIcon, WalletIcon } from '@heroicons/react/24/outline'
import { useMemo, useState } from 'react'
import CopyButton from './CopyButton'
import { ellipseAddress } from '../utils/ellipseAddress'
import { getAlgodConfigFromViteEnvironment } from '../utils/network/getAlgoClientConfigs'

const Account = () => {
  const { activeAddress, wallets } = useWallet()
  const [disconnecting, setDisconnecting] = useState(false)
  const [error, setError] = useState('')
  const algoConfig = getAlgodConfigFromViteEnvironment()

  const networkName = useMemo(() => {
    return algoConfig.network === '' ? 'localnet' : algoConfig.network.toLocaleLowerCase()
  }, [algoConfig.network])

  const activeWallet = wallets?.find(wallet => wallet.isActive)

  async function disconnectWallet() {
    if (!activeWallet) {
      localStorage.removeItem('@txnlab/use-wallet:v3')
      window.location.reload()
      return
    }

    setError('')
    setDisconnecting(true)
    try {
      await activeWallet.disconnect()
    } catch (disconnectError) {
      setError(disconnectError instanceof Error ? disconnectError.message : 'Unable to disconnect wallet.')
    } finally {
      setDisconnecting(false)
    }
  }

  if (!activeAddress) {
    return (
      <div className="notice">
        <p className="hint">No wallet is currently connected.</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <span className="metric-icon teal">
          {activeWallet?.metadata.icon ? (
            <img
              src={activeWallet.metadata.icon}
              alt=""
              className="w-5 h-5 object-contain"
            />
          ) : (
            <WalletIcon className="w-5 h-5" aria-hidden="true" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{activeWallet?.metadata.name || 'Algorand wallet'}</p>
          <p className="hint">Connected to {networkName}</p>
        </div>
        <span className="pill pill-success">
          <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
          Connected
        </span>
      </div>

      <div className="value-block">
        <code title={activeAddress}>{ellipseAddress(activeAddress, 9)}</code>
        <CopyButton text={activeAddress} label="Copy wallet address" />
      </div>

      {error && <p role="alert" className="error-panel">{error}</p>}

      <div className="grid grid-cols-2 gap-2">
        <a
          className="btn-outline"
          target="_blank"
          rel="noreferrer"
          href={`https://lora.algokit.io/${networkName}/account/${encodeURIComponent(activeAddress)}/`}
        >
          View explorer
        </a>
        <button
          type="button"
          className="btn-outline"
          disabled={disconnecting}
          onClick={() => void disconnectWallet()}
        >
          <ArrowLeftOnRectangleIcon className="w-5 h-5" aria-hidden="true" />
          {disconnecting ? 'Disconnecting…' : 'Disconnect'}
        </button>
      </div>
    </div>
  )
}

export default Account
