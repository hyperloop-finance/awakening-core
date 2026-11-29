import {ACTIVE_CHAIN_ID,ACTIVE_PROFILE} from '@/lib/networks';
import {it,expect} from 'vitest';
import {deployment} from './selected-deployment';
import {trustedMarket,assertTrustedRuntime,decodeSignedOrder} from './live-model';
import {hashOffer,type ChainOffer} from './offer-tree';
import {zeroAddress} from 'viem';
it('only admits the configured deployment and market tuples',()=>{
  expect(trustedMarket(deployment.markets[0].id).maturity).toBe(BigInt(deployment.markets[0].market.maturity));
  expect(()=>trustedMarket('0x123')).toThrow();
  expect(()=>assertTrustedRuntime({profile:ACTIVE_PROFILE,chainId:56,contractsReady:true})).toThrow();
});
it('rejects the other supported chain even when its contract addresses are identical',()=>{
  const ready={profile:ACTIVE_PROFILE,chainId:ACTIVE_CHAIN_ID,contractsReady:true,verificationStatus:'VERIFIED' as const,
    awakeningAddress:deployment.contracts.Awakening,settlementAddress:deployment.contracts.AwakeningSettlement,
    patAddress:deployment.contracts.AttestedPAT,optionVaultAddress:deployment.contracts.OptionVault,ratifierAddress:deployment.contracts.EcrecoverRatifier};
  expect(()=>assertTrustedRuntime(ready)).not.toThrow();
  expect(()=>assertTrustedRuntime({...ready,chainId:ACTIVE_CHAIN_ID===421614?46630:421614})).toThrow();
  expect(()=>assertTrustedRuntime({...ready,profile:ACTIVE_PROFILE==='arbitrum-sepolia'?'robinhood-testnet':'arbitrum-sepolia'})).toThrow();
});
it('rejects a relay order with altered collateral terms even if its root is recomputed',()=>{
  const offer:ChainOffer={market:trustedMarket(deployment.markets[0].id),buy:true,maker:deployment.deployer,start:1n,expiry:2n,tick:4000n,group:`0x${'1'.repeat(64)}`,callback:zeroAddress,callbackData:'0x',receiverIfMakerIsSeller:deployment.deployer,ratifier:deployment.contracts.EcrecoverRatifier,reduceOnly:false,maxUnits:100n,maxAssets:0n,maxCollateral:0n};
  const wire=JSON.parse(JSON.stringify(offer,(_,v)=>typeof v==='bigint'?v.toString():v));
  const signed={marketId:deployment.markets[0].id,root:hashOffer(offer),offer:wire,signature:`0x${'1'.repeat(130)}`};
  expect(decodeSignedOrder(signed).market.maxStrike).toBe(400n*10n**36n);
  wire.market.maxStrike='1'; signed.root=hashOffer({...offer,market:{...offer.market,maxStrike:1n}});
  expect(()=>decodeSignedOrder(signed)).toThrow('market');
});

it('rejects signed collateral caps with unsupported direction or strike',()=>{
  const base:ChainOffer={market:trustedMarket(deployment.markets[0].id),buy:true,maker:deployment.deployer,start:1n,expiry:2n,tick:4000n,group:`0x${'1'.repeat(64)}`,callback:zeroAddress,callbackData:'0x',receiverIfMakerIsSeller:deployment.deployer,ratifier:deployment.contracts.EcrecoverRatifier,reduceOnly:false,maxUnits:1000n,maxAssets:0n,maxCollateral:0n};
  for(const change of [{maxCollateral:1n},{buy:false},{buy:false,maxCollateral:1n}]) {
    const offer={...base,...change};
    const wire=JSON.parse(JSON.stringify(offer,(_,v)=>typeof v==='bigint'?v.toString():v));
    expect(()=>decodeSignedOrder({marketId:deployment.markets[0].id,root:hashOffer(offer),offer:wire,signature:`0x${'1'.repeat(130)}`})).toThrow(/collateral/);
  }
});
