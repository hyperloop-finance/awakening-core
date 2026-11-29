import {expect,it} from 'vitest';
import {borrowPreview} from './borrow-preview';
const price=100000n*10n**34n,now=1800000000n;
it('calculates USDC from BTC and entered LTV with decimal-safe arithmetic',()=>{
  expect(borrowPreview('1','70','5',price,now+365n*86400n,now)).toMatchObject({principal:70000000000n,interest:3500000000n,debt:73500000000n});
  expect(borrowPreview('0.1','50','0',price,now+86400n,now).principal).toBe(5000000000n);
});
it('rejects unavailable prices, invalid LTV, expired maturities and excess precision',()=>{
  for(const ltv of ['0','100','-1','NaN','70.001'])expect(()=>borrowPreview('1',ltv,'5',price,now+86400n,now)).toThrow();
  expect(()=>borrowPreview('1','70','5',0n,now+86400n,now)).toThrow();
  expect(()=>borrowPreview('1','70','5',price,now+120n,now)).toThrow();
});
