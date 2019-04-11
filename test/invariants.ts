import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdirSync,mkdtempSync,writeFileSync} from "node:fs";
import {cpus,release,totalmem} from "node:os";
import {Contract,ContractFactory,id,ZeroAddress} from "ethers";
import solc from "solc";
import {deploy} from "../src/chain.ts";

test("failed receiver keeps credit while other accounts settle and withdraw",async t=>{
  const {chain,accounts,as,address,contract}=await deploy();
  t.after(()=>chain.close());
  const fixture=`pragma solidity 0.8.30;
    interface Lab {function bid(uint256) external payable; function withdraw() external;}
    contract Receiver {
      function offer(Lab lab) external payable {lab.bid{value:msg.value}(1);}
      function collect(Lab lab) external {lab.withdraw();}
      receive() external payable {revert();}
    }`;
  const artifact=JSON.parse(solc.compile(JSON.stringify({language:"Solidity",
    sources:{"Receiver.sol":{content:fixture}},settings:{outputSelection:{"*":{"*":["abi","evm.bytecode.object"]}}}
  }))).contracts["Receiver.sol"].Receiver;
  const deployed=await new ContractFactory(artifact.abi,artifact.evm.bytecode.object,accounts[2]).deploy();
  await deployed.waitForDeployment();
  const receiver=await deployed.getAddress();
  const client=new Contract(receiver,artifact.abi,accounts[2]);
  await (await contract.open(0,10,1,60,0,0)).wait();
  await (await client.offer(address,{value:10})).wait();
  await (await as(accounts[1]).bid(1,{value:11})).wait();
  await assert.rejects(client.collect(address),new RegExp(id("TransferFailed()").slice(0,10)));
  assert.equal(await contract.credit(receiver),10n);
  await chain.provider.request({method:"evm_increaseTime",params:[90]});
  await (await contract.finish(1)).wait();
  await (await contract.withdraw()).wait();
  assert.equal(await chain.ethers.provider.getBalance(address),10n);
  assert.equal(await contract.payableTotal(),10n);
  await (await contract.open(0,10,1,60,0,0)).wait();
  await chain.provider.request({method:"evm_increaseTime",params:[90]});
  await (await contract.finish(2)).wait();
  assert.equal((await contract.lots(2)).leader,ZeroAddress);
  assert.equal(await contract.credit(accounts[0].address),0n);
});

