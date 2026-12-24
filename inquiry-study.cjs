'use strict'
const assert=require('node:assert/strict')
const N=require('./anemones'),R=require('./turnover'),P=require('./passage'),L=require('./lateral')
const I=require('./mirror'),D=require('./dialect'),Q=require('./inquiry')
const {create}=require('./personal-study.cjs'),{plant}=require('./thickets'),{batch}=require('./curiosity-study.cjs')
const seeds=Array.from({length:16},(_,i)=>'search-'+i),arms=Object.keys(Q.modes)
function sea(seed,mode){
 const w=plant(N.enable(create(seed),'faces'))
 R.cycle(w);L.enable(w);I.enable(w,'motion');D.enable(w,'local');Q.enable(w,mode)
 return w
}
function run(seed,arm){
 const w=sea(seed,arm),all=()=>w.basins.flatMap(p=>p.cells)
 const founders=all().filter(c=>!c.hunter),parents=new Set(founders.map(c=>c.id))
 const row={seed,arm,n:founders.length,visits:0,stings:0,births:0,alive:0,energy:0,ache:0,
  taps:0,tapStings:0,attempts:0,strokes:0,contacts:0,resolved:0,prior:0,later:0,
  seen:0,known:0,loss:0,without:0,reused:0,reusedLoss:0,reusedWithout:0,examples:[]}
 // Shadow memory for the other tail. It sees exactly the same observations
 // and skin checks, except the lesson from a deliberate matching contact.
 // A fish's own curls only update the weight for its own tail.
 const {finish}=R,{read,touch}=D
 const history=new Map(w.basins.map(p=>[p,[]])),founder=new WeakMap()
 for(const c of founders)founder.set(c.anemone.context,{c,shadow:{n:0,weight:0}})
 let key
 const teach=(o,held,hurt)=>{o.weight=.75*o.weight+(held===hurt?1:-1);o.n++}
 R.finish=(p,actions,N)=>{
  const h=history.get(p)
  h.push(p.anemones.sting.slice())
  key=h.length===3?h.shift():null
  finish(p,actions,N)
 }
 D.touch=(ctx,k,pulse,age)=>{
  const src=founder.get(ctx),d=ctx.dialect,v=d?.wait[k],before=d?.later
  touch(ctx,k,pulse,age)
  if(!src||!v||v.tail===src.c.anemone.fin.tail||ctx.dialect.later===before)return
  const check=ctx.query?.last
  if(check?.age===age&&check.answered)return
  teach(src.shadow,v.held,pulse>.15)
 }
 D.read=(ctx,mode,tail,held,k,age)=>{
  const src=founder.get(ctx),d=ctx.dialect,prev=d?.touch[k],before=d?.prior
  const value=read(ctx,mode,tail,held,k,age)
  if(!src||held==null||tail===src.c.anemone.fin.tail)return value
  const {c,shadow}=src,last=ctx.dialect.last
  const y=Number(key.includes(k)),other=D.predict(shadow,held)
  const loss=(value-y)**2,without=(other-y)**2
  row.seen++;row.loss+=loss;row.without+=without
  if(last.n)row.known++
  if(value!==other){
   row.reused++;row.reusedLoss+=loss;row.reusedWithout+=without
   if(row.examples.length<5)row.examples.push({id:c.id,age,tail,held,k,y,value,other,check:ctx.query?.last})
  }
  if(prev&&ctx.dialect.prior!==before)teach(shadow,held,prev.hurt)
  return value
 }
 try{
  for(let t=1;t<=900;t++){
   P.advance(w)
   for(const c of all())if(!c.age&&parents.has(c.parent))row.births++
  }
 }finally{R.finish=finish;D.read=read;D.touch=touch}
 const alive=new Set(all())
 for(const c of founders){
  const a=c.anemone,m=a.context.dialect,q=a.context.query
  for(const k of ['visits','stings','taps','tapStings'])row[k]+=a[k]??0
  for(const k of ['prior','later'])row[k]+=m?.[k]??0
  for(const k of ['attempts','strokes','contacts','resolved'])row[k]+=q?.[k]??0
  row.ache+=c.pain.exposure
  if(alive.has(c)){row.alive++;row.energy+=c.e}
 }
 row.direct=10*(row.visits-row.taps-2*(row.stings-row.tapStings))-Q.fee*row.taps
 assert(row.seen&&row.known<=row.seen&&row.resolved<=row.contacts&&row.contacts<=row.attempts)
 if(arm==='passive')assert(!row.attempts&&!row.reused&&row.loss===row.without)
 if(arm==='near'||arm==='tap')assert.equal(row.taps,row.contacts)
 return row
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(...process.argv.slice(2))))
 else batch(seeds.flatMap(s=>arms.map(m=>[s,m])),__filename,7).then(rows=>console.log(JSON.stringify(rows)))
}
module.exports={run,seeds,arms,sea}
