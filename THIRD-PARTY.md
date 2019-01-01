# Source and notices

This private export contains application source and synthetic evidence. It excludes downloaded components, build artifacts, test signers, application state and logs. The Node 24.22.3 digests come from https://nodejs.org/dist/v24.22.3/SHASUMS256.txt. Read LICENSE in the runtime for the complete notices.

package-lock.json pins 186 packages including optional platform builds with integrity digests. Metadata lists MIT, Apache-2.0, ISC, 0BSD and LGPL-3.0 terms. memorystream 0.3.1 lists MIT through its older licenses property. See each downloaded distribution for its own terms. OpenZeppelin provides ReentrancyGuard. The local compiler is solc-js. The deployed lab uses Hardhat and its ethers adapter. React and React DOM render the client.

[ChainSafe announced Web3.js retirement](https://blog.chainsafe.io/web3-js-sunset/). The Web3.js ABI module is development-only. It verifies encoded commitment agreement with Solidity in test/auction.ts. It is absent from the browser bundle and transaction path.

The npm audit report in docs/npm-audit.json returned zero findings for this lock. Pinned overrides for tmp, uuid and zod may exceed upstream version ranges. The exercised workflows passed. Rerun compatibility tests after updates. The audit does not cover every native component or establish contract safety.
