import {expect,it} from 'vitest';
import {quoteBorrowOrder} from './borrow-order-quote';
import {tickToPrice} from './offer-tree';
const now=1800000000n;
const input={collateral:'1',ltv:'50',apr:'6',oraclePrice:60000n*10n**34n,maturity:now+90n*86400n,now,validityMinutes:'60',spacing:4n,maxStrike:40000n*10n**34n};
it('converts LTV and maximum APR into executable units and a spaced tick',()=>{
  const q=quoteBorrowOrder(input);
  expect(q.targetPrincipal).toBe(30000000000n);
  expect(q.tick%4n).toBe(0n);
  expect(q.price).toBe(tickToPrice(q.tick));
  expect(q.proceeds).toBeLessThanOrEqual(q.targetPrincipal);
  expect(q.targetPrincipal-q.proceeds).toBeLessThanOrEqual(1n);
  // Integer inequality proves the APR ceiling at the latest permitted fill.
  expect((q.units-q.proceeds)*10000n*365n*86400n).toBeLessThanOrEqual(q.proceeds*600n*(input.maturity-q.expiry));
});
it('keeps later fills below the ceiling instead of quoting only at creation time',()=>{
  const short=quoteBorrowOrder(input),long=quoteBorrowOrder({...input,validityMinutes:'10080'});
  expect(long.units).toBeLessThanOrEqual(short.units);
  expect(long.price).toBeGreaterThanOrEqual(short.price);
});
it('rejects quantities exceeding strike limits and caps order expiry before maturity',()=>{
  expect(()=>quoteBorrowOrder({...input,ltv:'90'})).toThrow(/LTV/);
  expect(quoteBorrowOrder({...input,validityMinutes:'9999999'}).expiry).toBe(input.maturity-1n);
  expect(()=>quoteBorrowOrder({...input,validityMinutes:'0'})).toThrow();
});
it('supports zero rate without inventing interest',()=>{
  const q=quoteBorrowOrder({...input,apr:'0'});
  expect(q.units).toBe(q.proceeds);
});
