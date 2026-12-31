# Auction gas and local execution

Run npx.cmd hardhat test --no-compile with the app-local Node on PATH. test/invariants.ts uses seed 201905 and 10 synthetic lots across five bidders and one seller. The [raw history](docs/observations.json) includes machine, memory, OS, Node and UTC data. Hardware was a 12th Gen Intel Core i5-12500T with 16,845,889,536 bytes of RAM. Solidity 0.8.30, Cancun, optimizer 200 runs via IR. Timing starts before sending each transaction and ends after its receipt. Each state comparison runs after timing.

| Method | n | Minimum gas | Maximum gas | p50 ms | p95 ms | p99 ms |
|---|---:|---:|---:|---:|---:|---:|
| open | 10 | 164689 | 181789 | 1.573 | 1.958 | 1.958 |
| bid | 60 | 56800 | 96664 | 2.283 | 2.860 | 16.973 |
| withdraw | 74 | 35900 | 37275 | 2.210 | 3.347 | 3.812 |
| finish | 10 | 83319 | 88119 | 1.551 | 2.635 | 2.635 |
| commit | 25 | 84999 | 119211 | 2.015 | 3.579 | 4.323 |
| reveal | 20 | 95594 | 159134 | 2.378 | 2.989 | 3.311 |
| reclaim | 5 | 81315 | 81315 | 2.910 | 3.343 | 3.343 |

Nearest rank. Small samples can place both upper percentiles at the maximum. All 204 generated transactions succeeded. Rejection cases are tested separately. Every receipt was followed by agreement on balances, locked funds, withdrawable totals and individual accounts. After each lot, the independently predicted winner and price matched. These are single-process Hardhat measurements and exclude public-chain latency, fees, browser rendering and persistence.

The committed JSON is a snapshot. A new run writes `.runtime/gas-*/observations.json` in a separate directory.
