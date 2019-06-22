import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdirSync,mkdtempSync} from "node:fs";
import {launch} from "../src/http.ts";
test("HTTP boundaries, repeated bids, hidden state and restart",async()=>{
  mkdirSync(".runtime",{recursive:true});
  const path=mkdtempSync(".runtime/api-")+"/db.sqlite";
  let app=await launch(path,0);
  const post=async(route:string,payload:unknown,status=200,headers:Record<string,string>={})=>{
    const response=await fetch(app.url+route,{method:"POST",headers:{"Content-Type":"application/json","X-Auction":"local",...headers},
      body:typeof payload==="string"?payload:JSON.stringify(payload)});
    assert.equal(response.status,status);
    return await response.json() as any;
  };
  try{
    await post("/action",{},403,{Origin:"https://example.invalid"});
    await post("/action",{},403,{"X-Auction":""});
    await post("/action",{},415,{"Content-Type":"text/plain"});
    await post("/action","{",400);
    await post("/action","x".repeat(2200),413);
    await post("/action",{request:"lot-open-1",action:{kind:"open",mode:0,reserve:10}});
    const bid={request:"lot-bid-1",action:{kind:"bid",lot:1,actor:1,amount:12}};
    const [a,b]=await Promise.all([post("/action",bid),post("/action",bid)]);
    assert.deepEqual(a,b);
    await post("/action",{...bid,request:"lot-bid-2"},409);
    const before=await post("/state",{});
    assert.equal(before.balance,12);
    await app.close();
    app=await launch(path,0);
    assert.deepEqual(await post("/state",{}),before);
    await post("/action",{request:"lot-open-2",action:{kind:"open",mode:1,reserve:15}});
    await post("/action",{request:"lot-hide-1",action:{kind:"commit",lot:2,actor:2,amount:79}});
    const after=await post("/state",{});
    assert.equal(after.lots[0].price,0);
    assert.equal(after.lots[0].entries[1],"Committed");
    assert.ok(!JSON.stringify(after).includes('"salt"'));
  }finally{await app.close();}
});
