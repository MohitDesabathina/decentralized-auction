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

test("seeded model checks conservation after every mined action",async t=>{
  const {chain,accounts,as,address,contract}=await deploy();
  t.after(()=>chain.close());
  const seed=201905;
  let state=seed;
  function rand(limit:number){
    state=(Math.imul(1664525,state)+1013904223)>>>0;
    return Math.floor(state/4294967296*limit);
  }
  const history:{method:string,gas:number,ms:number,lot:number}[]=[];
  const users=accounts.slice(0,6);
  const credits=users.map(()=>0);
  let held=0;
  for(let lot=1;lot<=10;lot++){
    async function step(method:string,tx:()=>Promise<any>){
      const start=performance.now();
      const receipt=await (await tx()).wait();
      history.push({lot,method,gas:Number(receipt.gasUsed),ms:performance.now()-start});
      const payable=credits.reduce((a,b)=>a+b,0);
      const [balance,escrow,owed,...actual]=await Promise.all([
        chain.ethers.provider.getBalance(address),contract.escrow(),contract.payableTotal(),
        ...users.map(user=>contract.credit(user.address))]);
      assert.equal(balance,BigInt(held+payable));
      assert.equal(escrow,BigInt(held));
      assert.equal(owed,BigInt(payable));
      assert.deepEqual(actual,credits.map(BigInt));
    }
    let winner=0,price=0;
    const sealed=lot%2===0;
    await step("open",()=>contract.open(sealed?1:0,10,sealed?0:1,900,sealed?300:0,sealed?80:0));
    if(!sealed){
      for(let i=0;i<12;i++){
        const bidder=1+rand(5),amount=(price||9)+1+rand(8);
        credits[winner]+=price;
        held=amount;
        price=amount;
        winner=bidder;
        await step("bid",()=>as(users[bidder]).bid(lot,{value:amount}));
        if(rand(3)===0 && credits[bidder]>0){
          credits[bidder]=0;
          await step("withdraw",()=>as(users[bidder]).withdraw());
        }
      }
    }else{
      const entries=[];
      for(let i=1;i<=5;i++){
        const amount=rand(81);
        const salt=id("fixture-"+lot+"-"+i);
        const digest=await contract.commitment(lot,users[i].address,amount,salt);
        held+=80;
        await step("commit",()=>as(users[i]).commit(lot,digest,{value:80}));
        entries.push({i,amount,salt});
      }
      await chain.provider.request({method:"evm_increaseTime",params:[900]});
      while(entries.length>1){
        const {i,amount,salt}=entries.splice(rand(entries.length),1)[0];
        if(amount>=10 && (amount>price || (amount===price && i<winner))){
          credits[winner]+=price;
          held-=price;
          price=amount;
          winner=i;
        }
        const refund=winner===i?80-amount:80;
        held-=refund;
        credits[i]+=refund;
        await step("reveal",()=>as(users[i]).reveal(lot,amount,salt));
      }
      const missing=entries[0].i;
      await chain.provider.request({method:"evm_increaseTime",params:[300]});
      credits[0]+=price;
      held-=price;
      await step("finish",()=>contract.finish(lot));
      credits[missing]+=80;
      held-=80;
      await step("reclaim",()=>as(users[missing]).reclaim(lot));
    }
    if(!sealed){
      await chain.provider.request({method:"evm_increaseTime",params:[1100]});
      credits[0]+=price;
      held-=price;
      await step("finish",()=>contract.finish(lot));
    }
    const result=await contract.lots(lot);
    assert.equal(result.price,BigInt(price));
    assert.equal(result.leader,winner?users[winner].address:ZeroAddress);
    for(const [i,user] of users.entries())if(credits[i]){
      credits[i]=0;
      await step("withdraw",()=>as(user).withdraw());
    }
    assert.equal(await chain.ethers.provider.getBalance(address),0n);
  }
  mkdirSync(".runtime",{recursive:true});
  const folder=mkdtempSync(".runtime/gas-");
  const summary=Object.fromEntries([...new Set(history.map(r=>r.method))].map(method=>{
    const rows=history.filter(r=>r.method===method);
    const ms=rows.map(r=>r.ms).sort((a,b)=>a-b);
    const gas=rows.map(r=>r.gas).sort((a,b)=>a-b);
    const pct=(n:number)=>ms[Math.ceil(ms.length*n/100)-1];
    return [method,{count:rows.length,minGas:gas[0],maxGas:gas.at(-1),p50:pct(50),p95:pct(95),p99:pct(99)}];
  }));
  writeFileSync(folder+"/observations.json",JSON.stringify({utc:new Date().toISOString(),seed,cpu:cpus()[0].model,
    memory:totalmem(),os:release(),node:process.version,summary,history},null,2)+"\n");
  console.log(history.length,"balanced transitions",folder);
});
