'use strict'
const assert=require('node:assert/strict')
const N=require('./anemones'),R=require('./turnover'),P=require('./passage'),L=require('./lateral')
const I=require('./mirror'),D=require('./dialect')
const {create}=require('./personal-study.cjs'),{plant}=require('./thickets'),{batch}=require('./curiosity-study.cjs')
const seeds=Array.from({length:16},(_,i)=>'shoal-'+i),arms=Object.keys(D.modes)
const blank=()=>({n:0,known:0,held:[0,0],quick:[0,0],loss:{shortcut:0,neutral:0,pooled:0,local:0,swapped:0,body:0}})
function run(seed,arm){
 const w=plant(N.enable(create(seed),'faces'))
 R.cycle(w);L.enable(w);I.enable(w,'motion');D.enable(w,arm)
 const all=()=>w.basins.flatMap(p=>p.cells)
 const founders=all().filter(c=>!c.hunter),parents=new Set(founders.map(c=>c.id))
 const row={seed,arm,n:founders.length,quick:w.basins[0].anemones.fins.quick,
  visits:0,stings:0,births:0,alive:0,energy:0,self:0,prior:0,later:0,same:blank(),other:blank()}
 // Only the recorder has access to past chemistry. No data leaves it
 // for either the sensory stream or the motor path.
 const {finish}=R,{read}=D
 const history=new Map(w.basins.map(p=>[p,[]])),observer=new WeakMap()
 let key
 R.finish=(p,actions,N)=>{
  const h=history.get(p)
  h.push(p.anemones.sting.slice())
  key=h.length===3?h.shift():null
  if(p.anemones.follow)for(const c of p.cells)observer.set(c.anemone.context,c.anemone.fin.tail)
  finish(p,actions,N)
 }
 D.read=(ctx,mode,tail,held,k,age)=>{
  const value=read(ctx,mode,tail,held,k,age)
  if(held==null)return value
  assert(observer.has(ctx)&&tail!=null&&key)
  const stats=observer.get(ctx)===tail?row.same:row.other
  const {scores,n}=ctx.dialect.last,y=Number(key.includes(k))
  stats.n++;if(n)stats.known++
  stats[held?'held':'quick'][y]++
  for(const [name,v] of Object.entries({...scores,body:ctx.mirror.last.scores.motion.value}))
   stats.loss[name]+=(v-y)**2
  return value
 }
 try{
  for(let t=1;t<=900;t++){
   P.advance(w)
   for(const c of all())if(!c.age&&parents.has(c.parent))row.births++
  }
 }finally{R.finish=finish;D.read=read}
 const alive=new Set(all())
 for(const c of founders){
  const m=c.anemone.context.dialect
  row.visits+=c.anemone.visits;row.stings+=c.anemone.stings
  if(m)for(const key of ['self','prior','later'])row[key]+=m[key]
  if(alive.has(c)){row.alive++;row.energy+=c.e}
 }
 for(const s of [row.same,row.other])assert(s.n>0&&Object.values(s.loss).every(Number.isFinite))
 return row
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(...process.argv.slice(2))))
 else batch(seeds.flatMap(s=>arms.map(m=>[s,m])),__filename,7).then(rows=>console.log(JSON.stringify(rows)))
}
module.exports={run,seeds,arms}
