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

test("sealed amount binding, earlier commitment tie, missing and below reserve claims",async t=>{
  const {chain,accounts,contract,as,address}=await deploy();
  t.after(()=>chain.close());
  const [seller,a,b,c,d]=accounts;
  await (await contract.open(1,10,0,80,60,50)).wait();
  const lot=await contract.lots(1);
  const salt=id("public test fixture");
  for(const user of [a,b,c,d]){
    const amount=user===d?7:25;
    const digest=await contract.commitment(1,user.address,amount,salt);
    const encoded=encodeParameters(["uint256","address","uint256","address","uint256","bytes32"],
      [31337,address,1,user.address,amount,salt]);
    assert.equal(keccak256(encoded),digest);
    await assert.rejects(as(user).commit(1,digest,{value:49}),reason("InvalidCommit"));
    await (await as(user).commit(1,digest,{value:50})).wait();
    await assert.rejects(as(user).commit(1,digest,{value:50}),reason("InvalidCommit"));
  }
  assert.equal((await contract.lots(1)).leader,ZeroAddress);
  await assert.rejects(as(a).reveal(1,25,salt),reason("WrongPhase"));
  await chain.provider.request({method:"evm_setNextBlockTimestamp",params:[Number(lot.end)]});
  await (await as(b).reveal(1,25,salt)).wait();
  await assert.rejects(as(a).reveal(1,24,salt),reason("InvalidReveal"));
  await (await as(a).reveal(1,25,salt)).wait();
  await assert.rejects(as(a).reveal(1,25,salt),reason("InvalidReveal"));
  await (await as(d).reveal(1,7,salt)).wait();
  assert.equal((await contract.lots(1)).leader,a.address);
  await assert.rejects(as(c).reclaim(1),reason("WrongPhase"));
  await chain.provider.request({method:"evm_setNextBlockTimestamp",params:[Number(lot.close)]});
  await assert.rejects(as(c).reveal(1,25,salt),reason("WrongPhase"));
  await (await contract.finish(1)).wait();
  await (await as(c).reclaim(1)).wait();
  await assert.rejects(as(c).reclaim(1),reason("InvalidClaim"));
  for(const [i,user] of [seller,a,b,c,d].entries())
    assert.equal(await contract.credit(user.address),[25n,25n,50n,50n,50n][i]);
  assert.equal(await contract.escrow(),0n);
  assert.equal(await contract.payableTotal(),200n);
});
