"use client";
import {useEffect,useState} from 'react';
import {formatUnits,type Address} from 'viem';
import type {ChainMarketRow} from '@/lib/api/chain';
import {deployment} from '@/lib/contracts/selected-deployment';
import {trustedMarket} from '@/lib/contracts/live-model';
import {readBorrowReference} from '@/lib/contracts/borrow-preview';
import {quoteBorrowOrder} from '@/lib/contracts/borrow-order-quote';
import type {OrderDraft} from '@/lib/contracts/order-draft';

const amount=(value:bigint)=>Number(formatUnits(value,6)).toLocaleString('en-US',{maximumFractionDigits:2});
export function BorrowOrderTicket({markets,disabled,busy,onLend,onPlace}:{markets:ChainMarketRow[];disabled:boolean;busy:boolean;onLend:()=>void;onPlace:(draft:OrderDraft)=>void}) {
  const [collateral,setCollateral]=useState('1'),[ltv,setLtv]=useState('50'),[apr,setApr]=useState('5.5');
  const [selected,setSelected]=useState(''),[validity,setValidity]=useState('60');
  const [now,setNow]=useState(()=>BigInt(Math.floor(Date.now()/1000)));
  const [reference,setReference]=useState<{oracle:Address;value:bigint;at:number}>();
  const [priceError,setPriceError]=useState(''),[refresh,setRefresh]=useState(0);
  const active=markets.filter(row=>{
    if(BigInt(row.market.maturity)<=now+120n)return false;
    const m=trustedMarket(row.id);
    return m.loanToken.toLowerCase()===deployment.contracts.TestUSDC.toLowerCase()
      &&m.collateralParams[0].token.toLowerCase()===deployment.contracts.TestBTC.toLowerCase();
  });
  const row=active.find(m=>m.id===selected)??active[0];
  const market=row?trustedMarket(row.id):undefined,oracle=market?.collateralParams[0].oracle;
  useEffect(()=>{const timer=setInterval(()=>setNow(BigInt(Math.floor(Date.now()/1000))),1000);return()=>clearInterval(timer);},[]);
  useEffect(()=>{
    if(!oracle)return;
    let alive=true;
    const load=()=>readBorrowReference(oracle).then(value=>{if(alive){setReference({oracle,value,at:Date.now()});setPriceError('');}})
      .catch(()=>{if(alive){setReference(undefined);setPriceError('Price unavailable. Please retry.');}});
    void load();const timer=setInterval(()=>void load(),45000);
    return()=>{alive=false;clearInterval(timer);};
  },[oracle,refresh]);
  const price=reference&&reference.oracle===oracle&&Number(now)*1000-reference.at<60000?reference.value:undefined;
  let quote:ReturnType<typeof quoteBorrowOrder>|undefined,validation='';
  if(price&&market&&row)try{quote=quoteBorrowOrder({collateral,ltv,apr,oraclePrice:price,maturity:market.maturity,now,validityMinutes:validity,spacing:BigInt(row.tickSpacing),maxStrike:market.maxStrike});}
    catch(reason){validation=(reason as Error).message;}
  const date=(maturity:string)=>new Date(Number(maturity)*1000).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
  return <div className="aw-order-editor"><form className="aw-ticket borrow-ticket" onSubmit={e=>{
    e.preventDefault();if(!quote||!row||disabled||busy)return;
    onPlace({marketId:row.id,side:'BORROW',collateral,ltv,apr,validityMinutes:validity,units:'',tick:''});
  }}>
    <h2>Place an order</h2>
    <div className="aw-tabs"><button type="button" aria-pressed="true">Borrow</button><button type="button" aria-pressed="false" disabled={busy} onClick={onLend}>Lend</button></div>
    <label htmlFor="borrow-market">Market</label>
    <select id="borrow-market" disabled={busy||!row} value={row?'btc-usdc':''} onChange={()=>setSelected('')}>
      {row?<option value="btc-usdc">BTC / USDC</option>:<option value="">No available markets</option>}
    </select>
    <div className="borrow-field-row">
      <label>BTC collateral<span className="aw-input"><input inputMode="decimal" required disabled={busy} value={collateral} onChange={e=>setCollateral(e.target.value)}/><span>BTC</span></span></label>
      <label>Loan-to-value<span className="aw-input"><input inputMode="decimal" required disabled={busy} value={ltv} onChange={e=>setLtv(e.target.value)}/><span>%</span></span></label>
    </div>
    <div className="borrow-result" aria-live="polite"><span>You borrow</span><strong>{quote?amount(quote.proceeds):'—'} <small>USDC</small></strong></div>
    <div className="borrow-reference"><span>{price?`1 BTC ≈ ${amount(price/10n**28n)} USDC`:'Loading reference price…'}</span><button type="button" disabled={busy||!oracle} onClick={()=>{setReference(undefined);setPriceError('');setRefresh(n=>n+1);}}>Refresh</button></div>
    <label>Maximum annual rate<span className="aw-input"><input inputMode="decimal" required disabled={busy} value={apr} onChange={e=>setApr(e.target.value)}/><span>% APR</span></span></label>
    <label>Loan term<select disabled={busy||!row} value={row?.id??''} onChange={e=>setSelected(e.target.value)}>
      {active.map(m=><option key={m.id} value={m.id}>{Math.max(0,Math.ceil((Number(m.market.maturity)-Number(now))/86400))} days · {date(m.market.maturity)}</option>)}
    </select></label>
    <dl className="borrow-summary">
      <div><dt>Interest, before fees</dt><dd>{quote?amount(quote.interest):'—'} USDC</dd></div>
      <div><dt>Repay at maturity</dt><dd>{quote?amount(quote.units):'—'} USDC</dd></div>
    </dl>
    <details className="aw-order-details borrow-options"><summary>Order options & details</summary>
      <label>Order validity<select value={validity} disabled={busy} onChange={e=>setValidity(e.target.value)}><option value="60">1 hour</option><option value="1440">24 hours</option><option value="10080">7 days</option></select></label>
      <p>Partial fills lock BTC in proportion to your signed order. The loan ends on the selected date (UTC); order validity is capped before that date.</p>
      <p>LTV uses the testnet oracle reference at quote time, not a live BTC/USD feed. Final amounts are refreshed before signing.</p>
      {quote&&<p>Price: {formatUnits(quote.price,18)} · Tick: {quote.tick.toString()}. Price rounding favours the borrower. APR excludes fees and protection premium.</p>}
    </details>
    {(priceError||validation)&&<p role="alert" className="chain-message">{priceError||validation}</p>}
    <button className="primary-button" disabled={disabled||!quote||busy}>{busy?'Preparing order…':'Review order'}</button>
    <p className="borrow-note">Before fees and protection premium. Net proceeds are confirmed when protection is arranged.</p>
  </form></div>;
}
