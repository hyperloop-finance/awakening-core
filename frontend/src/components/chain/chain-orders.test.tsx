import {ACTIVE_CHAIN_ID,ACTIVE_PROFILE} from '@/lib/networks';
import {render,screen,fireEvent,waitFor,within} from '@testing-library/react';
import {afterEach,beforeEach,it,expect,vi} from 'vitest';
import {ChainWorkspace} from './chain-workspace';
import {deployment} from '@/lib/contracts/selected-deployment';
import {zeroAddress} from 'viem';
import {readBorrowReference} from '@/lib/contracts/borrow-preview';
import {trustedMarket} from '@/lib/contracts/live-model';
import {hashOffer,type ChainOffer} from '@/lib/contracts/offer-tree';
import type {RuntimeConfig} from '@/lib/api/types';
const mocks=vi.hoisted(()=>({markets:vi.fn(),orders:vi.fn(),quote:vi.fn(),create:vi.fn(),approve:vi.fn(),sign:vi.fn(),tx:vi.fn(),getBlock:vi.fn(),readContract:vi.fn(),check:vi.fn(),clearStatus:vi.fn()}));
vi.mock('@/lib/contracts/borrow-preview',async importOriginal=>({...await importOriginal<object>(),readBorrowReference:vi.fn().mockResolvedValue(600n*10n**36n)}));
vi.mock('@/lib/api/chain',()=>({chainApi:mocks}));
vi.mock('@/components/shell/wallet',()=>({useWalletIdentity:()=>({wallet:deployment.deployer,chainId:ACTIVE_CHAIN_ID,openWallet:vi.fn()})}));
vi.mock('./use-chain-wallet',()=>({useChainWallet:()=>({status:{stage:'awaiting-signature'},clearStatus:mocks.clearStatus,session:()=>({account:deployment.deployer,approve:mocks.approve,sign:mocks.sign,tx:mocks.tx,check:mocks.check,publicClient:{getBlock:mocks.getBlock,readContract:mocks.readContract}})})}));
const config:RuntimeConfig={profile:ACTIVE_PROFILE,chainId:ACTIVE_CHAIN_ID,rpcUrlConfigured:true,contractsReady:true,verificationStatus:'VERIFIED',transactionsEnabled:true,awakeningAddress:deployment.contracts.Awakening,settlementAddress:deployment.contracts.AwakeningSettlement,patAddress:deployment.contracts.AttestedPAT,optionVaultAddress:deployment.contracts.OptionVault,ratifierAddress:deployment.contracts.EcrecoverRatifier};
beforeEach(()=>{
  vi.clearAllMocks();vi.mocked(readBorrowReference).mockResolvedValue(600n*10n**36n);
  vi.spyOn(Date,'now').mockReturnValue(Date.parse('2026-11-15T12:00:00Z'));
  mocks.markets.mockResolvedValue({chainId:ACTIVE_CHAIN_ID,observedBlock:123,markets:[{...deployment.markets[0],totalUnits:'0',withdrawable:'0',tickSpacing:'4'}]});
  mocks.orders.mockResolvedValue({chainId:ACTIVE_CHAIN_ID,orders:[]});mocks.create.mockResolvedValue({});
  mocks.getBlock.mockResolvedValue({number:123n,timestamp:BigInt(Math.floor(Date.now()/1000))});
  mocks.readContract.mockImplementation(async({functionName}:{functionName:string})=>functionName==='BORROW_TERMS_VERSION'?1n:functionName==='price'?600n*10n**36n:true);mocks.approve.mockResolvedValue(undefined);
  mocks.sign.mockResolvedValue(`0x${'11'.repeat(65)}`);
});
afterEach(()=>{vi.restoreAllMocks();});
const mount=async()=>{render(<ChainWorkspace pathname="/orders" config={config}/>);await screen.findByRole('heading',{name:'Place an order'});fireEvent.click(screen.getByRole('button',{name:'Lend'}));};
it('reviews the exact Offer before any wallet approval and submits the same signed values',async()=>{
  await mount();
  expect(screen.queryByLabelText('Fixed APR')).not.toBeInTheDocument();
  fireEvent.change(screen.getByRole('textbox',{name:/Maximum credit at maturity/}),{target:{value:'123.456789'}});
  fireEvent.change(screen.getByRole('textbox',{name:/Price tick/}),{target:{value:'3996'}});
  fireEvent.change(screen.getByRole('textbox',{name:/Order validity/}),{target:{value:'15'}});
  fireEvent.click(screen.getByRole('button',{name:'Review order'}));
  const dialog=await screen.findByRole('dialog',{name:'Review order'});
  const offer=JSON.parse(dialog.querySelector('pre')!.textContent!);
  expect(offer).toMatchObject({tick:'3996',maxUnits:'123456789',maxAssets:'0',buy:true,maker:deployment.deployer});
  expect(BigInt(offer.expiry)-BigInt(offer.start)).toBe(900n);
  expect(mocks.approve).not.toHaveBeenCalled();expect(mocks.sign).not.toHaveBeenCalled();
  fireEvent.click(within(dialog).getByRole('button',{name:'Confirm & sign order'}));
  await waitFor(()=>expect(mocks.create).toHaveBeenCalledOnce());
  const signed=mocks.sign.mock.calls[0][0] as ChainOffer;
  expect(JSON.stringify(signed,(_,v)=>typeof v==='bigint'?v.toString():v)).toBe(JSON.stringify(offer));
  expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({marketId:deployment.markets[0].id,root:hashOffer(signed),offer:signed}));
  expect(mocks.approve).toHaveBeenCalledWith(deployment.markets[0].market.loanToken,123456789n);
  expect(screen.queryByText('awaiting signature')).not.toBeInTheDocument();
});
it('approves USDC for a lender and signs buy=true with the reviewed unit cap',async()=>{
  await mount();fireEvent.click(screen.getByRole('button',{name:'Lend'}));
  expect(screen.queryByRole('button',{name:'Approve BTC spending'})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Review order'}));
  const dialog=await screen.findByRole('dialog',{name:'Review order'});
  fireEvent.click(within(dialog).getByRole('button',{name:'Confirm & sign order'}));
  await waitFor(()=>expect(mocks.create).toHaveBeenCalledOnce());
  expect(mocks.approve).toHaveBeenCalledWith(deployment.markets[0].market.loanToken,500000000n);
  expect(mocks.sign.mock.calls[0][0]).toMatchObject({buy:true,maxUnits:500000000n});
});
it('does not expose a separate collateral approval form',async()=>{
  await mount();
  expect(screen.queryByRole('button',{name:'Approve BTC spending'})).not.toBeInTheDocument();
  expect(screen.queryByLabelText(/BTC allowance/)).not.toBeInTheDocument();
  expect(mocks.sign).not.toHaveBeenCalled();expect(mocks.create).not.toHaveBeenCalled();
});
it('rejects a tick outside market spacing without opening a signing preview',async()=>{
  await mount();fireEvent.change(screen.getByRole('textbox',{name:/Price tick/}),{target:{value:'4001'}});
  fireEvent.click(screen.getByRole('button',{name:'Review order'}));
  expect(screen.getByRole('alert')).toHaveTextContent('multiple of 4');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();expect(mocks.sign).not.toHaveBeenCalled();
});
it('rejects a preview that expires while awaiting confirmation',async()=>{
  await mount();fireEvent.click(screen.getByRole('button',{name:'Review order'}));
  const dialog=await screen.findByRole('dialog',{name:'Review order'});
  const offer=JSON.parse(dialog.querySelector('pre')!.textContent!);
  mocks.getBlock.mockResolvedValue({timestamp:BigInt(offer.expiry)+1n});
  fireEvent.click(within(dialog).getByRole('button',{name:'Confirm & sign order'}));
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('preview expired');
  expect(mocks.sign).not.toHaveBeenCalled();expect(mocks.approve).not.toHaveBeenCalled();
});
it('does not show raw wallet rejection arguments or internal transaction stages',async()=>{
  await mount();fireEvent.click(screen.getByRole('button',{name:'Review order'}));
  const dialog=await screen.findByRole('dialog',{name:'Review order'});
  mocks.readContract.mockResolvedValue(false);
  mocks.tx.mockRejectedValueOnce(Error('User rejected the request. Request Arguments: chain: testnet data: 0xbb1f12aa Details: User denied transaction signature. Version: viem@2.55.10'));
  fireEvent.click(within(dialog).getByRole('button',{name:'Confirm & sign order'}));
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('Request cancelled in your wallet.');
  expect(screen.queryByText(/Request Arguments:/)).not.toBeInTheDocument();
  expect(screen.queryByText('awaiting signature')).not.toBeInTheDocument();
  expect(mocks.sign).not.toHaveBeenCalled();
});

it('refreshes borrower price at a block, signs collateral and approves the exact cap',async()=>{
  render(<ChainWorkspace pathname="/orders" config={config}/>);
  await screen.findByRole('heading',{name:'Place an order'});
  const input=await screen.findByRole('textbox',{name:/BTC collateral/});
  fireEvent.change(input,{target:{value:'0.1'}});
  await waitFor(()=>expect(screen.getByRole('button',{name:'Review order'})).toBeEnabled());
  fireEvent.click(screen.getByRole('button',{name:'Review order'}));
  const dialog=await screen.findByRole('dialog',{name:'Review order'});
  expect(mocks.readContract).toHaveBeenCalledWith(expect.objectContaining({functionName:'price',blockNumber:123n}));
  const offer=JSON.parse(dialog.querySelector('pre')!.textContent!);
  expect(offer).toMatchObject({buy:false,maxCollateral:'10000000',maxAssets:'0'});
  expect(within(dialog).getByText('BTC collateral limit')).toBeInTheDocument();
  expect(mocks.approve).not.toHaveBeenCalled();
  fireEvent.click(within(dialog).getByRole('button',{name:'Confirm & sign order'}));
  await waitFor(()=>expect(mocks.create).toHaveBeenCalledOnce());
  expect(mocks.approve).toHaveBeenCalledWith(deployment.markets[0].market.collateralParams[0].token,10000000n);
  expect(mocks.sign.mock.calls[0][0]).toMatchObject({maxCollateral:10000000n,maxUnits:BigInt(offer.maxUnits),tick:BigInt(offer.tick)});
});

it.each([false,true])('uses server collateral and rejects a changed fresh allocation: %s',async(changed)=>{
  const maker='0x1111111111111111111111111111111111111111';
  const offer:ChainOffer={market:trustedMarket(deployment.markets[0].id),buy:false,maker,start:1n,expiry:BigInt(Math.floor(Date.now()/1000))+3600n,tick:4000n,group:`0x${'1'.repeat(64)}`,callback:zeroAddress,callbackData:'0x',receiverIfMakerIsSeller:maker,ratifier:deployment.contracts.EcrecoverRatifier,reduceOnly:false,maxUnits:1000000000n,maxAssets:0n,maxCollateral:2500000n};
  const order=JSON.parse(JSON.stringify({root:hashOffer(offer),marketId:deployment.markets[0].id,signature:`0x${'11'.repeat(32)}${'22'.repeat(32)}1b`,offer},(_,v)=>typeof v==='bigint'?v.toString():v));
  mocks.orders.mockResolvedValue({chainId:ACTIVE_CHAIN_ID,orders:[order]});
  mocks.quote.mockResolvedValue({chainId:ACTIVE_CHAIN_ID,observedBlock:123,taker:deployment.deployer,units:'1000000000',collateral:'2500000',buyerAssets:'995664000',sellerAssetsBeforeProtection:'995664000',order});
  if(changed)mocks.quote.mockResolvedValueOnce({chainId:ACTIVE_CHAIN_ID,observedBlock:123,taker:deployment.deployer,units:'1000000000',collateral:'2499999',buyerAssets:'995664000',sellerAssetsBeforeProtection:'995664000',order});
  render(<ChainWorkspace pathname="/markets" config={config}/>);
  await screen.findByRole('table',{name:'Available markets'});
  fireEvent.click(screen.getByRole('button',{name:'Lend now'}));
  expect(screen.getByRole('textbox',{name:/Collateral escrow/})).toBeDisabled();
  fireEvent.click(screen.getByRole('button',{name:'Get executable quote'}));
  await screen.findByRole('button',{name:'Approve & submit take'});
  expect(mocks.quote).toHaveBeenCalledWith(order.root,1000000000n,undefined,deployment.deployer);
  fireEvent.click(screen.getByRole('button',{name:'Approve & submit take'}));
  if(changed) {
    await screen.findByText('Quote changed after approval. Review a new quote.');
    expect(mocks.tx).not.toHaveBeenCalled();
  } else await waitFor(()=>expect(mocks.tx).toHaveBeenCalledOnce());
  expect(mocks.approve).toHaveBeenCalledWith(offer.market.loanToken,995664000n);
  expect(mocks.quote).toHaveBeenCalledTimes(2);
});

it('blocks signing when the deployed core lacks signed collateral support',async()=>{
  await mount();
  mocks.readContract.mockRejectedValue(Error('execution reverted'));
  fireEvent.click(screen.getByRole('button',{name:'Review order'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('Signed collateral support could not be verified');
  expect(mocks.approve).not.toHaveBeenCalled();expect(mocks.sign).not.toHaveBeenCalled();
});
