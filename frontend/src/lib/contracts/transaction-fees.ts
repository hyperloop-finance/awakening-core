/** Fresh RPC fee suggestion, with 2x base-fee headroom, not a fixed gas price. */
export function transactionFees(baseFee:bigint|null,gasPrice:bigint):
  {maxFeePerGas:bigint;maxPriorityFeePerGas:bigint;gasPrice?:never}|
  {gasPrice:bigint;maxFeePerGas?:never;maxPriorityFeePerGas?:never} {
  if(gasPrice<=0n||(baseFee!==null&&baseFee<0n))throw Error('Invalid network fee estimate. Please retry.');
  if(baseFee===null)return {gasPrice};
  const tip=gasPrice>baseFee?gasPrice-baseFee:0n;
  return {maxFeePerGas:2n*baseFee+tip,maxPriorityFeePerGas:tip};
}
