import {expect,it} from 'vitest';
import {transactionFees} from './transaction-fees';
it('covers the latest base fee even when the RPC gas price is stale',()=>{
  expect(transactionFees(20_000_000n,10_000_000n)).toEqual({maxFeePerGas:40_000_000n,maxPriorityFeePerGas:0n});
});
it('retains the suggested tip with headroom for a rising base fee',()=>{
  expect(transactionFees(20n,23n)).toEqual({maxFeePerGas:43n,maxPriorityFeePerGas:3n});
});
it('uses only gasPrice on legacy chains',()=>{
  expect(transactionFees(null,10n)).toEqual({gasPrice:10n});
});
it('refuses invalid fee values',()=>{
  expect(()=>transactionFees(-1n,10n)).toThrow();
  expect(()=>transactionFees(null,0n)).toThrow();
});
