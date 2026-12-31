# Gavel · Auction Lab

Compare open bidding with a sealed commitment and reveal phase in a local Solidity auction. The settlement rules let bidders reclaim deposits, so a losing bidder can strategically skip a reveal.

[Implementation](contracts/Auction.sol) · [Tests](test/invariants.ts) · [Specification](SPEC.md) · [Screenshot](docs/english-light.png) · [CI runs](https://github.com/MohitDesabathina/decentralized-auction/actions/workflows/ci.yml)

[Regression test](https://github.com/MohitDesabathina/decentralized-auction/blob/97229f54cef47cfbae86a70fdeb2b707c0258007/test/invariants.ts#L9) · A failed withdrawal preserves the recipient’s credit while other bidders can still settle.

> **Project history.** The [original specification](https://github.com/MohitDesabathina/decentralized-auction/blob/482d8730d51d148d589cc0ae2bc9ad1f2aaf9251/SPEC.md#L3) assigns the auction to 2019 and records December 2026 as the implementation start. Commit dates include reconstructed milestones. Published on GitHub in December 2026. [Development notes](STATUS.md) explain the dates and the scope of the tests.

**Across all lots** lists pending reveals, settlements and deposits to reclaim. Select a row to
focus the lot and bidder without submitting anything. Reveal slots count the next possible
transaction through the last second before closing. Clock jumps warn if the remaining slots
cannot fit all pending reveals in deadline order. Keep current time cancels the jump.
The warning is advisory in this tab. Other actions also consume time. Refresh after activity
in another tab. A missed bid cannot win, but the deposit can be reclaimed after settlement.

Solidity, Hardhat, TypeScript and React. One local operator controls all simulated accounts. Never fund the published test identities. The project has no live asset transfer or external RPC.

![English outbid and available refund](docs/english-light.png)

[Dark appearance](docs/english-dark.png) · [Sealed reveal on a narrow viewport](docs/sealed-mobile.png)

## Start

| Platform | Online setup | Offline setup | Launch | Evidence |
|---|---|---|---|---|
| Windows x64 | setup.bat | setup.bat offline | run.bat | Tested |
| macOS Intel or Apple Silicon | sh setup.sh | sh setup.sh offline | sh run.sh | Syntax checked, macOS is not runtime-verified |

Use a fresh source directory. Initial setup downloads the matching Node archive to .tools and verifies its checksum. npm ci uses package-lock.json and disables install scripts. For offline use copy the same platform's Node archive and .tools/npm/_cacache into the matching paths in a fresh source copy. Do not copy node_modules or the journal. The compiler is part of the package cache.

Open [the auction room](http://127.0.0.1:8751/) and stop the local process with Ctrl+C. Only use the lab with synthetic bids and a trusted local operator.

## Try both auction formats

- **English** — Open at 10 wei. Bid as A, then B. A can withdraw the displaced bid immediately. Advance the clock to settlement, settle and withdraw the seller proceeds. A qualifying late bid restores 30 seconds up to the displayed cap.
- **Sealed** — Open a lot, select a bidder, choose a hidden amount and commit 100 simulated wei. Switch bidders to add further commitments. Advance 120 seconds and reveal each bid within the next 90 seconds. The earliest equal commitment wins. After settlement anyone who missed the reveal can reclaim their full deposit. If no bid meets the reserve there is no winner.

Each successful contract transaction advances time by one second. Clock actions advance by their button value only. The displayed phase anticipates the next transaction. Time affects every active lot. The lab stores generated salts and bid amounts in .runtime/auction.sqlite for replay, accessible to the local operator. The public contract exposes the amount at reveal. Full deposit refunds allow strategic non-reveal. History reconstruction grows with the number of actions. The API returns all lots.

## Verification

Run verify.bat fast or sh verify.sh fast for type checking, UI build, contract, model and HTTP tests. Full adds worker recovery and browser interaction and requires Chrome in its default location. Use verify.bat full or sh verify.sh full. The tests compile from the npm-pinned solc-js package and invoke the installed Hardhat CLI with --no-compile to bypass compiler downloads. scripts/check.mjs runs type checking, bundling and contract tests concurrently and reports each duration. The release runner enforces the fast budget.

PowerShell 7 ./scripts/release.ps1 -Online exports two private deterministic ZIPs and runs fresh online and offline copies. The offline copy exercises run.bat on port 8751 twice. Omit -Online to use existing caches. Keep logs and synthetic state local. See STATUS.md, SPEC.md, BENCHMARK.md and THIRD-PARTY.md.
