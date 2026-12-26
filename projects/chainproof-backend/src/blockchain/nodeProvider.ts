import { HttpError } from '../utils/errors';

export const TESTNET_ID = 'testnet-v1.0';
export const TESTNET_HASH = 'SGO1GKSzyE7IEPItTxCByw9x8FmnrCDexi9/cOUJOiI=';
const TATUM_ALGOD = 'https://algorand-testnet-algod.gateway.tatum.io';
const TATUM_INDEXER = 'https://algorand-testnet-indexer.gateway.tatum.io';
type Service = 'algod' | 'indexer';
type Provider = 'tatum' | 'algonode';

export function providerName(): Provider {
  const configured = (process.env.BLOCKCHAIN_PROVIDER || (process.env.TATUM_API_KEY ? 'tatum' : 'algonode')).trim().toLowerCase();
  if(configured !== 'tatum' && configured !== 'algonode') throw new HttpError(503,'Invalid BLOCKCHAIN_PROVIDER: choose tatum or algonode');
  return configured;
}
function connection(service: Service): {provider:Provider;base:string;headers:Record<string,string>} {
  const provider = providerName();
  if(provider === 'tatum') {
    const key = process.env.TATUM_API_KEY?.trim();
    if(!key) throw new HttpError(503,'Tatum is configured but TATUM_API_KEY is missing in the server environment');
    // Fixed TestNet hosts prevent accidentally forwarding a Tatum key to another provider.
    return {provider, base:service === 'algod' ? TATUM_ALGOD : TATUM_INDEXER, headers:{'x-api-key':key}};
  }
  const raw = service === 'algod' ? process.env.ALGOD_SERVER || 'https://testnet-api.4160.nodely.dev' : process.env.INDEXER_SERVER || 'https://testnet-idx.4160.nodely.dev';
  const token = service === 'algod' ? process.env.ALGOD_TOKEN : process.env.INDEXER_TOKEN;
  let parsed: URL;
  try{parsed = new URL(raw)}catch{throw new HttpError(503,'Invalid blockchain service URL in server environment')}
  if(!['https:','http:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash) throw new HttpError(503,'Invalid blockchain service URL in server environment');
  const header = service === 'algod' ? 'X-Algo-API-Token' : 'X-Indexer-API-Token';
  return {provider,base:parsed.toString().replace(/\/+$/,'').replace(/\/v2$/,''),headers:token ? {[header]:token} : {}};
}
export async function nodeRequest(service: Service, path: string, operation: string, body?: Uint8Array): Promise<Response> {
  const config=connection(service);
  if(!path.startsWith('/v2/'))throw new HttpError(500,'Invalid blockchain request');
  try{
    const response=await fetch(config.base+path,{
      method:body?'POST':'GET',redirect:'error',
      headers:{Accept:'application/json',...config.headers,...(body?{'Content-Type':'application/x-binary'}:{})},
      ...(body?{body:Buffer.from(body)}:{}),signal:AbortSignal.timeout(10000)
    });
    if(!response.ok && response.status!==404) console.warn('[blockchain]',config.provider,operation,'HTTP',response.status);
    return response;
  }catch{
    console.warn('[blockchain]',config.provider,operation,'network error or timeout');
    throw new HttpError(503,config.provider==='tatum'?'Tatum TestNet request timed out or could not connect; try again':'Algorand TestNet request timed out or could not connect; try again');
  }
}
export function upstreamError(status:number,operation:string): HttpError {
  const name=providerName()==='tatum'?'Tatum':'Algorand node';
  if(status===401||status===403) return new HttpError(503,name+' rejected the server request (HTTP '+status+'). Check the RPC API key, permissions and quota in the server environment.');
  if(status===429) return new HttpError(429,name+' rate limit reached (HTTP 429). Wait and retry.');
  if(status===404) return new HttpError(503,name+' did not return the required '+operation+' (HTTP 404). Check TestNet gateway configuration.');
  return new HttpError(503,name+' '+operation+' unavailable (HTTP '+status+'). Please retry.');
}
export async function jsonObject(response:Response,operation:string):Promise<Record<string,unknown>>{
  if(!response.ok)throw upstreamError(response.status,operation);
  try{
    const data=await response.json();
    if(!data||typeof data!=='object'||Array.isArray(data))throw new Error('Invalid response');
    return data as Record<string,unknown>;
  }catch{throw new HttpError(503,'Invalid blockchain '+operation+' response; try again');}
}
export type TestnetParams={fee:number;minFee:number;lastRound:number;genesisID:string;genesisHash:string};
export async function getTestnetParams():Promise<TestnetParams>{
  const response=await nodeRequest('algod','/v2/transactions/params','transaction params');
  const data=await jsonObject(response,'transaction parameters');
  if(data['genesis-id']!==TESTNET_ID||data['genesis-hash']!==TESTNET_HASH||
     !Number.isSafeInteger(data['last-round'])||Number(data['last-round'])<=0||
     !Number.isSafeInteger(data.fee)||Number(data.fee)<0||
     !Number.isSafeInteger(data['min-fee'])||Number(data['min-fee'])<=0)
    throw new HttpError(503,'Unexpected Algorand TestNet transaction parameters');
  return {fee:Number(data.fee),minFee:Number(data['min-fee']),lastRound:Number(data['last-round']),genesisID:TESTNET_ID,genesisHash:TESTNET_HASH};
}
