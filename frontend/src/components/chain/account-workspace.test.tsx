import {ACTIVE_CHAIN_ID} from '@/lib/networks';
import {render,screen,fireEvent} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {AccountWorkspace,type AccountWorkspaceProps} from './account-workspace';
import {deployment} from '@/lib/contracts/selected-deployment';
const id=deployment.markets[0].id;
// Only this suite's clock is fixed; real deployment maturities are unchanged.
beforeEach(()=>{vi.spyOn(Date,'now').mockReturnValue(Date.parse('2026-11-15T12:00:00Z'));});
afterEach(()=>{vi.restoreAllMocks();});
const props:AccountWorkspaceProps={page:'positions',wallet:deployment.deployer,canSign:true,busy:false,loading:false,error:'',markets:[{...deployment.markets[0],totalUnits:'800000000',withdrawable:'100000000',tickSpacing:'4'}],orders:[],account:{chainId:ACTIVE_CHAIN_ID,account:deployment.deployer,observedBlock:123,positions:[{marketId:id,credit:'300000000',debt:'500000000',collateral:'1250000',pendingFee:'0'}],loans:[{loanId:`0x${'1'.repeat(64)}`,marketId:id,borrower:deployment.deployer,principal:'500000000',lastRepaid:'0',collateral:'1250000',premium:'0',expiry:deployment.markets[0].market.maturity,pat:deployment.contracts.AttestedPAT,patTokenId:'5',claimablePutProceeds:'0'},{loanId:`0x${'2'.repeat(64)}`,marketId:id,borrower:deployment.deployer,principal:'100000000',lastRepaid:'100000000',collateral:'0',premium:'0',expiry:deployment.markets[0].market.maturity,pat:deployment.contracts.AttestedPAT,patTokenId:'4',claimablePutProceeds:'20000000'}],pendingTakes:[]},onRefresh:vi.fn(),onConnect:vi.fn(),onPlace:vi.fn(),onCancel:vi.fn(),onSettle:vi.fn()};
it('separates borrow and lend positions with real balances and maturity',()=>{
  render(<AccountWorkspace {...props}/>);
  expect(screen.getByRole('table',{name:'Borrow positions'})).toHaveTextContent('500');
  expect(screen.getByRole('table',{name:'Lend positions'})).toHaveTextContent('300');
  expect(screen.getByText('Repaid')).toBeInTheDocument();
});
it('binds repayment amount to its market and shows actual claim availability',()=>{
  render(<AccountWorkspace {...props} page="settlement"/>);
  fireEvent.change(screen.getByRole('textbox',{name:'Repay amount in USDC'}),{target:{value:'50'}});
  fireEvent.click(screen.getByRole('button',{name:'Repay debt'}));
  expect(props.onSettle).toHaveBeenCalledWith('repay',id,'500000000','50');
  fireEvent.click(screen.getByRole('button',{name:'Claim payout'}));
  expect(props.onSettle).toHaveBeenCalledWith('withdraw',id,'100000000');
  expect(screen.getByRole('button',{name:'Claim residual'})).toBeEnabled();
  expect(screen.queryByRole('button',{name:'Recover collateral'})).not.toBeInTheDocument();
});
it('does not show stale balances or claim actions on RPC failure',()=>{
  render(<AccountWorkspace {...props} page="settlement" error="RPC offline"/>);
  expect(screen.getByRole('alert')).toHaveTextContent('RPC offline');
  expect(screen.queryByRole('button',{name:'Claim payout'})).not.toBeInTheDocument();
});
it('requires a connected wallet and disables all actions for an unsafe runtime',()=>{
  const view=render(<AccountWorkspace {...props} wallet={undefined}/>);
  expect(screen.getByRole('button',{name:'Connect wallet'})).toBeInTheDocument();
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
  view.rerender(<AccountWorkspace {...props} page="settlement" canSign={false}/>);
  expect(screen.getByRole('button',{name:'Repay debt'})).toBeDisabled();
});
it('keeps expired markets out of the new-order form',()=>{
  render(<AccountWorkspace {...props} page="orders" markets={[...props.markets,{...props.markets[0],id:`0x${'3'.repeat(64)}`,market:{...props.markets[0].market,maturity:'1'}}]}/>);
  expect(screen.getByRole('combobox',{name:/Loan term/}).querySelectorAll('option')).toHaveLength(1);
  expect(screen.getByRole('heading',{name:'Place an order'})).toBeInTheDocument();
});
it.each([121,120,0])('enforces the actual deployment maturity boundary at %i seconds remaining',seconds=>{
  vi.spyOn(Date,'now').mockReturnValue((Number(deployment.markets[0].market.maturity)-seconds)*1000);
  render(<AccountWorkspace {...props} page="orders"/>);
  const term=screen.getByRole('combobox',{name:/Loan term/});
  if(seconds>120){expect(term).toBeEnabled();expect(screen.getByRole('combobox',{name:/Loan term/}).querySelectorAll('option')).toHaveLength(1);}
  else {expect(term).toBeDisabled();expect(term.querySelectorAll('option')).toHaveLength(0);}
});
