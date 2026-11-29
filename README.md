# Awakening

**Building non-liquidative fixed-rate credit infrastructure for Bitcoin.**

Long-duration BTC holders — treasuries, family offices, listed-company shareholders — need liquidity against their collateral without the path-dependent risk of forced liquidation. Traditional DeFi lending refuses this demand; it gets served bilaterally over-the-counter, expensively.

Hyperloop brings this market on-chain.

## What Awakening does

A non-liquidative, fixed-rate, fixed-maturity lending protocol on EVM.

- **Non-liquidative.** Borrowers are never subject to interim liquidation during the term of a loan. Lender principal is protected by a put option attributed to each loan at origination — if the collateral terminates below strike at maturity, the put pays out and the lender receives the full notional. There is no oracle path during the loan term that triggers forced action on borrower positions.

- **Fixed-rate, fixed-maturity.** Every market has a defined maturity date and a strike. Interest rates are discovered through offer-based order matching, not variable pool utilization curves. A 90-day loan against a 90-day put is one product, not two.

- **Options routed from real venues.** Puts are sourced and attributed at fill-time from established option markets:
  - **[Deribit](https://www.deribit.com/)** — via qualified custodian attestation (institutional put liquidity)
  - **[Derive](https://www.derive.xyz/)** — on-chain native, no attestation needed
  - Internal put writer pool as fallback for maturities/strikes not listed elsewhere

  Makers hedge externally on these venues and quote against the net funding cost — Awakening does not create option liquidity, it routes existing option liquidity into non-liquidative credit.

- **Based on [Morpho Midnight](https://github.com/morpho-org/midnight).** We inherit Midnight's offer-based market primitive (isolated, immutable, permissionlessly created markets) and add the put attribution token (PAT) layer that eliminates interim liquidation.

## Status

**Under active development. Not audited. Not deployed to any mainnet.**

The frontend and backend run from this single checkout for Arbitrum Sepolia (421614) and Robinhood Testnet (46630), with signed orders, borrowing/lending positions, repayment, payouts and a five-asset faucet. PAT protection is simulated and operator-completed; this is not live Deribit protection. See [architecture](ARCHITECTURE-OVERVIEW.md) and [deployment operations](ops/gcp/README.md).

Borrow orders sign a BTC collateral budget (`maxCollateral`) alongside the debt limit and fixed price. Each partial fill allocates the remaining collateral proportionally to remaining units; cancellations restore both budgets. The contract rejects taker overrides and legacy-entry bypasses. Lender offers use `maxCollateral = 0`; the borrowing taker supplies its collateral. This Offer schema requires new signatures and the versioned deployment, so old signed orders are not migrated.

The Borrow form accepts market, BTC amount, reference LTV, maximum annual rate and maturity. It refreshes the oracle reference before signing and derives the fixed USDC amount and price. LTV is an origination estimate; displayed APR excludes fees and protection premium. Existing test-token contracts are retained across the signed-collateral deployment.

## Repository structure

```
awakening-core/
├── contracts/    Solidity contracts (Foundry). Based on Morpho Midnight + PAT layer.
├── frontend/     Next.js UI, wallet signing, markets, orders, positions, settlement and faucet.
├── backend/      Spring Boot API, PostgreSQL event index and signed-order relay.
├── audits/       Audit reports (as they arrive).
└── ops/          Deployment scripts and infrastructure.
```

## License

[MIT License](LICENSE) — Copyright © 2026 Hyperloop Finance.

Free to use, modify, and redistribute with attribution; provided as-is without warranty.

## Contact

[deal@hyperloop-fi.xyz](mailto:deal@hyperloop-fi.xyz)
