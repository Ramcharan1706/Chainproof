import React, { useState, useCallback, useEffect, useRef } from 'react';
import { ArrowUpTrayIcon, CheckCircleIcon, ClockIcon, ExclamationTriangleIcon, DocumentIcon, LinkIcon } from '@heroicons/react/24/outline';
import { useWallet } from '@txnlab/use-wallet-react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { PageHeader, Panel, Value, Status, ErrorState } from '../components/ui/Primitives';
import CopyButton from '../components/CopyButton';
import { evidenceAPI } from '../services/api';
import { useAlgoPayment } from '../utils/algoPayment';

type Step = 'file' | 'hash' | 'payment' | 'backend' | 'success' | 'error';

const computeSHA256 = async (file: File): Promise<string> => {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
};

const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

export default function Upload() {
  const [step, setStep] = useState<Step>('file');
  const [file, setFile] = useState<File | null>(null);
  const [hash, setHash] = useState('');
  const [txnId, setTxnId] = useState('');
  const [evidenceId, setEvidenceId] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error,setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { activeAddress, isReady } = useWallet();
  const { sendPayment, ensureSubmitted, loading: paymentLoading } = useAlgoPayment();
  const { enqueueSnackbar } = useSnackbar();
  const queryClient = useQueryClient();

  const reset = () => {
    setStep('file');
    setError('');
    setFile(null);
    setHash('');
    setTxnId('');
    setEvidenceId('');
    setPreviewUrl('');
    setIsProcessing(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(true);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile && droppedFile.size <= 10 * 1024 * 1024) {
      setFile(droppedFile); setError('');
    } else {
      setError('Choose a file no larger than 10 MB.');
    }
  };

  const onFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;
    if (selectedFile.size <= 10 * 1024 * 1024) {
      setFile(selectedFile); setError('');
    } else {
      setError('Choose a file no larger than 10 MB.');
    }
  };

  const generateHash = useCallback(async () => {
    if (!file) return;
    try {
      setIsProcessing(true);
      setError('');
      const fileHash = await computeSHA256(file);
      setHash(fileHash);
      setStep('hash');
    } catch (error) {
      setError('Hash generation failed. Please retry.');
      setStep('error');
    } finally {
      setIsProcessing(false);
    }
  }, [file, enqueueSnackbar]);

  const processPayment = useCallback(async () => {
    if (!activeAddress || !hash || !file) {
      enqueueSnackbar('Wallet not connected or missing data', { variant: 'error' });
      return;
    }

    try {
      setIsProcessing(true);
      setError('');
      const result = await sendPayment({
        note: `chainproof:v2:register:${hash}:${await computeSHA256(new File([JSON.stringify({name:file.name,size:file.size})], 'metadata'))}`,
        receiver: activeAddress,
      });

      if (!result.success || !result.txId) {
        throw new Error(result.error || 'Payment failed');
      }

      setTxnId(result.txId);
      setStep('payment');
      enqueueSnackbar(`Payment TX: ${result.txId.slice(0, 8)}...`, { variant: 'success' });
    } catch (error: any) {
      console.error('Payment error:', error);
      setError(error.message || 'Wallet signature failed.');
      setStep('hash');
    } finally {
      setIsProcessing(false);
    }
  }, [activeAddress, hash, file, sendPayment, enqueueSnackbar]);

  const uploadToBackend = useCallback(async () => {
    if (!activeAddress || !file || !hash || !txnId) return;

    try {
      setIsProcessing(true);
      setError('');

      await ensureSubmitted(txnId);
      const formData = new FormData();
      formData.append('file', file);
      formData.append('txnId', txnId);
      formData.append('hash', hash);
      formData.append('owner', activeAddress);
      formData.append('metadata', JSON.stringify({ name: file.name, size: file.size }));

      const response = await evidenceAPI.register(formData);

      setEvidenceId(response.evidenceId || '');
      setStep('success');
      void queryClient.invalidateQueries({queryKey: ['evidence']});

      enqueueSnackbar('Evidence hash registered on TestNet', { variant: 'success' });
    } catch (error: any) {
      console.error('Backend upload error:', error);
      setError(error.message || 'Record could not be saved. Retry the same proof.');
      setStep('payment'); // Retry the same proof; never ask the wallet to pay again.
    } finally {
      setIsProcessing(false);
    }
  }, [activeAddress, file, hash, txnId, enqueueSnackbar, queryClient, ensureSubmitted]);

  const handleNext = useCallback(() => {
    switch (step) {
      case 'file':
        return generateHash();
      case 'hash':
        return processPayment();
      case 'payment':
        return uploadToBackend();
      default:
        return;
    }
  }, [step, generateHash, processPayment, uploadToBackend]);

  useEffect(() => {
    if (file) {
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    return undefined;
  }, [file]);

  const steps = ['Select file', 'Sign proof', 'Save record', 'Complete'];
  const current = step === 'file' || step === 'error' ? 0 : step === 'hash' ? 1 : step === 'success' ? 3 : 2;
  const busy = isProcessing || paymentLoading;
  return <section className="page">
    <PageHeader title="Register evidence" description="Create a fingerprint from a file, anchor it with a wallet-signed proof, and save the record."/>
    <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2" aria-label="Registration progress">{steps.map((label,index)=><li key={label} className="step-item" data-state={index===current?'current':index<current?'done':'future'} aria-current={index===current?'step':undefined}><span className="step-number">{index<current?'✓':index+1}</span><span>{label}</span></li>)}</ol>
    <div className="grid lg:grid-cols-[minmax(0,1fr)_300px] gap-4">
      <Panel title={step==='file'?'Select evidence file':step==='hash'?'Review and sign proof':step==='payment'?'Save the record':step==='success'?'Registration complete':'File could not be processed'}>
        {error&&<div className="mb-4"><ErrorState message={error}/></div>}
        {step==='file'&&<div className="space-y-4">
          <div className={'border-2 border-dashed rounded-xl p-8 sm:p-12 text-center '+(dragActive?'border-teal-400 bg-teal-500/10':'border-slate-600 bg-[#0c1722]')} onDragOver={e=>{if(!busy)onDragOver(e);else e.preventDefault()}} onDrop={e=>{if(!busy)onDrop(e);else e.preventDefault()}} onDragLeave={()=>setDragActive(false)}>
            <span className="empty-icon mx-auto mb-4 text-teal-300"><ArrowUpTrayIcon className="w-7 h-7"/></span><h2 className="font-semibold text-lg">Drag and drop your file</h2><p className="muted mt-2 mb-4">Any supported file up to 10 MB</p><input ref={fileInputRef} type="file" hidden onChange={onFileSelect}/><button type="button" className="btn-outline" disabled={busy} onClick={()=>fileInputRef.current?.click()}>{file?'Change file':'Browse files'}</button>
          </div>
          {file&&<><div className="value-block"><DocumentIcon className="w-8 h-8 text-sky-300"/><div className="min-w-0 flex-1"><p className="font-semibold break-words">{file.name}</p><p className="hint">{formatBytes(file.size)}</p></div><Status tone="success">Selected</Status></div>{previewUrl&&file.type.startsWith('image/')&&<img src={previewUrl} alt="Selected file preview" className="max-h-60 w-full object-contain rounded-lg bg-[#0b121c]"/>}<button className="btn-primary w-full" onClick={generateHash} disabled={busy}>{busy?'Generating fingerprint…':'Generate fingerprint'}</button></>}
        </div>}
        {step==='hash'&&<div className="space-y-4"><div className="notice notice-success flex gap-3"><CheckCircleIcon className="w-6 h-6"/><div><h3 className="font-semibold">SHA-256 fingerprint generated</h3><p className="text-sm mt-1">Review the selected file and fingerprint before signing.</p></div></div><Value label="SHA-256 fingerprint" value={hash}/><p className="hint">A zero-ALGO TestNet transaction records the proof. The network fee still applies.</p><div className="flex flex-wrap gap-3"><button disabled={busy} onClick={reset} className="btn-outline">Start over</button><button disabled={busy||!isReady||!activeAddress} onClick={handleNext} className="btn-primary flex-1">{busy?'Approve in wallet…':'Sign registration proof'}</button></div></div>}
        {step==='payment'&&<div className="space-y-4"><div className="notice notice-warning"><p className="font-semibold">Proof signed</p><p className="text-sm mt-1">Save the record using the same signed proof. If submission or confirmation is temporarily unavailable, retry this step without signing another transaction.</p></div><Value label="Transaction ID" value={txnId}/><button className="btn-primary w-full" disabled={busy||!activeAddress} onClick={handleNext}>{busy?'Saving evidence…':'Save evidence record'}</button></div>}
        {step==='success'&&<div className="space-y-5" role="status"><div className="notice notice-success flex gap-3"><CheckCircleIcon className="w-8 h-8"/><div><h3 className="font-semibold text-lg">Evidence registered</h3><p className="text-sm mt-1">Keep the original file and evidence ID for future verification.</p></div></div><Value label="Evidence ID" value={evidenceId}/><Value label="Registration transaction" value={txnId}/><div className="flex flex-wrap gap-3"><button className="btn-outline" onClick={reset}>Register another</button>{evidenceId&&<Link className="btn-primary" to={'/detail/'+encodeURIComponent(evidenceId)}>Open evidence record</Link>}</div></div>}
        {step==='error'&&<button className="btn-outline" onClick={reset}>Choose a different file</button>}
      </Panel>
      <div className="space-y-4">
        <Panel title="Registration summary"><dl className="space-y-4"><div><dt className="hint">Network</dt><dd className="font-semibold mt-1">Algorand TestNet</dd></div><div><dt className="hint">Wallet</dt><dd className="text-xs font-mono break-all mt-1">{activeAddress||'Not connected'}</dd></div><div><dt className="hint">Selected file</dt><dd className="font-medium break-words mt-1">{file?.name||'No file selected'}</dd></div><div><dt className="hint">File size</dt><dd className="font-medium mt-1">{file?formatBytes(file.size):'—'}</dd></div></dl></Panel>
        <div className="notice"><p className="font-semibold mb-1">Before registering</p><p className="hint">Use synthetic, non-sensitive evidence. Keep a local original; ChainProof stores proof details, not the original file on-chain.</p></div>
      </div>
    </div>
  </section>;
}
