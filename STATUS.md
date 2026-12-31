# Development notes

GitHub records December 30, 2026 (UTC) as the creation date of this repository. Earlier commit dates include reconstructed milestones and cannot establish the original development timeline.

OpenAI Codex assisted with documentation and CI configuration. See the [workflow](.github/workflows/ci.yml) for the checks it runs and [GitHub Actions](https://github.com/MohitDesabathina/decentralized-auction/actions/workflows/ci.yml) for results by commit. The [benchmark notes](BENCHMARK.md) describe the available measurements.

## Historical log

The entries below retain the original build notes. Pending tasks, local paths and packaging results reflect those runs. Some referenced files are outside this repository. Follow the [README](README.md) for current instructions.

# App 05

Building. Portfolio row and approval table inspected. No existing directory at inspection. Scope and self-review recorded in SPEC.md. No commits or independent audit.

## Contract checkpoint

Reused the isolated bootstrap and verified Node archive from the previous local project. npm.cmd install --ignore-scripts --prefer-offline --no-audit --no-fund --fetch-retries=1 exit 0, 154 packages. The Web3.js ABI utility is limited to compatibility tests. The Ethereum adapter signs only on the in-process network.

npx.cmd hardhat test --no-compile first exited 1 with missing src/chain.ts. Local solc-js implementation produced one pass, one failure. Corrected the English credit expectation from 36 to the actual sum of displaced bids 10+12+16. node_modules/.bin/tsc.cmd --noEmit and npx.cmd hardhat test --no-compile with npm offline exited 0 in 6.368 s combined. Two passing tests cover the bounded extension, refunds, no late bids, settlement, Web3.js ABI encoding, reveal order, tie resolution, below-reserve returns and missing reveal reclaim.

## Invariant checkpoint

node_modules/.bin/tsc.cmd --noEmit and npx.cmd hardhat test --no-compile exited 0 in 7.218 s combined. Four tests passed including a failed withdrawal recipient and a no-sale lot. The deterministic generator ran 204 successful transactions across ten lots, seed 201905, checking escrow, total credits and six account credits after each receipt and winner, amount and zero residual balance per completed case. See BENCHMARK.md and docs/observations.json from .runtime/gas-ZpZlmL. npm.cmd audit --json exited 0 with zero reported findings in docs/npm-audit.json.

## Journal checkpoint

Added src/lab.ts with explicit simulation time, local SQLite journal, hidden bid salts, idempotent replies and chain reconstruction after rejected writes. Simulated time advances one second per successful transaction or by an explicit advance action. The local journal stores test commitments and amounts privately. No production privacy claim.

Initial npx.cmd hardhat test --no-compile exited 1 with missing lab.ts. After implementation node_modules/.bin/tsc.cmd --noEmit and npx.cmd hardhat test --no-compile exited 0, six tests passed. Replayed commitments after restart, revealed and withdrew after settlement, checked uncommitted changes after injected failure and rejected a foreign store. Repeated the 204-step model at .runtime/gas-et9Jx4.

## HTTP and browser checkpoint

Separate React, loopback API and application entry point added. TypeScript and offline Hardhat exited 0 with seven tests including HTTP body limits, method boundaries, duplicate bid submissions, restart and concealed amount checks. node scripts/browser.mjs exited 0 in 9.116 s. Tab and Enter opened an English lot and placed the first bid. Subsequent scripted controls tested another bidder, seller withdrawal, a sealed commitment, reveal and final winner. Inspected docs/english-light.png, english-dark.png and sealed-mobile.png. No assistive technology claim.

./setup.bat offline exited 0 with Node 24.22.3 and local solc 0.8.30. ./verify.bat full exited 0 in 54.447 s. Seven tests including 204 accounting checks, worker termination during an uncommitted SQLite update, durable reopen, competing writer lock, modified journal rejection and browser workflow. Evidence .runtime/gas-8Ve4lA and .runtime/browser-9Rq5Dz. Git Bash --posix -n exited 0 for setup.sh, tools.sh, verify.sh and run.sh. macOS is not runtime-verified.

## First clean run and timed correction

./scripts/release.ps1 -Online exited 0 at .runtime/r-95492cedd8. The original script did not enforce elapsed time. All 43 source hashes matched. Paired ZIP SHA-256 62E11EFC0ED49FC1B481B098E495EBE37506E679446C5618B83BC45E9676150B. Missing or altered Node checks each failed as expected, 764 and 1340 ms. Online setup, fast and full exited 0 in 109265, 11106 and 45112 ms. Offline setup, fast and full exited 0 in 129479, 67714 and 46864 ms. Two launcher boots passed in 12551 ms. The same 42 wei commitment revealed after restart and 58 wei excess was credited.

Timing gate FAILED on the first clean offline fast run at 67.714 s. Correction 1 invokes the installed Hardhat CLI directly and overlaps independent type checking, React bundling and Hardhat tests. All seven tests and 204 generated transitions retained. Local ./verify.bat fast exited 0 in 15.718 s. React 577 ms, TypeScript 4343 ms, Hardhat 15492 ms. The release check now raises an error for fast times at or above 60 s.

## Evidence matrix

| Requirement | Evidence |
|---|---|
| A1, A2 | test/auction.ts bid boundaries, extension cap, seller restriction and refunds |
| A3 | test/auction.ts compares Web3.js encoding with the Solidity commitment and tests ties, under-reserve and non-reveal |
| A4 | test/invariants.ts failed recipient, no-sale settlement, credits and independent withdrawals |
| A5 | docs/observations.json, BENCHMARK.md and test/invariants.ts model |
| A6 | test/http.ts, test/session.ts, scripts/browser.mjs, launcher.ps1, recovery.mjs and inspected theme screenshots |
| A7 | node.lock, package-lock.json, scripts/release.ps1, docs/npm-audit.json and THIRD-PARTY.md |

The review package's adjacent commands.jsonl, before.sha256, online-after.sha256, offline-after.sha256, after.sha256, zip.sha256 and stage logs are the authoritative record for the post-correction bytes.

## Next action

Require a clean timed pass before independent audit. Only an independent reviewer can issue PASS. macOS remains unverified.
