'use strict'
const assert=require('node:assert/strict')
const N=require('./anemones'),P=require('./passage'),S=require('./patience'),Q=require('./inquiry')
const {sea}=require('./inquiry-study.cjs'),{batch}=require('./curiosity-study.cjs')
const seeds=Array.from({length:16},(_,i)=>'crown-'+i),arms=['direct','test','innate','shift','learn']
function run(seed,arm){
 const w=sea(seed,'tap'),all=()=>w.basins.flatMap(p=>p.cells)
 S.enable(w,arm)
 const founders=new Set(all().filter(c=>!c.hunter)),parents=new Map([...founders].map(c=>[c.id,c]))
 const score={seed,arm,n:founders.size,visits:0,stings:0,taps:0,tapStings:0,fullStings:0,alive:0,reserves:0,
  births:0,ache:0,seen:0,choices:0,tests:0,changed:0,waits:0,won:0,lost:0,loss:0,baseline:0,
  same:0,rival:0,quiet:0,repeat:0,first:0,switchTest:0,switchEat:0,founderGene:0,childGene:0,examples:[]}
 // Only this observer can recognize the actual colony. Credit the first
 // full contact on it within 32 ticks, cancelling the trace on a new tap.
 const trace=new WeakMap(),handled=new WeakMap()
 const {contact}=N
 N.contact=(p,c,a)=>{
  const b=c.anemone,old=b.visits,m=b.context.patience,choices=m?.choices??0
  contact(p,c,a)
  if(b.visits===old)return
  const o=p.anemones.beds.find(o=>(o.shut===p.t+120||o.fold===p.t)&&handled.get(o)!==p.t&&
   (o.x-c.x)**2+(o.y-c.y)**2+(o.z-c.z)**2<=169)
  assert(o)
  handled.set(o,p.t)
  const previous=trace.get(o),tap=o.fold===p.t,harm=p.anemones.sting.includes(o.kind)
  if(previous&&!tap&&p.t-previous.t<=S.span){
   if(previous.c===c){
    if(previous.harm)score.repeat++
    else if(!harm)score.same++
   }else if(!previous.harm&&!harm)score.rival++
  }
  trace.delete(o)
  if(!founders.has(c))return
  if(tap){
   trace.set(o,{t:p.t,c,harm})
   if(!harm)score.quiet++
  }
  const next=b.context.patience
  if((next?.choices??0)>choices){
   const v=next.last
   if(choices===0)score.first++
   if(v.tap!==v.inherited){
    score[v.tap?'switchTest':'switchEat']++
    if(score.examples.length<4)score.examples.push({id:c.id,...v})
   }
  }
 }
 try{
  for(let t=1;t<=900;t++){
   P.advance(w)
   for(const c of all())if(!c.age&&parents.has(c.parent)){
    score.births++;score.childGene+=c.anemone.fin.patience
    assert(!c.anemone.context.patience)
    assert(Math.abs(parents.get(c.parent).anemone.fin.patience-c.anemone.fin.patience)<=.14)
   }
  }
 }finally{N.contact=contact}
 const alive=new Set(all())
 for(const c of founders){
  const a=c.anemone,m=a.context.patience
  for(const key of ['visits','stings','taps','tapStings'])score[key]+=a[key]??0
  for(const key of ['seen','choices','tests','changed','waits','won','lost','loss','baseline'])score[key]+=m?.[key]??0
  score.ache+=c.pain.exposure;score.founderGene+=a.fin.patience
  if(alive.has(c)){score.alive++;score.reserves+=c.e}
 }
 score.fullStings=score.stings-score.tapStings
 score.direct=10*(score.visits-score.taps-2*score.fullStings)-Q.fee*score.taps
 assert.equal(score.quiet,score.taps-score.tapStings)
 assert.equal(score.switchTest+score.switchEat,score.changed)
 assert(score.same+score.rival<=score.quiet&&score.repeat<=score.tapStings)
 if(arm==='direct')assert.equal(score.tests,0)
 if(arm==='test')assert.equal(score.tests,score.choices)
 if(arm==='innate')assert.equal(score.changed,0)
 return score
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(...process.argv.slice(2))))
 else batch(seeds.flatMap(s=>arms.map(m=>[s,m])),__filename,8).then(rows=>console.log(JSON.stringify(rows)))
}
module.exports={run,seeds,arms}
