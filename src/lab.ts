import {DatabaseSync} from "node:sqlite";
import {createHash,randomBytes} from "node:crypto";
import {deploy} from "./chain.ts";

export type Action=
  | {kind:"open",mode:number,reserve:number}
  | {kind:"advance",seconds:number}
  | {kind:"bid"|"commit",actor:number,lot:number,amount:number}
  | {kind:"reveal"|"reclaim",actor:number,lot:number}
  | {kind:"finish",lot:number}
  | {kind:"withdraw",actor:number};
type Event={action:Action,salt?:string};
type Receipt={kind:string,gas:number,time:number};
const epoch=4102444800;
function ensure(value:unknown):asserts value{
  if(!value)throw Error("Invalid action or ledger");
}
function range(n:number,min:number,max:number){
  ensure(Number.isSafeInteger(n) && n>=min && n<=max);
}
function validate(a:Action){
  ensure(a && typeof a==="object" && !Array.isArray(a));
  const fields=Object.keys(a).sort().join(",");
  if(a.kind==="open"){
    ensure(fields==="kind,mode,reserve");
    range(a.mode,0,1);range(a.reserve,1,100);
  }else if(a.kind==="advance"){
    ensure(fields==="kind,seconds");range(a.seconds,1,3600);
  }else if(a.kind==="withdraw"){
    ensure(fields==="actor,kind");range(a.actor,0,5);
  }else{
    range(a.lot,1,100000);
    if(a.kind==="finish")ensure(fields==="kind,lot");
    else{
      range(a.actor,1,5);
      if(a.kind==="bid" || a.kind==="commit"){
        ensure(fields==="actor,amount,kind,lot");
        range(a.amount,1,a.kind==="commit"?100:1000000);
      }else ensure((a.kind==="reveal" || a.kind==="reclaim") && fields==="actor,kind,lot");
    }
  }
}
const hash=(...args:string[])=>createHash("sha256").update(JSON.stringify(args)).digest("hex");

async function createSimulation(){
  const {chain,accounts,as,contract,address}=await deploy();
  const users=accounts.slice(0,6);
  const entries=new Map<string,{salt:string,amount:number,status:string}>();
  let time=0;
  async function execute({action:a,salt}:Event):Promise<Receipt>{
    validate(a);
    const next=time+(a.kind==="advance"?a.seconds:1);
    await chain.provider.request({method:"evm_setNextBlockTimestamp",params:[epoch+next]});
    if(a.kind==="advance"){
      await chain.provider.request({method:"evm_mine"});
      time=next;
      return {kind:a.kind,time,gas:0};
    }
    const opts={gasLimit:900000};
    const actor="actor" in a?a.actor:0;
    const signer=users[actor];
    const lab=as(signer);
    const key=("lot" in a?a.lot:0)+"-"+actor;
    const prior=entries.get(key);
    let tx;
    switch(a.kind){
      case "open":tx=await lab.open(a.mode,a.reserve,a.mode?0:1,120,a.mode?90:0,a.mode?100:0,opts);break;
      case "bid":tx=await lab.bid(a.lot,{...opts,value:a.amount});break;
      case "commit":{
        ensure(salt && /^0x[a-f0-9]{64}$/.test(salt));
        const digest=await lab.commitment(a.lot,signer.address,a.amount,salt);
        tx=await lab.commit(a.lot,digest,{...opts,value:100});
        entries.set(key,{salt,amount:a.amount,status:"Committed"});break;
      }
      case "reveal":
        ensure(prior);
        tx=await lab.reveal(a.lot,prior.amount,prior.salt,opts);
        prior.status="Revealed";break;
      case "reclaim":
        ensure(prior);
        tx=await lab.reclaim(a.lot,opts);
        prior.status="Reclaimed";break;
      case "finish":tx=await lab.finish(a.lot,opts);break;
      case "withdraw":tx=await lab.withdraw(opts);break;
    }
    const receipt=await tx.wait();
    ensure(receipt.status===1);
    time=next;
    return {kind:a.kind,time,gas:Number(receipt.gasUsed)};
  }
  async function state(){
    const lots=[];
    const count=Number(await contract.total());
    for(let i=count;i>=1;i--){
      const lot=await contract.lots(i);
      lots.push({id:i,mode:Number(lot.mode),reserve:Number(lot.reserve),
        end:Number(lot.end)-epoch,close:Number(lot.close)-epoch,cap:Number(lot.cap)-epoch,
        leader:users.findIndex(u=>u.address===lot.leader),price:Number(lot.price),settled:Boolean(lot.settled),
        entries:users.slice(1).map((_,j)=>entries.get(i+"-"+(j+1))?.status??"None")});
    }
    const credits=await Promise.all(users.map(async u=>Number(await contract.credit(u.address))));
    const balance=Number(await chain.ethers.provider.getBalance(address));
    const escrow=Number(await contract.escrow());
    ensure(balance===credits.reduce((a,b)=>a+b,escrow));
    return {time,lots,credits,escrow,balance};
  }
  return {execute,state,close:()=>chain.close()};
}

export async function openLab(path:string){
  const db=new DatabaseSync(path,{timeout:1500});
  let machine:Awaited<ReturnType<typeof createSimulation>>|undefined;
  let head="auction-1",height=0,broken=false;
  try{
    db.exec("PRAGMA synchronous=FULL; BEGIN IMMEDIATE");
    const id=db.prepare("PRAGMA application_id").get()!.application_id;
    const version=db.prepare("PRAGMA user_version").get()!.user_version;
    if(id===0 && version===0 && !db.prepare("SELECT 1 FROM sqlite_master").get()){
      db.exec(`CREATE TABLE journal(seq INTEGER PRIMARY KEY,request TEXT UNIQUE NOT NULL,
          body TEXT NOT NULL,result TEXT NOT NULL,digest TEXT NOT NULL) STRICT;
        CREATE TABLE meta(singleton INTEGER PRIMARY KEY CHECK(singleton=1),height INTEGER NOT NULL,head TEXT NOT NULL) STRICT;
        INSERT INTO meta VALUES(1,0,'auction-1');
        PRAGMA application_id=1096106824; PRAGMA user_version=1`);
    }else ensure(id===1096106824 && version===1);
    ensure(db.prepare("PRAGMA quick_check").get()!.quick_check==="ok");
    const meta=db.prepare("SELECT * FROM meta WHERE singleton=1");
    function fresh(){
      const row=meta.get();
      ensure(!broken && row?.head===head && row.height===height);
    }
    async function restore(){
      machine=await createSimulation();
      head="auction-1";height=0;
      for(const row of db.prepare("SELECT * FROM journal ORDER BY seq").iterate()){
        const {request,body,result,digest}=row as Record<string,string>;
        ensure(row.seq===height+1 && digest===hash(head,request,body,result));
        const receipt=await machine.execute(JSON.parse(body));
        ensure(JSON.stringify(receipt)===result);
        head=digest;height++;
      }
      fresh();
    }
    await restore();
    db.exec("COMMIT");
    let queue=Promise.resolve();
    function serial<T>(fn:()=>Promise<T>):Promise<T>{
      const next=queue.then(fn);
      queue=next.then(()=>{},()=>{});
      return next;
    }
    type Snapshot=Awaited<ReturnType<Awaited<ReturnType<typeof createSimulation>>["state"]>>;
    let last:{revision:string,snapshot:Snapshot}|undefined;
    return {
      state(){return serial(async()=>{
        fresh();
        if(!last||last.revision!==head){
          const snapshot=await machine!.state();
          fresh();
          last={revision:head,snapshot};
        }
        return structuredClone(last.snapshot);
      });},
      write(request:string,input:Action):Promise<Receipt>{
        const action=structuredClone(input);
        return serial(async()=>{
          ensure(typeof request==="string" && /^[A-Za-z0-9_-]{8,80}$/.test(request));
          validate(action);
          db.exec("BEGIN IMMEDIATE");
          let touched=false;
          try{
            fresh();
            const old=db.prepare("SELECT body,result FROM journal WHERE request=?").get(request);
            if(old){
              ensure(JSON.stringify(JSON.parse(String(old.body)).action)===JSON.stringify(action));
              db.exec("COMMIT");
              return JSON.parse(String(old.result)) as Receipt;
            }
            const event:Event={action};
            if(action.kind==="commit")event.salt="0x"+randomBytes(32).toString("hex");
            const body=JSON.stringify(event);
            touched=true;
            const receipt=await machine!.execute(event);
            const result=JSON.stringify(receipt);
            const digest=hash(head,request,body,result);
            db.prepare("INSERT INTO journal VALUES(?,?,?,?,?)").run(height+1,request,body,result,digest);
            db.prepare("UPDATE meta SET height=?,head=? WHERE singleton=1").run(height+1,digest);
            db.exec("COMMIT");
            head=digest;height++;
            return receipt;
          }catch(error){
            if(db.isTransaction)db.exec("ROLLBACK");
            if(touched){
              try{await machine!.close();await restore();}
              catch(failure){broken=true;throw failure;}
            }
            throw error;
          }
        });
      },
      close(){return serial(async()=>{broken=true;db.close();await machine!.close();});}
    };
  }catch(error){
    if(db.isTransaction)db.exec("ROLLBACK");
    db.close();
    if(machine)await (machine as Awaited<ReturnType<typeof createSimulation>>).close();
    throw error;
  }
}
