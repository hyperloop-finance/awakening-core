import {createPublicClient,http,parseUnits,type Address} from 'viem';
import {ACTIVE_CHAIN,ACTIVE_CHAIN_ID,ACTIVE_PROFILE} from '../networks';

export async function readBorrowReference(oracle:Address):Promise<bigint> {
  const url=ACTIVE_PROFILE==='arbitrum-sepolia'
    ? process.env.NEXT_PUBLIC_ARBITRUM_RPC_URL??'https://sepolia-rollup.arbitrum.io/rpc'
    : process.env.NEXT_PUBLIC_ROBINHOOD_RPC_URL??'https://rpc.testnet.chain.robinhood.com';
  const client=createPublicClient({chain:ACTIVE_CHAIN,transport:http(url,{timeout:10000,retryCount:1})});
  if(await client.getChainId()!==ACTIVE_CHAIN_ID)throw Error('Unexpected reference network');
  const price=await client.readContract({address:oracle,abi:[{type:'function',name:'price',stateMutability:'view',inputs:[],outputs:[{type:'uint256'}]}],functionName:'price'});
  if(price<=0n)throw Error('Reference price unavailable');
  return price;
}

function decimal(value:string,decimals:number):bigint {
  if(!new RegExp(`^(?:0|[1-9]\\d*)(?:\\.\\d{1,${decimals}})?$`).test(value))throw Error('Enter a valid positive amount.');
  return parseUnits(value,decimals);
}

/** BTC (8 decimals), USDC (6 decimals), oracle uses the contract's 1e36 scale. */
export function borrowPreview(collateral:string,ltv:string,apr:string,price:bigint,maturity:bigint,now:bigint) {
  const btc=decimal(collateral,8),ratio=decimal(ltv,2),rate=decimal(apr,2);
  if(btc<=0n||ratio<=0n||ratio>=10000n)throw Error('Enter collateral and an LTV greater than 0% and below 100%.');
  if(rate>10000n)throw Error('Enter an annual rate between 0% and 100%.');
  if(price<=0n)throw Error('Reference price unavailable.');
  if(maturity<=now+120n)throw Error('Select an available loan maturity.');
  const principal=btc*price*ratio/(10n**36n*10000n);
  if(principal===0n)throw Error('Borrow amount is below 0.000001 USDC.');
  const divisor=10000n*365n*86400n;
  const interest=(principal*rate*(maturity-now)+divisor-1n)/divisor;
  return {principal,interest,debt:principal+interest,collateral:btc};
}
