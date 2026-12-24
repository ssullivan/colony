'use strict'
const assert=require('node:assert/strict')
const {sea}=require('./inquiry-study.cjs'),{batch}=require('./curiosity-study.cjs')
const S=require('./shadows'),P=require('./passage'),V=require('./personal'),B=require('./patience')
const seeds=Array.from({length:12},(_,i)=>'penumbra-'+i),arms=['watch','motion','learn','shift']
const models=['native','presence','size','motion','learn','shift']
const map=f=>Object.fromEntries(models.map(k=>[k,f(k)]))
function run(seed,arm,ticks=360){
 const w=sea(seed,'tap')
 B.enable(w,'learn');S.enable(w,arm)
 const all=()=>w.basins.flatMap(p=>p.cells),founders=new Set(all().filter(c=>!c.hunter))
 const row={seed,arm,ticks,n:founders.size,alive:0,energy:0,exposure:0,kills:0,strokes:0,alarmed:0,
  issued:0,completed:0,compared:0,positive:0,visible:0,resolved:0,known:0,eligible:0,pairs:0,
  scores:map(()=>({wins:0,loss:0,quiet:0,alarm:0,hit:0,falseAlarm:0,known:0})),examples:[]}
 const histories=new Map([...founders].map(c=>[c,{prior:new Set(),calm:[],alarm:[]}]))
 const {plan}=S,{commit}=V
 const guessed=new WeakMap()
 const mark=v=>v?.spots?.join('')
 // Record a silent pigment permutation before the pending lesson settles.
 S.plan=(p,c,a,range)=>{
  plan(p,c,a,range)
  if(!founders.has(c))return
  row.alarmed+=+a.integration.sky.hazard
  const s=a.shadow
  if(!s?.q||c.age%S.delay)return
  guessed.set(a,{shift:S.forecast(c,s.v,true).value,known:histories.get(c).prior.has(mark(s.v))})
 }
 V.commit=(p,c,a)=>{
  commit(p,c,a)
  if(!founders.has(c))return
  const {last,pending}=c.shadow,h=histories.get(c)
  if(last?.age===c.age-S.delay){
   const v=last.v,y=last.y,r=h.record
   assert.equal(r.age,last.age)
   if(v?.spots)h.prior.add(mark(v))
   if(r.native!=null){
    assert.equal(c.personal.history[0].start,p.t-S.delay)
    assert.equal(c.personal.history[0].y[4],y)
    row.compared++;row.positive+=y;row.visible+=+!!v;row.resolved+=+!!v?.spots;row.known+=+r.known
    const pred={native:r.native,presence:+!!v,size:last.still,motion:last.risk,learn:last.value,shift:r.shift}
    h[y?'alarm':'calm'].push(pred)
    for(const k of models){
     const g=row.scores[k],loss=(pred[k]-y)**2
     g.loss+=loss;g[y?'alarm':'quiet']+=loss
     if(pred[k]>=S.threshold)g[y?'hit':'falseAlarm']++
     if(r.known)g.known+=loss
    }
    if(v&&row.examples.length<4&&y===row.examples.length%2)
     row.examples.push({id:c.id,age:last.age,v,pred,y,known:r.known})
   }
  }
  if(pending?.age===c.age){
   const q=c.personal.queue.at(-1)
   h.record={...guessed.get(a),age:c.age,native:q?.start===p.t?q.value[4]:null}
  }
 }
 try{
  for(let t=0;t<ticks;t++)P.advance(w)
 }finally{S.plan=plan;V.commit=commit}
 const alive=new Set(all())
 for(const [c,h] of histories){
  if(alive.has(c)){row.alive++;row.energy+=c.e}
  row.exposure+=c.pain.exposure
  const m=c.shadow
  row.strokes+=m.strokes;row.issued+=m.issued;row.completed+=m.samples
  const n=h.calm.length*h.alarm.length
  if(!n)continue
  row.eligible++;row.pairs+=n
  for(const k of models){
   let wins=0
   for(const a of h.alarm)for(const b of h.calm)wins+=a[k]===b[k]?.5:+(a[k]>b[k])
   row.scores[k].wins+=wins/n
  }
 }
 row.kills=w.basins.reduce((s,p)=>s+p.hunts,0)
 assert(row.completed>=row.compared&&row.issued>=row.completed)
 if(arm==='watch')assert(!row.strokes)
 if(ticks>=360)assert(row.eligible&&row.positive&&row.known)
 return row
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(...process.argv.slice(2))))
 else batch(seeds.flatMap(s=>arms.map(m=>[s,m])),__filename,6).then(rows=>console.log(JSON.stringify(rows)))
}
module.exports={seeds,arms,models,run}
