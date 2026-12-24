'use strict'
const assert=require('node:assert/strict')
const {sea}=require('./inquiry-study.cjs'),{batch}=require('./curiosity-study.cjs')
const P=require('./passage'),S=require('./shadows'),B=require('./safety'),Wait=require('./patience')
const seeds=Array.from({length:12},(_,i)=>'renewal-'+i)
const arms=['observe','learn','pooled','renew','invert','paired'],models=['learn','pooled','renew','invert','noSafe','noAlarm','paired','pairedInvert']
function score(){return {n:0,alarms:0,...Object.fromEntries(models.map(k=>[k,{loss:0,hit:0,false:0}]))}}
function add(group,pred,y){
 group.n++;group.alarms+=y
 for(const k of models){
  const a=group[k],v=pred[k]
  assert(v>=0&&v<=1)
  a.loss+=(v-y)**2
  if(v>=S.threshold)a[y?'hit':'false']++
 }
}
function run(seed,arm,ticks=400){
 assert(arms.includes(arm))
 const w=sea(seed,'tap')
 Wait.enable(w,'learn');S.enable(w,arm)
 const all=()=>w.basins.flatMap(b=>b.cells)
 const h=new Map(all().filter(c=>!c.hunter).map(c=>[c,{pooled:{},paired:{},seen:new Map()}]))
 const r={seed,arm,ticks,n:h.size,alive:0,energy:0,strokes:0,hunts:0,samples:0,issued:0,exposure:0}
 if(arm==='observe')Object.assign(r,{all:score(),seen:score(),repeat:score(),switched:score(),afterAlarm:score(),
  learnedQuiet:0,revived:0,different:0,examples:[]})
 const {plan,commit}=S
 // In the silent arm only, score counterfactual readouts at issue time.
 // The live grazer has not received the previous lesson yet.
 if(arm==='observe'){
  S.plan=(p,c,a,range)=>{
   plan(p,c,a,range)
   const m=h.get(c),q=a.shadow?.q
   if(!m||!q||c.age%S.delay)return
   const light=q.safety.light,mark=a.shadow.v?.spots?.join(''),last=m.seen.get(mark)
   const read=(l,lesion)=>B.read(c.shadow.safety,q,l,lesion).value
   m.next={age:c.age,mark,light,repeat:!!last,switched:!!last&&Math.abs(light-last.light)>=.5,
    afterAlarm:!!last?.alarm,pred:{learn:q.value,pooled:B.read(m.pooled,q,0).value,
     paired:B.read(m.paired,q,light).value,pairedInvert:B.read(m.paired,q,1-light).value,
     renew:q.safety.value,invert:read(1-light),noSafe:read(light,'safe'),noAlarm:read(light,'alarm')}}
  }
  S.commit=(p,c,a)=>{
   commit(p,c,a)
   const m=h.get(c)
   if(!m)return
   const q=c.shadow.last
   if(q?.age===c.age-S.delay){
    const e=m.open,{y}=q
    assert.equal(q.age,e.age)
    assert.equal(q.safety.value,e.pred.renew)
    add(r.all,e.pred,y)
    if(q.code)add(r.seen,e.pred,y)
    for(const k of ['repeat','switched','afterAlarm'])if(e[k])add(r[k],e.pred,y)
    const dodge=k=>e.pred[k]>=S.threshold
    if(dodge('renew')!==dodge('pooled'))r.different++
    if(!dodge('renew')&&dodge('noSafe'))r.learnedQuiet++
    if(dodge('renew')&&!dodge('pooled')&&e.afterAlarm){
     r.revived++
     if(r.examples.length<3)r.examples.push({...e,y,id:c.id})
    }
    B.fit(m.paired,{code:q.code,risk:q.risk,safety:{light:e.light,paired:true}},y)
    B.fit(m.pooled,{code:q.code,risk:q.risk,safety:{light:0}},y)
    if(e.mark!=null)m.seen.set(e.mark,{light:e.light,alarm:e.afterAlarm||!!y})
   }
   if(c.shadow.pending?.age===c.age)m.open=m.next
  }
 }
 try{for(let t=0;t<ticks;t++)P.advance(w)}finally{S.plan=plan;S.commit=commit}
 const alive=new Set(all())
 for(const c of h.keys()){
  if(alive.has(c)){r.alive++;r.energy+=c.e}
  r.strokes+=c.shadow.strokes;r.exposure+=c.pain.exposure
  r.samples+=c.shadow.samples;r.issued+=c.shadow.issued
 }
 r.hunts=w.basins.reduce((s,b)=>s+b.hunts,0)
 if(arm==='observe'){assert.equal(r.strokes,0);assert.equal(r.all.n,r.samples)}
 return r
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(...process.argv.slice(2))))
 else batch(seeds.flatMap(seed=>arms.map(arm=>[seed,arm])),__filename,6).then(rows=>console.log(JSON.stringify(rows)))
}
module.exports={run,seeds,arms,models}
