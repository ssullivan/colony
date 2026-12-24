'use strict'

const T=require('./temporal'),L=require('./skeptic-trial'),S=require('./skepticism')
const runs=[]
const changed=(a,b)=>Math.abs(a.turn-b.turn)>=.01||Math.abs(a.thrust-b.thrust)>=.01
for(const seed of L.seeds)for(const mute of [false,true]){
 const p=S.equip(L.founder(seed),'evolving')
 if(mute)p.mutePeers=true
 const ids=new Set(),counts={samples:0,exposed:0,responses:0,hungerResponses:0}
 let livingTicks=0
 while(p.cells.length&&p.t<14400){
  livingTicks+=p.cells.length
  T.step(p)
  if(!mute&&p.t%20===0)for(const c of p.cells){
   if(c.asleep)continue
   const r=T.probe(p,c)
   counts.samples++
   if(r.heard)counts.exposed++
   if(changed(r.current,r.quiet)){
    counts.responses++
    ids.add(c.id)
   }
   if(changed(r.full,r.hungry))counts.hungerResponses++
  }
 }
 const row={seed,mute,ticks:p.t,living:p.cells.length,births:p.serial-36,livingTicks,
  ...(mute?{}:{...counts,receivers:ids.size})}
 console.error(seed,mute,row.living,row.births,row.responses)
 runs.push(row)
}
console.log(JSON.stringify(runs,null,2))
