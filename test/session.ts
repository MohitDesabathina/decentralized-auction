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
