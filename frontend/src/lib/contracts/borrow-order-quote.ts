import {parseUnits} from 'viem';
import {borrowPreview} from './borrow-preview';
import {priceToTick,tickToPrice} from './offer-tree';

const WAD=10n**18n,YEAR=365n*86400n;
const ceilDiv=(a:bigint,b:bigint)=>(a+b-1n)/b;

/** Map economic inputs to a fixed-price order. APR excludes protection premium.
 * Price is rounded UP, in the borrower's favour, and uses the latest possible
 * fill time so the signed expiry cannot turn the requested ceiling into a floor.
 */
export function quoteBorrowOrder(input:{collateral:string;ltv:string;apr:string;oraclePrice:bigint;maturity:bigint;now:bigint;validityMinutes:string;spacing:bigint;maxStrike:bigint}) {
  const {collateral,ltv,apr,oraclePrice,maturity,now,validityMinutes,spacing,maxStrike}=input;
  const estimate=borrowPreview(collateral,ltv,apr,oraclePrice,maturity,now);
  if(!/^[1-9]\d{0,6}$/.test(validityMinutes))throw Error('Select a valid order duration.');
  const requested=now+BigInt(validityMinutes)*60n;
  const expiry=requested<maturity?requested:maturity-1n;
  const rate=parseUnits(apr,2);
  const targetPrice=ceilDiv(WAD*10000n*YEAR,10000n*YEAR+rate*(maturity-expiry));
  const tick=priceToTick(targetPrice,spacing),price=tickToPrice(tick);
  const units=estimate.principal*WAD/price;
  const proceeds=ceilDiv(units*price,WAD);
  if(units<=0n||units>=(1n<<128n))throw Error('Borrow amount is outside supported limits.');
  if(units*10n**36n>estimate.collateral*maxStrike)throw Error('Lower the LTV: debt exceeds this market’s maximum strike.');
  return {collateral:estimate.collateral,targetPrincipal:estimate.principal,proceeds,units,price,tick,start:now,expiry,
    interest:units-proceeds,maturity};
}
