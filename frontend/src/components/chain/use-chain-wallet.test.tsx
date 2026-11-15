import {act,renderHook} from '@testing-library/react';
import {beforeEach,expect,it,vi} from 'vitest';
import {encodeFunctionData,erc20Abi} from 'viem';
import {useChainWallet} from './use-chain-wallet';
import {deployment} from '@/lib/contracts/selected-deployment';
import {faucetCalldata,faucetTokens} from '@/lib/contracts/faucet';
import {ACTIVE_CHAIN_ID,ACTIVE_PROFILE} from '@/lib/networks';
import type {RuntimeConfig} from '@/lib/api/types';

const mocks=vi.hoisted(()=>({getBlock:vi.fn(),getGasPrice:vi.fn(),call:vi.fn(),waitForTransactionReceipt:vi.fn(),getChainId:vi.fn(),getAddresses:vi.fn(),sendTransaction:vi.fn()}));
vi.mock('wagmi',()=>({useAccount:()=>({address:deployment.deployer,chainId:ACTIVE_CHAIN_ID}),usePublicClient:()=>mocks,useWalletClient:()=>({data:mocks})}));
const config:RuntimeConfig={profile:ACTIVE_PROFILE,chainId:ACTIVE_CHAIN_ID,rpcUrlConfigured:true,contractsReady:true,verificationStatus:'VERIFIED',transactionsEnabled:true,awakeningAddress:deployment.contracts.Awakening,settlementAddress:deployment.contracts.AwakeningSettlement,patAddress:deployment.contracts.AttestedPAT,optionVaultAddress:deployment.contracts.OptionVault,ratifierAddress:deployment.contracts.EcrecoverRatifier};
beforeEach(()=>{
 vi.clearAllMocks();
 mocks.getChainId.mockResolvedValue(ACTIVE_CHAIN_ID);mocks.getAddresses.mockResolvedValue([deployment.deployer]);
 mocks.call.mockResolvedValue({});mocks.waitForTransactionReceipt.mockResolvedValue({status:'success'});
 mocks.sendTransaction.mockResolvedValue(`0x${'a'.repeat(64)}`);
 mocks.getBlock.mockResolvedValue({baseFeePerGas:20n});mocks.getGasPrice.mockResolvedValue(20n);
});
it('adds fresh fee headroom for an actual faucet claim',async()=>{
 const {result}=renderHook(()=>useChainWallet(config));
 await act(async()=>{await result.current.session().tx(faucetTokens[0].address,faucetCalldata);});
 expect(mocks.sendTransaction).toHaveBeenCalledWith(expect.objectContaining({to:faucetTokens[0].address,data:faucetCalldata,maxFeePerGas:40n,maxPriorityFeePerGas:0n}));
});
it.each([
 ['protocol transaction',deployment.contracts.Awakening,'0x12345678' as const],
 ['token approval',faucetTokens[0].address,encodeFunctionData({abi:erc20Abi,functionName:'approve',args:[deployment.contracts.Awakening,100n]})],
])('leaves fees to the wallet for a %s even if the fee RPC is unavailable',async(_name,to,data)=>{
 mocks.getBlock.mockRejectedValue(Error('Fee RPC offline'));
 const {result}=renderHook(()=>useChainWallet(config));
 await act(async()=>{await result.current.session().tx(to,data);});
 const sent=mocks.sendTransaction.mock.calls[0][0];
 expect(sent).toMatchObject({to,data,value:0n});
 expect(sent).not.toHaveProperty('maxFeePerGas');expect(sent).not.toHaveProperty('maxPriorityFeePerGas');expect(sent).not.toHaveProperty('gasPrice');
 expect(mocks.getBlock).not.toHaveBeenCalled();expect(mocks.getGasPrice).not.toHaveBeenCalled();
});
