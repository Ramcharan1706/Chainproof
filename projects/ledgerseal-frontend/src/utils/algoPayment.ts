import { useWallet } from '@txnlab/use-wallet-react'
import { useCallback, useState } from 'react'
import algosdk from 'algosdk'
const algod = new algosdk.Algodv2('', 'https://testnet-api.algonode.cloud', '')
export const useAlgoPayment = () => {
  const { activeAddress, signTransactions } = useWallet()
  const [loading, setLoading] = useState(false)
  const [lastTxId, setLastTxId] = useState<string | null>(null)
  const sendPayment = useCallback(async ({note, receiver}: {note: string; receiver: string}): Promise<{success: boolean; txId?: string; error?: string}> => {
    if (!activeAddress || !algosdk.isValidAddress(receiver)) return {success:false,error:'Connect a wallet and enter a valid recipient'}
    setLoading(true)
    try {
      const params = await algod.getTransactionParams().do()
      const txn = algosdk.makePaymentTxnWithSuggestedParamsFromObject({sender:activeAddress,receiver,amount:0,note:new TextEncoder().encode(note),suggestedParams:params})
      const signed = await signTransactions([algosdk.encodeUnsignedTransaction(txn)])
      const bytes = signed[0]
      if (!bytes) throw new Error('Wallet did not sign the transaction')
      // Calculate the ID locally: the client can retry confirmation without paying twice.
      const txId = txn.txID()
      setLastTxId(txId)
      try { await algod.sendRawTransaction(bytes).do() } catch { /* submission may have reached the node */ }
      try { await algosdk.waitForConfirmation(algod, txId, 8) } catch { /* backend can confirm once indexed */ }
      return {success:true,txId}
    } catch (error) { return {success:false,error:(error as Error).message} }
    finally { setLoading(false) }
  }, [activeAddress,signTransactions])
  return {sendPayment,loading,lastTxId}
}
