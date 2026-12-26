// Actual custody history comes from evidenceAPI.history; never infer it from unrelated payments.
export interface ChainEvent {
  id: string
  from: string
  to: string
  timestamp: string
  note: string
  transactionId?: string
  block?: number
}
