import assert from "node:assert/strict";
import test from "node:test";
import { id, keccak256, ZeroAddress } from "ethers";
import { encodeParameters } from "web3-eth-abi";
import { deploy } from "../src/chain.ts";

const reason=(name:string)=>new RegExp(id(name+"()").slice(0,10));
test("English bids, boundaries, pull credits and bounded extension",async t=>{
  const {chain,accounts,contract,as,address}=await deploy();
  t.after(()=>chain.close());
  const [seller,a,b]=accounts;
  const at=async (v:bigint)=>chain.provider.request({method:"evm_setNextBlockTimestamp",params:[Number(v)]});
  await assert.rejects(contract.open(0,0,1,90,0,0),reason("InvalidTerms"));
  await (await contract.open(0,10,2,90,0,0)).wait();
  const base=(await contract.lots(1)).end;
  await assert.rejects(contract.bid(1,{value:10}),reason("SellerBid"));
  await assert.rejects(as(a).bid(1,{value:9}),reason("LowBid"));
  await assert.rejects(contract.finish(1),reason("WrongPhase"));
  await at(base-30n);
  await (await as(a).bid(1,{value:10})).wait();
  assert.equal((await contract.lots(1)).end,base);
  await assert.rejects(as(b).bid(1,{value:11}),reason("LowBid"));
  let end=base;
  for(let i=0;i<5;i++){
    await at(end-1n);
    await (await as(i%2?b:a).bid(1,{value:12+i*2})).wait();
    end=end+29n>base+120n?base+120n:end+29n;
    assert.equal((await contract.lots(1)).end,end);
  }
  assert.equal(end,base+120n);
  assert.equal(await contract.credit(a.address),10n+12n+16n);
  assert.equal(await contract.credit(b.address),14n+18n);
  await at(end);
  await assert.rejects(as(b).bid(1,{value:40}),reason("WrongPhase"));
  await (await as(b).finish(1)).wait();
  assert.equal(await contract.credit(seller.address),20n);
  await assert.rejects(contract.finish(1),reason("WrongPhase"));
  for(const user of [a,b,seller])await (await as(user).withdraw()).wait();
  await assert.rejects(as(a).withdraw(),reason("NoCredit"));
  assert.equal(await chain.ethers.provider.getBalance(address),0n);
});

