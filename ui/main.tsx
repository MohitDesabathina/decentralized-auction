import {createRoot} from "react-dom/client";
import {useEffect,useState} from "react";
import type {Action,openLab} from "../src/lab.ts";
import {atRisk,phaseAt,tasks} from "../src/deadlines.ts";
type Snapshot=Awaited<ReturnType<Awaited<ReturnType<typeof openLab>>["state"]>>;
const name=(i:number)=>i===0?"Seller":i<0?"No bids":"Bidder "+String.fromCharCode(64+i);
const key="auction.pending";
async function post(route:string,body="{}"){
  const res=await fetch(route,{method:"POST",headers:{"Content-Type":"application/json","X-Auction":"local"},body,
    signal:AbortSignal.timeout(30000)});
  if(res.status>=500)throw Error();
  return res.json();
}
function Lab(){
  const [snap,setSnap]=useState<Snapshot>();
  const [selected,setSelected]=useState(0);
  const [actor,setActor]=useState(1);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("Connecting to the local chain…");
  const [retry,setRetry]=useState(()=>sessionStorage.getItem(key)||"");
  const [mode,setMode]=useState(0);
  const [jump,setJump]=useState(0);
  async function refresh(){
    const state=await post("/state");
    if(!Array.isArray(state.lots))throw Error();
    setSnap(state);
    return state as Snapshot;
  }
  useEffect(()=>{refresh().then(()=>setNotice("")).catch(()=>setNotice("Cannot load ledger. Reload to retry."));},[]);
  async function send(action?:Action){
    if(busy)return;
    setJump(0);
    setBusy(true);
    const body=action?JSON.stringify({action,request:crypto.randomUUID()}):retry;
    try{
      sessionStorage.setItem(key,body);
      setNotice("Applying action…");
      const r=await post("/action",body);
      const state=await refresh();
      if(r.kind==="open")setSelected(state.lots[0].id);
      sessionStorage.removeItem(key);
      setRetry("");
      setNotice(r.error??(r.gas?"Confirmed · "+r.gas.toLocaleString()+" gas":"Simulation clock updated"));
    }catch{
      setNotice("Outcome unknown. Recheck the same request before continuing.");
      setRetry(body);
    }finally{setBusy(false);}
  }
  const lot=snap?.lots.find(l=>l.id===selected)??snap?.lots[0];
  const phase=lot&&snap?phaseAt(lot,snap.time):"";
  const queue=snap?tasks(snap.lots,snap.time):[];
  const missed=snap&&jump?atRisk(snap.lots,snap.time,jump):[];
  const entry=lot?.entries[actor-1];
  const minimum=lot?.mode?1:lot?.price?lot.price+1:lot?.reserve??1;
  return <>
    <header><strong>Gavel<span>.</span></strong><span>Local auction lab · Simulated wei</span></header>
    <main>
      <div className="top"><div><div className="over">HARDHAT / 31337</div><h1>Auction room</h1></div>
        <div className="clock">Simulation time <b>{snap?.time??0} s</b></div></div>
      <p>Each transaction advances one second. Use the clock controls to move between phases.</p>
      <div role="status">{notice}</div>
      {retry&&<button onClick={()=>send()} disabled={busy}>Retry same action</button>}
      {snap&&<fieldset disabled={busy||!!retry}>
        <div className="metrics">
          <div><span>Contract balance</span><strong>{snap.balance}</strong></div>
          <div><span>In escrow</span><strong>{snap.escrow}</strong></div>
          <div><span>Ready to withdraw</span><strong>{snap.balance-snap.escrow}</strong></div>
        </div>
        <div className="layout">
        <div>
          <article><h2>New auction</h2>
            <form id="open" onSubmit={e=>{
              e.preventDefault();
              void send({kind:"open",mode,reserve:Number(new FormData(e.currentTarget).get("reserve"))});
            }}>
              <label>Format<select value={mode} onChange={e=>setMode(Number(e.target.value))}>
                <option value="0">English</option><option value="1">Sealed bid</option></select></label>
              <label>Reserve in wei<input name="reserve" type="number" required min="1" max="100" defaultValue="10"/></label>
              <small>{mode?"120 s to commit, 90 s to reveal. Deposit 100 wei.":"120 s to bid. Minimum increase 1 wei. Late bids extend the clock."}</small>
              <button>Open auction</button>
            </form>
          </article>
          <article><h2>Clock controls</h2>
            <div className="buttons">{[10,30,120].map(seconds=><button className="plain" key={seconds}
              onClick={()=>atRisk(snap.lots,snap.time,seconds).length
                ?setJump(seconds):send({kind:"advance",seconds})}>+{seconds}s</button>)}</div>
            <small>Time changes affect every open auction.</small>
            {missed.length>0&&<div className="risk" role="alert">
              <b>+{jump}s would leave too little time to reveal every bid.</b>
              <p>At risk in deadline order {missed.map(t=>"Lot "+t.id+" / "+name(t.actor)).join(", ")}.
                Missed bids cannot win. Reclaim the deposit after settlement.</p>
              <button onClick={()=>setJump(0)}>Keep current time</button>
              <button className="plain" onClick={()=>send({kind:"advance",seconds:jump})}>Advance anyway</button>
            </div>}
          </article>
          {!!queue.length&&<article className="deadlines"><h2>Across all lots</h2>
            <small>Each action uses one second. Review reveals before other actions.</small>
            {queue.map(t=><button className="plain task" key={t.id+"-"+t.actor} onClick={()=>{
              setJump(0);setSelected(t.id);if(t.actor)setActor(t.actor);
              requestAnimationFrame(()=>document.getElementById("lot-picker")?.focus());
            }}>
              Lot {t.id}{t.actor?" · "+name(t.actor):""}
              <small>{t.phase==="Settled"?"Reclaim deposit":t.phase==="Ready to settle"?"Settle auction":
                t.untilReveal?"Reveal opens after +"+t.untilReveal+"s":"Reveal now · "+t.slots+" slots left"}</small>
            </button>)}
          </article>}
        </div>
        <article className="live">
          {!lot?<><h2>No auctions yet</h2><p>Open an auction to place a synthetic bid.</p></>:<>
            <label>Current lot<select id="lot-picker" value={lot.id} onChange={e=>setSelected(Number(e.target.value))}>
              {snap.lots.map(l=><option key={l.id} value={l.id}>Lot {l.id} · {l.mode?"Sealed bid":"English"}{l.settled?" · Settled":""}</option>)}
            </select></label>
            <div className="top"><h2>Lot {lot.id}</h2><span className="pill">{phase}</span></div>
            <div className="price">{lot.price} <span>wei</span></div>
            <p>{lot.settled?"Winner":"Leading"} · {name(lot.leader)}</p>
            <dl><div><dt>Reserve</dt><dd>{lot.reserve} wei</dd></div>
              <div><dt>{lot.mode?"Commit ends":"Bidding ends"}</dt><dd>{lot.end} s</dd></div>
              <div><dt>{lot.mode?"Reveal ends":"Extension cap"}</dt><dd>{lot.mode?lot.close:lot.cap} s</dd></div>
            </dl>
            <label>Act as<select id="actor" value={actor} onChange={e=>setActor(Number(e.target.value))}>
              {lot.entries.map((_,i)=><option key={i} value={i+1}>{name(i+1)}</option>)}</select></label>
            {!!lot.mode&&<small>Bid status · {entry}</small>}
            {(phase==="Bidding"||phase==="Commit")&&(!lot.mode||entry==="None")&&
              <form id="offer" key={lot.id+"-"+actor+"-"+snap.time} onSubmit={e=>{
                e.preventDefault();
                void send({kind:lot.mode?"commit":"bid",actor,lot:lot.id,amount:Number(new FormData(e.currentTarget).get("amount"))});
              }}>
                <label>{lot.mode?"Concealed amount":"Bid in wei"}<input type="number" name="amount" required min={minimum}
                  max={lot.mode?100:1000000} defaultValue={lot.mode?lot.reserve:minimum}/></label>
                <button>{lot.mode?"Commit 100 wei":"Place bid"}</button>
              </form>}
            {phase==="Reveal"&&entry==="Committed"&&<button onClick={()=>send({kind:"reveal",lot:lot.id,actor})}>Reveal bid</button>}
            {phase==="Ready to settle"&&<button onClick={()=>send({kind:"finish",lot:lot.id})}>Settle auction</button>}
            {lot.settled&&entry==="Committed"&&<button onClick={()=>send({kind:"reclaim",lot:lot.id,actor})}>Reclaim deposit</button>}
            <small>Phase reflects the next transaction. All accounts are local test identities.</small>
          </>}
        </article>
        <article><h2>Withdrawals</h2><p>Collect available credit for each account.</p>
          {snap.credits.map((amount,i)=><div className="credit" key={i}>
            <div>{name(i)}<strong>{amount} wei</strong></div>
            <button className="plain" disabled={!amount} aria-label={"Withdraw for "+name(i)} onClick={()=>send({kind:"withdraw",actor:i})}>Withdraw</button>
          </div>)}
        </article>
        </div>
      </fieldset>}
    </main>
  </>;
}
createRoot(document.getElementById("app")!).render(<Lab/>);
