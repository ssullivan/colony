'use strict'
// Offline census. Compare equally visible events, with and without
// a coincident fast pulse in the observer. Truth stays in a WeakMap.
const R=require('./turnover'),N=require('./anemones'),P=require('./passage'),L=require('./lateral')
const {plant}=require('./thickets'),{create}=require('./personal-study.cjs'),{batch}=require('./curiosity-study.cjs')
const {seeds}=require('./temperament-study.cjs')
const assert=require('node:assert/strict')
function run(seed,mode='original'){
 const w=plant(N.enable(create(seed),'faces'))
 R.cycle(w);L.enable(w)
 const chem=new WeakMap(),{finish}=R
 // Rows are calm, recoil. Columns are no snap, weak snap, strong snap.
 const table=Array.from({length:2},()=>Array.from({length:3},()=>({n:0,harm:0,startle:0})))
 R.finish=(p,actions,N)=>{
  const old=p.anemones.tracks?.slice()??[]
  finish(p,actions,N)
  for(const t of old){
   const c=p.cells.find(v=>v.id===t.viewer),d=p.cells.find(v=>v.id===t.neighbor)
   if(!c||!d||!R.sight(p,c,d,actions.get(c)))continue
   const r=c.lateral.last
   const snap=r?.age===c.age-1&&r.band===1
   const cell=table[Number(d.anemone.bend===1)][!snap?0:r.amp<.375?1:2]
   assert(chem.has(t))
   cell.n++;cell.harm+=+chem.get(t);cell.startle+=Number(!!actions.get(d)?.startled)
  }
  for(const t of p.anemones.tracks??[])chem.set(t,p.anemones.sting.includes(t.kind))
 }
 try{for(let i=0;i<900;i++)P.advance(w)}finally{R.finish=finish}
 const founders=w.basins.flatMap(p=>p.cells).filter(c=>!c.hunter&&c.age===900)
 const base=require('./temperament-results.json').find(r=>r.seed===seed&&r.arm==='adaptive')
 if(mode==='original'){
  assert.equal(founders.length,base.alive)
  assert(Math.abs(founders.reduce((s,c)=>s+c.e,0)-base.energy)<1e-6)
 }
 return {seed,mode,table}
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(...process.argv.slice(2))))
 else batch(seeds.map(s=>[s]),__filename,6).then(rows=>console.log(JSON.stringify(rows)))
}
module.exports={run}
