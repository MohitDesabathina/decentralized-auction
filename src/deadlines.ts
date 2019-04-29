/** All times refer to the next mined transaction, not wall time. */
type Lot={id:number,mode:number,settled:boolean,end:number,close:number,entries:string[]};

export function phaseAt(lot:Lot,time:number){
  if(lot.settled)return "Settled";
  if(time+1>=lot.close)return "Ready to settle";
  if(time+1>=lot.end)return "Reveal";
  return lot.mode?"Commit":"Bidding";
}

export function tasks(lots:Lot[],time:number){
  return lots.flatMap(lot=>{
    const phase=phaseAt(lot,time);
    const awaiting=lot.entries.flatMap((entry,i)=>entry==="Committed"?[i+1]:[]);
    const actors=phase==="Ready to settle"?[0]:lot.mode?awaiting:[];
    return actors.map(actor=>({
      id:lot.id,actor,phase,deadline:lot.close,
      slots:Math.max(0,lot.close-Math.max(time+1,lot.end)),
      untilReveal:Math.max(0,lot.end-time-1)
    }));
  }).sort((a,b)=>Number(!a.slots)-Number(!b.slots)||a.deadline-b.deadline||a.id-b.id||a.actor-b.actor);
}

/** Earliest deadline first. Crossing a close makes the bid permanently ineligible.
 * Also flag when fewer transaction slots remain than pending reveals. */
export function atRisk(lots:Lot[],time:number,jump:number){
  const pending=tasks(lots,time).filter(t=>t.slots>0);
  let slot=time+jump+1;
  return pending.filter(t=>{
    slot=Math.max(slot,time+1+t.untilReveal);
    if(slot>=t.deadline)return true;
    slot++;
    return false;
  });
}
