import algosdk from 'algosdk';
import { nodeRequest, jsonObject } from './nodeProvider';

export const validAddress = (value: unknown): value is string => typeof value === 'string' && algosdk.isValidAddress(value);
export const validTxnId = (value: unknown): value is string => typeof value === 'string' && /^[A-Z2-7]{52}$/.test(value);
export const registrationNote = (hash: string, metadataHash: string) => `chainproof:v2:register:${hash}:${metadataHash}`;
export const transferNote = (hash: string, previousTxn: string) => `chainproof:v2:transfer:${hash}:${previousTxn}`;

export interface PaymentProof {
  id: string;
  sender: string;
  'confirmed-round': number;
  'intra-round-offset': number;
  'round-time': number;
  'tx-type': string;
  'payment-transaction'?: { amount: number; receiver: string; 'close-remainder-to'?: string };
  'rekey-to'?: string;
  note?: string;
}

export const matchesProof = (txn: PaymentProof | undefined, id: string, from: string, to: string, note: string): txn is PaymentProof =>
  !!txn && txn.id === id && txn['confirmed-round'] > 0 && txn['tx-type'] === 'pay' &&
  txn.sender === from && txn['payment-transaction']?.receiver === to &&
  txn['payment-transaction'].amount === 0 && !txn['payment-transaction']['close-remainder-to'] &&
  !txn['rekey-to'] && typeof txn.note === 'string' && Buffer.from(txn.note, 'base64').toString('utf8') === note;

export class BlockchainService {
  static async lookup(id: string): Promise<PaymentProof | undefined> {
    if (!validTxnId(id)) return undefined;
    const result=await nodeRequest('indexer','/v2/transactions/'+id,'transaction proof lookup');
    if (result.status===404)return undefined;
    const data=await jsonObject(result,'transaction proof');
    return data.transaction as PaymentProof | undefined;
  }

  static async prove(id: string, from: string, to: string, note: string) {
    const txn = await this.lookup(id);
    return matchesProof(txn, id, from, to, note) ? txn : undefined;
  }
}

export function follows(previous: PaymentProof, next: PaymentProof) {
  return next['confirmed-round'] > previous['confirmed-round'] ||
    (next['confirmed-round'] === previous['confirmed-round'] && next['intra-round-offset'] > previous['intra-round-offset']);
}
