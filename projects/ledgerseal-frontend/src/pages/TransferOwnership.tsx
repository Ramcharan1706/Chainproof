import { useState } from 'react';
import { evidenceAPI } from '../services/api';
import { useWallet } from '@txnlab/use-wallet-react';
import { useAlgoPayment } from '../utils/algoPayment';
import { useSnackbar } from 'notistack';
import algosdk from 'algosdk';
import CopyButton from '../components/CopyButton';


export default function TransferOwnership() {
  const [evidenceId, setEvidenceId] = useState('');
  const [newOwner, setNewOwner] = useState('');
  const [loading, setLoading] = useState(false);
  const [lastTxn, setLastTxn] = useState<string | null>(null);
  const [pending, setPending] = useState<{id:string; recipient:string; txnId:string} | null>(null);
  const { sendPayment } = useAlgoPayment();
  const { enqueueSnackbar } = useSnackbar();
  const { activeAddress } = useWallet();
  const handleTransfer = async () => {
    const id = evidenceId.trim();
    const recipient = newOwner.trim();
    if (!activeAddress || !id || !algosdk.isValidAddress(recipient)) {
      enqueueSnackbar('Connect your wallet and provide a valid evidence ID and recipient', { variant: 'warning' });
      return;
    }
    setLoading(true);
    try {
      let txnId = pending?.id === id && pending.recipient === recipient ? pending.txnId : undefined;
      if (!txnId) {
        const evidence = await evidenceAPI.get(id);
        if (evidence.owner !== activeAddress || evidence.proof_version !== 2 || !evidence.last_txn_id) throw new Error('Only the current owner of validated evidence can transfer it.');
        if (recipient === activeAddress) throw new Error('Recipient must be different from owner.');
        const proof = await sendPayment({receiver:recipient,note:`chainproof:v2:transfer:${evidence.file_hash}:${evidence.last_txn_id}`});
        if (!proof.success || !proof.txId) throw new Error(proof.error || 'Signature failed');
        txnId = proof.txId; setPending({id,recipient,txnId}); setLastTxn(txnId);
      }
      await evidenceAPI.transfer(id, recipient, txnId);
      setPending(null);
      enqueueSnackbar('Confirmed custody transfer', { variant: 'success' });
      setEvidenceId(''); setNewOwner('');
    } catch (error) {
      enqueueSnackbar('Transfer failed: ' + (error as Error).message, { variant: 'error' });
    } finally {
      setLoading(false);
    }
  };


  return (
    <div className="space-y-5 max-w-lg mx-auto">
      <h1 className="text-3xl font-bold">Transfer Ownership</h1>
      <p className="text-xs text-white/60">Use this form to move evidence ownership on-chain. Your wallet must be connected.</p>

      <div className="grid grid-cols-1 gap-3">
        <label className="space-y-1">
          <span className="text-sm text-white/70">Evidence ID</span>
          <input
            value={evidenceId}
            onChange={(e) => {setPending(null); setEvidenceId(e.target.value)}}
            placeholder="e.g. ev_a1b2c3d4"
            className="p-2 border rounded w-full bg-white/5 border-white/20"
          />
        </label>

        <label className="space-y-1">
          <span className="text-sm text-white/70">New Owner Wallet</span>
          <input
            value={newOwner}
            onChange={(e) => {setPending(null); setNewOwner(e.target.value)}}
            placeholder="Algorand address"
            className="p-2 border rounded w-full bg-white/5 border-white/20"
          />
        </label>

        <button
          onClick={handleTransfer}
          disabled={loading || !activeAddress}
          className="btn-primary w-full"
        >
          {loading ? 'Transferring...' : pending ? 'Retry confirmation' : 'Sign custody transfer'}
        </button>
      </div>

      {lastTxn && (
        <div className="form-card p-4 border rounded-lg bg-white/5 border-white/20">
          <p className="text-sm text-white/70">Last transfer transaction</p>
          <div className="flex items-center justify-between gap-2">
            <code className="text-xs font-mono break-all">{lastTxn}</code>
            <CopyButton text={lastTxn} label="Copy txn ID" />
          </div>
        </div>
      )}
    </div>
  );
}

