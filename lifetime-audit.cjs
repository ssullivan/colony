'use strict'

// Observer only. Mark packets outside the fish, then credit an opportunity
// only when absorption actually starts. No changes to inputs or actions.
const D=require('./digestion'),R=require('./regions'),T=require('./passage')
const L=require('./ledges'),W=require('./waters'),M=require('./tasting'),F=require('./fanout'),O=require('./orchards')
const {create}=require('./foresight-study.cjs')
function audit(seed,version,ticks){
 if(!['v35','v36'].includes(version))throw Error('Use v35 or v36')
 const w=L.enable(W.enable(M.enable(F.enable(create(seed,'replay')))))
 if(version==='v36')O.enable(w)
 const fish=new Map(),packets=new WeakMap()
 function add(c,born){
  if(!c.hunter&&!fish.has(c))fish.set(c,{born,bites:0,reactions:0,repeats:0,twice:0,alone:0,clean:0,seen:{}})
 }
 const {swallow,tick}=D
 D.swallow=(p,c,a,k,v)=>{
  swallow(p,c,a,k,v)
  if(c.hunter||k>=3)return
  const f=fish.get(c),zone=R.zone(c),key=(k+R.sites[zone][5])%3+'-'+p.regions[zone].state
  f.bites++
  const count=(f.seen[key]||[]).filter(t=>t<p.t).length
  f.repeats+=+(count>0);f.twice+=+(count>1)
  packets.set(c.gut.packets.at(-1),{key,trace:c.palate.traces.at(-1)})
 }
 D.tick=(p,c)=>{
  if(c.hunter)return tick(p,c)
  const eligible=c.palate.traces.filter(r=>r.age<D.lifetime&&r.left>.02)
  tick(p,c)
  const f=fish.get(c),arrivals=c.gut.packets.filter(q=>q.steps===1)
  for(const q of arrivals){
   const tag=packets.get(q)
   if(!tag)continue
   const times=f.seen[tag.key]??=[]
   times.push(p.t)
   if(arrivals.length===1&&eligible.length===1&&eligible[0]===tag.trace&&Math.round(8*Math.tanh(q.value/18))!==0)f.clean++
   f.reactions++;f.alone+=+(arrivals.length===1)
  }
 }
 try{
  for(let t=1;t<=ticks;t++){
   for(const b of w.basins)for(const c of b.cells)add(c,t-1)
   T.advance(w)
   const alive=new Set(w.basins.flatMap(b=>b.cells))
   for(const [c,f] of fish)if(!f.death&&!alive.has(c))f.death=t
  }
 }finally{D.swallow=swallow;D.tick=tick}
 const lives=[...fish.values()]
 function stats(rows){
  const sum=k=>rows.reduce((n,f)=>n+f[k],0)
  const sorted=rows.map(f=>f.reactions).sort((a,b)=>a-b),n=rows.length
  return {n,median:n?(sorted[n>>1]+sorted[(n-1)>>1])/2:null,zero:sorted.filter(v=>!v).length,
   bites:sum('bites'),reactions:sum('reactions'),alone:sum('alone'),clean:sum('clean'),repeats:sum('repeats'),twice:sum('twice')}
 }
 return {seed,version,ticks,all:stats(lives),deaths:stats(lives.filter(f=>f.death)),
  survivors:stats(lives.filter(f=>!f.death)),founders:stats(lives.filter(f=>!f.born))}
}
if(require.main===module)console.log(JSON.stringify(audit(process.argv[2]||'ebb-audit',process.argv[3]||'v36',+(process.argv[4]||3000))))
module.exports={audit}
