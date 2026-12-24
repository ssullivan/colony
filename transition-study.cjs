'use strict'
// Short paired assay. Only the examiner can identify which gut packet
// came from a captured grazer. Stop before selecting for later outcomes.
const assert=require('node:assert/strict')
const {setup}=require('./longevity-study.cjs'),P=require('./passage'),F=require('./food-web'),D=require('./digestion')
function run(seed,mode){
 assert(['hunt','fry','overlap','neutral','pods'].includes(mode))
 const w=F.enable(setup(seed,'long'),{nursery:mode!=='hunt',pods:mode==='pods',flexible:false})
 if(mode==='overlap')for(const p of w.basins)p.web.overlap=true
 const fish=new Map(),caught=new WeakSet()
 const all=()=>w.basins.flatMap(b=>b.cells)
 for(const c of all())if(c.hunter)fish.set(c,{id:c.id,small:0,late:0,harm:0,last:null,first:null,absorbed:null,reserve:null,death:null})
 assert.equal(fish.size,15)
 const {tick,swallow}=D
 let grazerIntake=0,grazerTicks=0,worst=0
 D.swallow=(p,c,a,k,value)=>{
  // Diagnostic only. After the choice has been made, the marked meal
  // still occupies a stomach slot and its gross mass all becomes waste.
  const neutralized=mode==='neutral'&&c.hunter&&k===0&&value<0
  swallow(p,c,a,k,neutralized?0:value)
  const r=fish.get(c)
  if(!r)return
  if(k===4){
   r.first??=p.t
   caught.add(c.gut.packets.at(-1))
  }else{
   assert.equal(k,0)
   assert(c.age<180&&mode!=='hunt'||c.age<280&&mode==='overlap')
   r.small++;r.last=p.t
   if(c.age>=180)r.late++
   if(value<0)r.harm++
  }
 }
 D.tick=(p,c)=>{
  const before=c.e
  tick(p,c)
  if(!c.hunter){grazerIntake+=c.e-before;grazerTicks++}
  const r=fish.get(c)
  if(r?.first&&!r.absorbed&&c.gut.packets.some(q=>caught.has(q)&&q.steps===1&&q.value>0))r.absorbed=p.t
 }
 const history=[]
 try{
  for(let t=1;t<=500;t++){
   P.advance(w)
   const current=new Set(all())
   for(const [c,r] of fish){
    if(!current.has(c))r.death??=t
    else if(t===180)r.reserve=c.e
   }
   if(!(t%250)){
    const h=[...current].filter(c=>c.hunter).length
    history.push([current.size-h,h])
   }
   for(const p of w.basins)worst=Math.max(worst,Math.abs(F.audit(p).error))
  }
  assert(worst<1e-5)
  return {mode,seed,end:500,history,grazerIntake,grazerTicks,worst,founders:[...fish.values()]}
 }finally{D.tick=tick;D.swallow=swallow}
}
if(require.main===module){
 const modes=process.argv[3]==='diagnostic'?['neutral','pods']:['hunt','fry','overlap']
 console.log(JSON.stringify(modes.map(mode=>run(process.argv[2],mode))))
}
module.exports={run}
