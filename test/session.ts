import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdirSync,mkdtempSync,readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {openLab} from "../src/lab.ts";
import {atRisk,phaseAt,tasks} from "../src/deadlines.ts";

test("clock jumps protect next-transaction boundaries across lots",()=>{
  const lot={id:1,mode:1,end:121,close:211,settled:false,entries:["Committed","None","Committed"]};
  assert.equal(phaseAt(lot,119),"Commit");
  assert.equal(phaseAt(lot,120),"Reveal");
  assert.equal(phaseAt(lot,210),"Ready to settle");
  assert.equal(atRisk([lot],90,118).length,0);
  assert.deepEqual(atRisk([lot],90,119).map(t=>t.actor),[3]);
  assert.equal(atRisk([lot],90,120).length,2);
  const other={...lot,id:2,close:212,end:122};
  assert.equal(atRisk([other,lot],90,118).length,1);
  assert.deepEqual(tasks([{...lot,settled:true}],220).map(t=>t.actor),[1,3]);
  assert.equal(tasks([{...lot,entries:["Revealed","Reclaimed"]}],130).length,0);
});

function path(){
  mkdirSync(".runtime",{recursive:true});
  return mkdtempSync(".runtime/session-")+"/lab.sqlite";
}
test("concealed bid survives restart and replay does not repeat payments",async()=>{
  const file=path();
  let lab=await openLab(file);
  try{
    await lab.write("open-0001",{kind:"open",mode:1,reserve:10});
    const commit={kind:"commit",lot:1,actor:1,amount:37} as const;
    const first=await lab.write("commit-01",commit);
    const saved=await lab.state();
    const copy=await lab.state();
    copy.lots[0].entries[0]="Revealed";
    assert.deepEqual(await lab.state(),saved);
    assert.equal(saved.lots[0].price,0);
    assert.equal(saved.lots[0].entries[0],"Committed");
    assert.equal(saved.escrow,100);
    assert.equal(JSON.stringify(saved).includes('"salt"'),false);
    await lab.close();
    lab=await openLab(file);
    assert.deepEqual(await lab.state(),saved);
    assert.deepEqual(await lab.write("commit-01",commit),first);
    await assert.rejects(lab.write("commit-01",{...commit,amount:31}));
    await assert.rejects(lab.write("early-001",{kind:"reveal",lot:1,actor:1}));
    assert.deepEqual(await lab.state(),saved);
    await lab.write("advance-1",{kind:"advance",seconds:120});
    await lab.write("reveal-01",{kind:"reveal",lot:1,actor:1});
    await lab.write("advance-2",{kind:"advance",seconds:90});
    await lab.write("finish-01",{kind:"finish",lot:1});
    await lab.write("seller-01",{kind:"withdraw",actor:0});
    await lab.close();
    lab=await openLab(file);
    const end=await lab.state();
    assert.equal(end.lots[0].price,37);
    assert.equal(end.lots[0].settled,true);
    assert.equal(end.credits[0],0);
    assert.equal(end.credits[1],63);
    assert.equal(end.balance,63);
  }finally{await lab.close();}
});

test("failed persistence and malformed commands leave the simulation unchanged",async()=>{
  const file=path();
  const lab=await openLab(file);
  const db=new DatabaseSync(file);
  try{
    const before=await lab.state();
    await assert.rejects(lab.write("malformed",{kind:"advance",seconds:-1}));
    await assert.rejects(lab.write("bad-actor",{kind:"withdraw",actor:99}));
    db.exec("CREATE TRIGGER fault BEFORE INSERT ON journal BEGIN SELECT RAISE(ABORT,'injected'); END");
    await assert.rejects(lab.write("new-lot-1",{kind:"open",mode:0,reserve:5}),/injected/);
    assert.deepEqual(await lab.state(),before);
  }finally{db.close();await lab.close();}
  const foreign=path();
  const bad=new DatabaseSync(foreign);
  bad.exec("CREATE TABLE unrelated(item TEXT)");
  bad.close();
  const bytes=readFileSync(foreign);
  await assert.rejects(openLab(foreign));
  assert.deepEqual(readFileSync(foreign),bytes);
});
