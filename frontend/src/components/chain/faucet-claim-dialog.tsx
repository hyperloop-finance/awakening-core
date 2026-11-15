"use client";

import type {Hex} from 'viem';
import {WalletModal} from '@/components/shell/wallet-modal';
import {ACTIVE_CHAIN_LABEL, EXPLORER_URL} from '@/lib/networks';
import type {TransactionStage} from '@/lib/contracts/transactions';

export function FaucetClaimDialog({symbol,stage,hash,success,error,switching,onClose,onRetry}:{
  symbol:string;stage?:TransactionStage;hash?:Hex;success:boolean;error?:string;
  switching:boolean;onClose:()=>void;onRetry?:()=>void;
}) {
  const uncertain=Boolean(error&&hash);
  const pending=!success&&!error;
  const title=success?'Tokens received':uncertain?'Check transaction status':error?'Claim not completed':switching?'Switch network':stage==='submitted'?'Transaction submitted':stage==='awaiting-signature'?'Confirm in your wallet':'Preparing your claim';
  const technical=Boolean(error&&/maxFeePerGas|base fee|RPC|execution reverted/i.test(error));
  const description=success?`1,000 ${symbol} received successfully.`:error?(technical?'The transaction could not be completed. Check your wallet and network before trying again.':error):switching?'Confirm the network switch in your wallet, then select Claim tokens again.':stage==='submitted'?'Waiting for confirmation on the network.':stage==='awaiting-signature'?'Review and confirm the request in your wallet.':'Checking your wallet and preparing the transaction.';
  return <WalletModal title={title} onClose={onClose}>
    <div className="faucet-claim-dialog">
      <div className={`faucet-result-icon${pending?' is-pending':''}${error?' is-error':''}`} aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          {success?<path d="m5 12 4 4L19 6"/>:error?<><circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 4h.01"/></>:<path d="M21 12a9 9 0 1 1-9-9"/>}
        </svg>
      </div>
      <p className="faucet-result-context">1,000 {symbol} <span>· {ACTIVE_CHAIN_LABEL}</span></p>
      <p className="faucet-result-description" role={error?'alert':'status'}>{description}</p>
      {technical&&<details className="faucet-result-details"><summary tabIndex={0}>Technical details</summary><p>{error}</p></details>}
      {uncertain&&<p className="faucet-result-note">A submitted transaction may still confirm. Check its status before making another claim.</p>}
      {pending&&<p className="faucet-result-note">You can close this window. Closing does not cancel a wallet request or submitted transaction.</p>}
      <div className="faucet-result-actions">
        {hash&&<a className="secondary-button" href={`${EXPLORER_URL}/tx/${hash}`} target="_blank" rel="noreferrer">View transaction</a>}
        {error&&!hash&&onRetry?<button className="primary-button" onClick={onRetry}>Try again</button>:<button className={success?'primary-button':'secondary-button'} onClick={onClose}>{success?'Done':'Dismiss'}</button>}
      </div>
    </div>
  </WalletModal>;
}
