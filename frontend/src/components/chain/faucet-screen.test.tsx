import {ACTIVE_CHAIN_ID,ACTIVE_PROFILE,ACTIVE_CHAIN_LABEL,EXPLORER_URL} from '@/lib/networks';
import {act, render, screen, fireEvent, waitFor} from '@testing-library/react';
import {beforeEach, expect, it, vi} from 'vitest';
import {FaucetScreen} from './faucet-screen';
import {deployment} from '@/lib/contracts/selected-deployment';
import {faucetTokens} from '@/lib/contracts/faucet';
import type {RuntimeConfig} from '@/lib/api/types';
import type {TransactionStage} from '@/lib/contracts/transactions';

const mocks = vi.hoisted(() => ({wallet: undefined as string | undefined, chainId: 0, openWallet: vi.fn(), readContract: vi.fn(), tx: vi.fn(), check: vi.fn(), clearStatus: vi.fn(), switchChainAsync: vi.fn(), watchAsset:vi.fn(), getChainId:vi.fn(), getAddresses:vi.fn()}));
vi.mock('@/components/shell/wallet', () => ({useWalletIdentity: () => mocks}));
vi.mock('wagmi', () => ({usePublicClient: () => mocks, useSwitchChain: () => ({switchChainAsync: mocks.switchChainAsync}),useWalletClient:()=>({data:mocks})}));
const transactionState=vi.hoisted(()=>({status:undefined as {stage:TransactionStage;hash?:`0x${string}`}|undefined}));
vi.mock('./use-chain-wallet', () => ({useChainWallet: () => ({session: () => ({tx: mocks.tx, check: mocks.check}), clearStatus: mocks.clearStatus,status:transactionState.status})}));
beforeEach(()=>{transactionState.status=undefined;});
const config: RuntimeConfig = {profile:ACTIVE_PROFILE,chainId:ACTIVE_CHAIN_ID,rpcUrlConfigured:true,contractsReady:true,verificationStatus:'VERIFIED',transactionsEnabled:true,awakeningAddress:deployment.contracts.Awakening,settlementAddress:deployment.contracts.AwakeningSettlement,patAddress:deployment.contracts.AttestedPAT,optionVaultAddress:deployment.contracts.OptionVault,ratifierAddress:deployment.contracts.EcrecoverRatifier};
beforeEach(() => {vi.clearAllMocks(); mocks.wallet=undefined; mocks.chainId=ACTIVE_CHAIN_ID; mocks.readContract.mockResolvedValue(0n); mocks.tx.mockResolvedValue(`0x${'a'.repeat(64)}`); mocks.watchAsset.mockResolvedValue(true);mocks.getChainId.mockResolvedValue(ACTIVE_CHAIN_ID);mocks.getAddresses.mockResolvedValue([deployment.deployer]);});
it('offers wallet import for every token using real chain metadata, without a transaction',async()=>{
  mocks.wallet=deployment.deployer;
  render(<FaucetScreen config={config}/>);
  for(const name of ['BTC','USDC','USDT','bTesla','bNVIDIA']) expect(screen.getByRole('button',{name:`Add ${name} to wallet`})).toBeEnabled();
  fireEvent.click(screen.getByRole('button',{name:'Add BTC to wallet'}));
  await waitFor(()=>expect(mocks.watchAsset).toHaveBeenCalledWith({type:'ERC20',options:{address:deployment.contracts.TestBTC,symbol:'tBTC',decimals:8}}));
  expect(await screen.findByText('tBTC added to your wallet.')).toBeVisible();
  expect(mocks.tx).not.toHaveBeenCalled();
});
it('does not report a declined wallet import as successful',async()=>{
  mocks.wallet=deployment.deployer;mocks.watchAsset.mockResolvedValue(false);
  render(<FaucetScreen config={config}/>);
  fireEvent.click(screen.getByRole('button',{name:'Add USDC to wallet'}));
  expect(await screen.findByText(/Token was not added/)).toBeInTheDocument();
});
it.each(faucetTokens)('imports $symbol with its own address and decimals',async token=>{
  mocks.wallet=deployment.deployer;
  render(<FaucetScreen config={config}/>);
  fireEvent.click(screen.getByRole('button',{name:`Add ${token.symbol} to wallet`}));
  await waitFor(()=>expect(mocks.watchAsset).toHaveBeenCalledWith({type:'ERC20',options:{address:token.address,symbol:token.onchainSymbol,decimals:token.decimals}}));
});
it('explains unsupported wallet import without issuing a transaction',async()=>{
  mocks.wallet=deployment.deployer;mocks.watchAsset.mockRejectedValue({code:4200});
  render(<FaucetScreen config={config}/>);
  fireEvent.click(screen.getByRole('button',{name:'Add BTC to wallet'}));
  expect(await screen.findByText(/does not support token import/)).toBeInTheDocument();
  expect(mocks.tx).not.toHaveBeenCalled();
});
it('connects or switches network before importing a token',async()=>{
  const view=render(<FaucetScreen config={config}/>);
  fireEvent.click(screen.getByRole('button',{name:'Add BTC to wallet'}));
  expect(mocks.openWallet).toHaveBeenCalled();
  mocks.wallet=deployment.deployer;mocks.chainId=1;
  view.rerender(<FaucetScreen config={config}/>);
  fireEvent.click(screen.getByRole('button',{name:'Add BTC to wallet'}));
  await waitFor(()=>expect(mocks.switchChainAsync).toHaveBeenCalledWith({chainId:ACTIVE_CHAIN_ID}));
  expect(mocks.watchAsset).not.toHaveBeenCalled();
});
it('shows five identifiable test assets and connects before claiming', () => {
  render(<FaucetScreen config={config}/>);
  expect(screen.queryByText(`Chain ID ${ACTIVE_CHAIN_ID}`)).not.toBeInTheDocument();
  expect(screen.queryByText('Ready for a test drive?')).not.toBeInTheDocument();
  expect(screen.getByRole('link',{name:/Explore markets/})).toHaveAttribute('href','/markets');
  expect(screen.queryByText('Faucet')).not.toBeInTheDocument();
  for(const name of ['Bitcoin','USDC','USDT','bTesla','bNVIDIA']) expect(screen.getByRole('img',{name})).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole('button',{name:'Connect wallet'})[0]);
  expect(mocks.openWallet).toHaveBeenCalled(); expect(mocks.tx).not.toHaveBeenCalled();
});
it('switches the network without sending a claim', async () => {
  mocks.wallet=deployment.deployer; mocks.chainId=1;
  render(<FaucetScreen config={config}/>);
  fireEvent.click(screen.getAllByRole('button',{name:`Switch to ${ACTIVE_CHAIN_LABEL}`})[0]);
  await waitFor(() => expect(mocks.switchChainAsync).toHaveBeenCalledWith({chainId:ACTIVE_CHAIN_ID}));
  expect(mocks.tx).not.toHaveBeenCalled();
});
it('waits for confirmation, prevents duplicate claims and links the receipt', async () => {
  mocks.wallet=deployment.deployer;
  let finish!: (hash: string) => void;
  mocks.tx.mockImplementation(() => new Promise(resolve => {finish=resolve;}));
  render(<FaucetScreen config={config}/>);
  fireEvent.click(screen.getByRole('button',{name:'Claim BTC'}));
  expect(screen.getByRole('button',{name:'Claim USDC'})).toBeDisabled();
  expect(screen.queryByText(/received successfully/)).not.toBeInTheDocument();
  finish(`0x${'a'.repeat(64)}`);
  expect(await screen.findByText(/1,000 BTC received successfully/)).toBeInTheDocument();
  expect(screen.getByText('View transaction')).toBeVisible();
  expect(screen.getByText('View transaction')).toHaveAttribute('href',`${EXPLORER_URL}/tx/0x${'a'.repeat(64)}`);
  expect(mocks.tx).toHaveBeenCalledTimes(1);
});
it('does not turn a balance RPC failure into a zero balance and permits retry', async () => {
  mocks.wallet=deployment.deployer; mocks.readContract.mockRejectedValue(Error('RPC offline'));
  render(<FaucetScreen config={config}/>);
  expect(await screen.findByText(/Balances unavailable/)).toBeVisible();
  expect(screen.queryByText('0 BTC')).not.toBeInTheDocument();
  mocks.readContract.mockResolvedValue(0n);
  const refreshButton=screen.getByRole('button',{name:'Refresh balances'});
  expect(refreshButton).toHaveClass('aw-refresh');
  expect(refreshButton).toHaveTextContent('Refresh');
  expect(refreshButton.querySelector('svg')).not.toBeNull();
  fireEvent.click(refreshButton);
  expect(await screen.findByText('0 BTC')).toBeInTheDocument();
});
it('shows claim failure without success and re-enables retry', async () => {
  mocks.wallet=deployment.deployer; mocks.tx.mockRejectedValue(Error('User rejected the request'));
  render(<FaucetScreen config={config}/>);
  fireEvent.click(screen.getByRole('button',{name:'Claim BTC'}));
  expect(await screen.findByText(/Request cancelled in your wallet/)).toBeVisible();
  expect(screen.getByRole('button',{name:'Claim BTC'})).toBeEnabled();
  expect(screen.queryByRole('link',{name:'View transaction'})).not.toBeInTheDocument();
});
it('never enables a claim for an unverified runtime', () => {
  mocks.wallet=deployment.deployer;
  render(<FaucetScreen config={{...config,transactionsEnabled:false}}/>);
  expect(screen.getByRole('button',{name:'Claim BTC'})).toBeDisabled();
  expect(screen.getByText(/Testnet transactions are currently unavailable/)).toBeVisible();
});
it('shows a concise wallet failure reason without raw transaction details',async()=>{
  mocks.wallet=deployment.deployer;
  mocks.tx.mockRejectedValue({shortMessage:'Insufficient funds for gas.',message:'Request Arguments: private debug data'});
  render(<FaucetScreen config={config}/>);
  fireEvent.click(screen.getByRole('button',{name:'Claim USDC'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('Insufficient funds for gas.');
  expect(screen.getByRole('alert')).toBeVisible();
  expect(screen.queryByText(/private debug data/)).not.toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Claim USDC'})).toBeEnabled();
});
it('clears account state and ignores a late receipt after a wallet switch',async()=>{
  mocks.wallet=deployment.deployer;
  let finish!:(hash:string)=>void;
  mocks.tx.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
  const view=render(<FaucetScreen config={config}/>);
  fireEvent.click(screen.getByRole('button',{name:'Claim BTC'}));
  mocks.wallet='0x1111111111111111111111111111111111111111';
  view.rerender(<FaucetScreen config={config}/>);
  await act(async()=>finish(`0x${'a'.repeat(64)}`));
  expect(screen.queryByText(/received successfully/)).not.toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Claim BTC'})).toBeEnabled();
});
it('lets a dismissed pending claim finish without resending or reopening the dialog',async()=>{
  mocks.wallet=deployment.deployer;
  let finish!:(hash:string)=>void;
  mocks.tx.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
  render(<FaucetScreen config={config}/>);
  const trigger=screen.getByRole('button',{name:'Claim BTC'});
  fireEvent.click(trigger);
  expect(screen.getByRole('dialog')).toBeVisible();
  fireEvent.click(screen.getByRole('button',{name:'Close'}));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(trigger).toBeDisabled();
  await act(async()=>finish(`0x${'a'.repeat(64)}`));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'View claim status'}));
  expect(screen.getByRole('dialog')).toHaveTextContent('1,000 BTC received successfully');
  fireEvent.click(screen.getByRole('button',{name:'Done'}));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(mocks.tx).toHaveBeenCalledTimes(1);
});
it('retries only on an explicit click after a pre-submission failure',async()=>{
  mocks.wallet=deployment.deployer;mocks.tx.mockRejectedValueOnce(Error('User rejected the request'));
  render(<FaucetScreen config={config}/>);
  fireEvent.click(screen.getByRole('button',{name:'Claim USDC'}));
  expect(await screen.findByRole('button',{name:'Try again'})).toBeEnabled();
  expect(screen.getByRole('dialog')).toHaveTextContent('Request cancelled in your wallet.');
  expect(mocks.tx).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button',{name:'Try again'}));
  expect(await screen.findByText(/1,000 USDC received successfully/)).toBeVisible();
  expect(mocks.tx).toHaveBeenCalledTimes(2);
});
it('does not offer a direct retry when a submitted transaction could still confirm',async()=>{
  mocks.wallet=deployment.deployer;
  transactionState.status={stage:'submitted',hash:`0x${'b'.repeat(64)}`};
  mocks.tx.mockRejectedValue(Error('Receipt timed out'));
  render(<FaucetScreen config={config}/>);
  fireEvent.click(screen.getByRole('button',{name:'Claim BTC'}));
  expect(await screen.findByRole('dialog',{name:'Check transaction status'})).toBeVisible();
  expect(screen.queryByRole('button',{name:'Try again'})).not.toBeInTheDocument();
  expect(screen.getByRole('link',{name:/View transaction/})).toHaveAttribute('href',`${EXPLORER_URL}/tx/0x${'b'.repeat(64)}`);
});
