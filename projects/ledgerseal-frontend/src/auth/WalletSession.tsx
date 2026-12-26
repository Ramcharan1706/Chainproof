import { createContext, useContext, useEffect, useRef, useState, ReactNode } from 'react'
import { useWallet } from '@txnlab/use-wallet-react'
import { useQueryClient } from '@tanstack/react-query'
import algosdk from 'algosdk'

export interface WalletIdentity {address:string;role:'admin'|'investigator'|'verifier';expiresAt:number}
interface SessionContext {identity:WalletIdentity|null;loading:boolean;busy:boolean;error:string;signIn:()=>Promise<void>;signOut:()=>Promise<void>}
const Context=createContext<SessionContext|null>(null);
async function request(path:string,body?:unknown) {
  const controller=new AbortController();
  const timeout=window.setTimeout(()=>controller.abort(),20000);
  try {
    const response=await fetch('/api/auth/'+path,{signal:controller.signal,method:body===undefined?'GET':'POST',credentials:'same-origin',
      headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
    const data=await response.json().catch(()=>{throw new Error('Authentication service unavailable. Please retry.');});
    if(!response.ok)throw new Error(data?.error||'Wallet authentication failed');
    if(data===null&&path!=='session')throw new Error('Authentication service returned an invalid response.');
    return data;
  } finally {window.clearTimeout(timeout);}
}
export function WalletSessionProvider({children}:{children:ReactNode}) {
  const {activeAddress,signTransactions,isReady}=useWallet();
  const queryClient=useQueryClient();
  const [stored,setStored]=useState<WalletIdentity|null>(null);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const previousAddress=useRef(activeAddress);
  const currentAddress=useRef(activeAddress);
  currentAddress.current=activeAddress;
  const identity=stored && stored.address===activeAddress && stored.expiresAt>Date.now()/1000 ? stored : null;

  useEffect(()=>{
    if(!isReady) return;
    if(previousAddress.current!==activeAddress){
      previousAddress.current=activeAddress;queryClient.clear();setStored(null);setError('');
    }
    let alive=true;
    setLoading(true);
    request('session').then(async (data:WalletIdentity|null)=>{
      if (!alive) return;
      if(data && data.address!==currentAddress.current) {
        await request('logout',{});
        if(alive)setStored(null);
      } else if(alive)setStored(data);
    }).catch(e=>{if(alive){setStored(null);setError(e.message)}}).finally(()=>{if(alive)setLoading(false)});
    return()=>{alive=false};
  },[isReady,activeAddress,queryClient]);
  useEffect(()=>{
    const expired=()=>{setStored(null);queryClient.clear();setError('Your session expired. Sign in again.')};
    window.addEventListener('chainproof:session-expired',expired);
    return()=>window.removeEventListener('chainproof:session-expired',expired);
  },[queryClient]);
  useEffect(()=>{
    if(!stored)return;
    const timeout=setTimeout(()=>{setStored(null);queryClient.clear();setError('Your session expired. Sign in again.')}, Math.max(0,stored.expiresAt*1000-Date.now()));
    return()=>clearTimeout(timeout);
  },[stored,queryClient]);
  async function signIn(){
    const address=activeAddress;
    if(!address || busy || loading)return;
    setBusy(true);setError('');
    try {
      const {nonce,transaction,expiresAt}=await request('challenge',{address});
      const bytes=Uint8Array.from(atob(transaction),x=>x.charCodeAt(0));
      // Check the challenge is an off-chain zero-fee self-payment before
      // passing it to the wallet. Never send it to algod.
      const txn=algosdk.decodeUnsignedTransaction(bytes);
      if(txn.sender.toString()!==address || txn.payment?.receiver.toString()!==address ||
        txn.payment.amount!==0n || txn.fee!==0n || txn.group || txn.rekeyTo || txn.payment.closeRemainderTo ||
        new TextDecoder().decode(txn.note)!==`ChainProof sign-in only; no funds or broadcast. Origin: ${window.location.origin}; challenge: ${nonce}; expires: ${expiresAt}`) throw new Error('Unsafe sign-in challenge rejected');
      const signed=await signTransactions([bytes]);
      if(!signed[0])throw new Error('Signature was declined');
      if(currentAddress.current!==address) throw new Error('Wallet changed; please sign in again');
      const encoded=btoa(String.fromCharCode(...signed[0]));
      const data:WalletIdentity=await request('login',{nonce,signed:encoded});
      if(currentAddress.current!==address){await request('logout',{});throw new Error('Wallet changed; please sign in again')}
      queryClient.clear();
      setStored(data);
    } catch(e){setError((e as Error).message)}
    finally{setBusy(false)}
  }
  async function signOut(){
    setBusy(true);setError('');
    try{await request('logout',{});queryClient.clear();setStored(null)}
    catch(e){setError((e as Error).message)}
    finally{setBusy(false)}
  }
  return <Context.Provider value={{identity,loading,busy,error,signIn,signOut}}>{children}</Context.Provider>
}
export function useWalletSession(){
  const state=useContext(Context);
  if(!state)throw new Error('Wallet session provider required');
  return state;
}
