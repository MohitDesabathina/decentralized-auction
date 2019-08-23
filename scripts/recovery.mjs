import { fork } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { openLab } from "../src/lab.ts";

const grant={kind:"open",mode:0,reserve:10};
if(process.argv[2]){
  const path=process.argv[2];
  const worker=await openLab(path);
  await worker.write("register-111",grant);
  const db=new DatabaseSync(path);
  db.exec("BEGIN IMMEDIATE; UPDATE meta SET height=900");
  process.send("uncommitted");
  setInterval(()=>{},1000);
}else{
  mkdirSync(".runtime",{recursive:true});
  const path=mkdtempSync(".runtime/kill-")+"/state.sqlite";
  const worker=fork(fileURLToPath(import.meta.url),[path],{windowsHide:true});
  const exited=once(worker,"exit");
  try{
    const [marker]=await once(worker,"message",{signal:AbortSignal.timeout(45000)});
    assert.equal(marker,"uncommitted");
  }finally{
    worker.kill("SIGKILL");
    await exited;
  }
  const s=await openLab(path);
  try{
    assert.equal((await s.state()).lots.length,1);
    await s.write("register-111",grant);
    const lock=new DatabaseSync(path);
    try{
      lock.exec("BEGIN IMMEDIATE");
      await assert.rejects(s.write("register-222",{...grant,reserve:4}),/locked/);
      assert.equal((await s.state()).lots.length,1);
    }finally{lock.exec("ROLLBACK");lock.close();}
  }finally{await s.close();}
  const damaged=new DatabaseSync(path);
  damaged.exec("UPDATE journal SET body='{}'");
  damaged.close();
  await assert.rejects(openLab(path),/Invalid action or ledger/);
  console.log("PASS worker kill with uncommitted update, durable replay, lock and damaged journal rejection");
}
