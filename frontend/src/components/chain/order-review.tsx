import {ACTIVE_CHAIN_LABEL} from '@/lib/networks';
import {formatUnits} from 'viem';
import {type ChainOffer,hashOffer,tickToPrice} from '@/lib/contracts/offer-tree';
import {WalletModal} from '@/components/shell/wallet-modal';

export function OrderReview({offer,reference,busy,error,onConfirm,onClose}:{offer:ChainOffer;reference?:{oraclePrice:bigint;block:bigint};busy:boolean;error?:string;onConfirm:()=>void;onClose:()=>void}){
  const time=(value:bigint)=>new Date(Number(value)*1000).toISOString().replace('T',' ').replace('.000Z',' UTC');
  const price=tickToPrice(offer.tick),proceeds=(offer.maxUnits*price+10n**18n-1n)/10n**18n;
  const interest=offer.maxUnits-proceeds;
  const apr=proceeds>0n?interest*10000n*365n*86400n/(proceeds*(offer.market.maturity-offer.expiry)):0n;
  return <WalletModal title="Review order" onClose={()=>{if(!busy)onClose();}}>
    <p className="wallet-help">{offer.buy?'Lend':'Borrow'} · BTC / USDC · {ACTIVE_CHAIN_LABEL}</p>
    <dl className="aw-order-review">
      <div><dt>{offer.buy?'Maximum credit':'Repay at maturity'}</dt><dd>{formatUnits(offer.maxUnits,6)} USDC</dd></div>
      {!offer.buy&&<>
        <div><dt>You borrow · before fees</dt><dd>{formatUnits(proceeds,6)} USDC</dd></div>
        <div><dt>Fixed interest</dt><dd>{formatUnits(interest,6)} USDC</dd></div>
        <div><dt>Maximum annual rate · before fees</dt><dd>{formatUnits(apr,2)}%</dd></div>
        <div><dt>BTC collateral limit</dt><dd>{formatUnits(offer.maxCollateral,8)} BTC</dd></div>
      </>}
      <div><dt>Repayment date</dt><dd>{time(offer.market.maturity)}</dd></div>
      <div><dt>Order valid until</dt><dd>{time(offer.expiry)}</dd></div>
    </dl>
    <p className="wallet-help">{offer.buy?'Wallet approval may be required before signing.':'You authorize only the BTC collateral limit above. Partial fills use a proportional share. LTV may change with the BTC price.'} Fees and protection premium are quoted at execution and reduce net proceeds.</p>
    <details className="aw-order-details"><summary>Technical details & signed data</summary>
      <dl className="aw-order-review">
        {reference&&<div><dt>Oracle reference · block {reference.block.toString()}</dt><dd>{formatUnits(reference.oraclePrice,34)} USDC / BTC</dd></div>}
        <div><dt>Price tick</dt><dd>{offer.tick.toString()}</dd></div>
        <div><dt>Contract unit price</dt><dd>{formatUnits(price,18)} USDC</dd></div>
        <div><dt>Starts</dt><dd>{time(offer.start)}</dd></div>
        <div><dt>Maximum strike</dt><dd>{formatUnits(offer.market.maxStrike*10n**8n,42)} USDC / BTC</dd></div>
      </dl>
      <p className="aw-fine">Offer hash: {hashOffer(offer)}</p><pre>{JSON.stringify(offer,(_,value)=>typeof value==='bigint'?value.toString():value,2)}</pre>
    </details>
    {error&&<p className="wallet-error" role="alert">{error}</p>}
    <button className="primary-button aw-order-confirm" disabled={busy} onClick={onConfirm}>{busy?'Check your wallet…':'Confirm & sign order'}</button>
  </WalletModal>;
}
