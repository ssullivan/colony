'use strict'
// Independent observer. Count each witnessed performance once, even when
// a crowd sees it. Score the prediction before adding the current example.
const N=require('./anemones'),R=require('./turnover'),P=require('./passage')
const {create}=require('./personal-study.cjs'),{plant}=require('./thickets'),{batch}=require('./curiosity-study.cjs')
const L=require('./lateral')
const arms=['original','fixed','shared','adaptive']
const seeds=Array.from({length:16},(_,i)=>'brocade-'+i)
function tally(){
 return {events:0,recoils:0,falseAlarms:0,misses:0,repeats:0,loss:0,pooled:0,firstError:[0,0],firstMatch:[0,0]}
}
function observe(w,row){
 const seen=new Map(),pool=[{n:0,yes:0},{n:0,yes:0}]
 const {finish}=R,chemistry=new WeakMap()
 R.finish=(p,actions,N)=>{
  const tracked=p.anemones.tracks?.slice()??[]
  finish(p,actions,N)
  const unique=new Set()
  for(const tr of tracked){
   const c=p.cells.find(o=>o.id===tr.viewer),fish=p.cells.find(o=>o.id===tr.neighbor)
   if(!fish||!c||unique.has(fish.id)||!R.sight(p,c,fish,actions.get(c)))continue
   unique.add(fish.id)
   const bent=Number(fish.anemone.bend===1),harm=Number(chemistry.get(tr))
   if(!Number.isFinite(harm))throw Error("Missing closure")
   row.events++;row.recoils+=bent
   if(bent&&!harm)row.falseAlarms++
   if(!bent&&harm)row.misses++
   const group=pool[bent],key=fish.id*2+bent
   let a=seen.get(key)
   if(a){
    const common=(group.yes+(bent?.75:.25))/(1+group.n)
    const own=(a.yes+4*common)/(4+a.n)
    row.repeats++
    row.loss+=(harm-own)**2
    row.pooled+=(harm-common)**2
    if(a.n===1)row[a.first?'firstMatch':'firstError'][Number(harm===bent)]++
   }else{
    a={n:0,yes:0,first:bent===harm}
    seen.set(key,a)
   }
   for(const o of [a,group]){o.n++;o.yes+=harm}
  }
  // Tag only the external observation log with the chemistry at closure.
  for(const tr of p.anemones.tracks??[])chemistry.set(tr,p.anemones.sting.includes(tr.kind))
 }
 try{for(let i=0;i<900;i++)P.advance(w)}finally{R.finish=finish}
}
function run(seed,arm='original'){
 const w=plant(N.enable(create(seed),'faces'))
 R.cycle(w)
 if(arm!=='original')L.enable(w,arm)
 const founders=w.basins.flatMap(p=>p.cells).filter(c=>!c.hunter)
 const row={seed,arm,...tally(),n:founders.length,felt:0,paired:0,flinches:0,muted:0,
  visits:0,stings:0,known:0,checks:0,matches:0}
 observe(w,row)
 for(const c of founders){
  const m=c.anemone.context.sources
  row.visits+=c.anemone.visits;row.stings+=c.anemone.stings
  row.known+=m?.known??0;row.checks+=m?.pool.n??0;row.matches+=m?.pool.hits??0
  if(c.lateral)for(const k of ['felt','flinches','muted','paired'])row[k]+=c.lateral[k]
 }
 if(!Number.isFinite(row.loss+row.pooled)||!row.repeats)throw Error('Bad forecast')
 const survivors=w.basins.flatMap(p=>p.cells).filter(c=>!c.hunter&&c.age===900)
 row.alive=survivors.length
 row.energy=survivors.reduce((s,c)=>s+c.e,0)
 if(arm==='original'){
  const prev=require('./markings-results.json').find(o=>o.arm==='faces'&&o.seed===seed)
  if(prev&&(prev.alive!==row.alive||Math.abs(prev.energy-row.energy)>1e-6))throw Error('Baseline changed')
 }
 return row
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(...process.argv.slice(2))))
 else batch(arms.flatMap(arm=>seeds.map(seed=>[seed,arm])),__filename,7).then(rows=>console.log(JSON.stringify(rows)))
}
module.exports={run,seeds,arms}
