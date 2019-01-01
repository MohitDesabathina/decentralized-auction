# App 05 · Decentralized Auction

2019 portfolio period, implementation started December 2026. A synthetic timed-auction lab on the local Hardhat chain. No public deployment, tokens, payments, wallet or real asset transfer.

## Requirements

| ID | Rule | Required evidence |
|---|---|---|
| A1 | Seller opens an English auction with reserve and positive minimum increment. No seller bid, early settlement, late bid or bid below the minimum. | Boundary tests, repeated bidder and no-sale case |
| A2 | A valid bid during the final 30 seconds restores a 30-second window. All extensions combined are bounded by 120 seconds. | Exact timestamps, cap and rejected bid checks |
| A3 | Sealed bidders submit one address-, auction-, contract- and chain-bound commitment with a fixed public collateral amount. Reveal only during the next interval. Highest eligible amount wins, ties favor earliest commitment. | ABI agreement, reversed reveal order, late, invalid and repeated reveal, no disclosures before reveal |
| A4 | Refund by withdrawal. A reverted transfer leaves the credit intact and never blocks finalization. Excess collateral, below-reserve and unrevealed deposits are refundable. | Balance conservation, withdrawal, failed receiver, repeated finalization and claim tests |
| A5 | Generated state-machine sequences verify escrow, credit and winner invariants after each transition. | Recorded seeds and step counts, gas receipts per action |
| A6 | React interface creates auctions, bids, reveals, advances synthetic time, settles and withdraws. Reconstruct the local simulation after restart. | Keyboard, screenshots, HTTP validation, recovery and offline checks |
| A7 | Standalone Windows and macOS scripts, pinned Node and compiler, lock audit, licenses, package and clean copy checks. | Fresh install, offline rebuild, manifests, deterministic ZIP and independent review |

## Architecture and tradeoffs

Solidity 0.8.30, Hardhat local simulated network, TypeScript and React. The approved Web3.js dependency was [sunset by ChainSafe](https://blog.chainsafe.io/web3-js-sunset/) in March 2025. Keep web3-eth-abi as a development compatibility check for encoding. Use the Hardhat ethers adapter for local transactions. No browser wallet. Published local development identities only.

The seller receives the winning amount as credit. Keep the winning amount escrowed until settlement. Outbid amounts and unused deposits move to credits. Unrevealed bidders reclaim on demand after finalization. No operation may require iteration over all bidders. A fixed deposit hides bid amount only from chain observers until reveal. The local operator controls time, accounts and synthetic reveal data. A fully refundable commitment permits strategic non-reveal. State this as a limitation.

Persist only synthetic commands and deterministic simulation time locally. Serialize writes, replay on startup, reject corrupt or unsupported records and avoid logging reveal data. No external RPC. Benchmark 100+ generated actions, per-method gas and p50/p95/p99 elapsed time. Fast verification target under 60 s. Preserve failures and limitations.

## Initial self-review

Tie-breaking by reveal order would reward timing. Use commitment order. A full refund for non-reveal requires separate collateral accounting and a claim function. Bound end extensions so the seller can settle. Treat forced transfers as surplus rather than payment credit. Check conservation independently in tests. No production suitability or independent review claim.
