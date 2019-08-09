import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

mkdirSync(".runtime",{recursive:true});
async function run(label,args){
  const start=performance.now();
  const processHandle=spawn(process.execPath,args,{windowsHide:true,stdio:"inherit",
    env:{...process.env,NODE_COMPILE_CACHE:resolve(".runtime/compile-cache")}});
  const [code]=await once(processHandle,"exit");
  console.log(label,Math.round(performance.now()-start),"ms",code);
  if(code!==0)process.exitCode=1;
}
// These consume independent sources. The HTTP test does not load built browser assets.
await Promise.all([
  run("TypeScript",["node_modules/typescript/bin/tsc","--noEmit"]),
  run("React",["scripts/build.mjs"]),
  run("Hardhat",["node_modules/hardhat/dist/src/cli.js","test","--no-compile"])
]);
