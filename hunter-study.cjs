'use strict'
// Observe the same hunter across passages. One process owns one sea.
// No policy gets a population count, a prey location or a future outcome.
const assert=require('node:assert/strict'),fs=require('node:fs'),v8=require('node:v8')
const {gestation,maturity}=require('./changing')
const {setup}=require('./longevity-study.cjs'),P=require('./passage'),L=require('./longevity'),F=require('./food-web'),A=require('./arms'),D=require('./digestion')
function run(seed,mode,end=10000,file=null){
 assert(['draw','hunt','fry'].includes(mode))
 // Store the world and observer maps together to preserve object identity.
 const saved=file&&fs.existsSync(file)?v8.deserialize(fs.readFileSync(file)):null
 if(saved)assert(saved.seed===seed&&saved.mode===mode&&saved.w.basins[0].t<=end)
 const state=saved||{seed,mode,w:setup(seed,'long'),records:[],live:new Map(),parents:new Map(),
  min:[93,15],missing:[null,null],absent:[0,0],history:[],errors:[0,0,0]}
 const {w,records,live,parents,min,missing,absent,history,errors}=state
 if(!saved){
  if(mode!=='draw')F.enable(w,{flexible:false,nursery:mode==='fry'})
  L.begin(w)
 }
 const open=(c,t)=>{
  const r={id:c.id,parent:c.parent??null,style:c.arms.style,start:t,until:null,starved:false,
   ticks:0,small:0,bad:0,adultEnergy:null,visible:0,ready:0,seen:0,engaged:0,contact:0,blocked:0,kills:0,first:null,intake:0,pending:0,
   broods:0,young:0,adultYoung:0,distress:0}
  records.push(r);live.set(c,r)
 }
 if(!saved)for(const p of w.basins)for(const c of p.cells)if(c.hunter)open(c,0)
 const {act,defend}=A,{swallow}=D
 A.act=(p,c,a,danger)=>{
  act(p,c,a,danger)
  if(!c.hunter)return
  const r=live.get(c)
  r.ticks++;r.distress+=c.body.distress
  if(!c.digest&&c.gut.packets.length<D.capacity){
   r.ready++
   if(a.targets.length){
    r.seen++
    if(!a.route&&!(mode==='fry'&&c.age<maturity))r.visible++
   }
   if(a.behavior==='Pursuing'||a.behavior==='Striking')r.engaged++
   if(a.victim)r.contact++
  }
 }
 A.defend=(p,c,v)=>{
  const blocked=defend(p,c,v)
  if(blocked)live.get(c).blocked++
  return blocked
 }
 D.swallow=(p,c,a,kind,value)=>{
  swallow(p,c,a,kind,value)
  if(c.hunter&&kind!==4){
   assert(mode==='fry'&&c.age<maturity&&kind===0)
   live.get(c).small++
   if(value<0)live.get(c).bad++
  }
  if(kind===4){
   assert(mode!=='fry'||c.age>=maturity)
   const r=live.get(c)
   r.kills++;r.first??=p.t;r.intake+=value
  }
 }
 try{
  for(let t=w.basins[0].t+1;t<=end;t++){
   P.advance(w)
   const now=new Set()
   let g=0
   for(const [i,p] of w.basins.entries()){
    if(p.web){
     const e=Math.abs(F.audit(p).error)
     assert(e<1e-5);errors[i]=Math.max(e,errors[i])
    }
    for(const c of p.cells){
     if(!c.hunter){g++;continue}
     now.add(c)
     if(!live.has(c)){
      open(c,t)
      if(parents.has(c.parent))parents.get(c.parent).young++
     }
     if(c.age===maturity){
      live.get(c).adultEnergy=c.e
      if(parents.has(c.parent))parents.get(c.parent).adultYoung++
     }
     if(c.due===t+gestation)live.get(c).broods++
    }
   }
   for(const [c,r] of live){
    parents.set(c.id,r)
    if(!now.has(c)){
     r.until=t;r.starved=c.e<=0
     r.pending=c.gut.packets.reduce((s,q)=>s+q.value*(1-q.steps/D.absorption),0)
     live.delete(c)
    }
   }
   for(const [i,n] of [g,now.size].entries()){
    min[i]=Math.min(min[i],n)
    if(!n){missing[i]??=t;absent[i]++}
   }
   if(t%250===0)history.push([g,now.size,w.lifetimes.alive,w.lifetimes.adultYoung])
   if(file&&(t%1000===0||t===end)){
    fs.writeFileSync(file+'.tmp',v8.serialize(state))
    fs.renameSync(file+'.tmp',file)
   }
   if(t===maturity||t%1000===0)console.error(seed,mode,t,g,now.size,w.lifetimes.median,records.length,
    records.reduce((s,r)=>s+r.small,0),records.reduce((s,r)=>s+r.kills,0))
  }
  assert.equal(records.reduce((n,r)=>n+r.kills,0),w.basins.reduce((n,p)=>n+p.hunts,0))
  assert.equal(records.reduce((n,r)=>n+r.small,0),w.basins.reduce((n,p)=>n+(p.web?.plankton??0),0))
  return {seed,mode,end,min,missing,absent,history,median:w.lifetimes.median,records,
   basins:w.basins.map((p,i)=>p.web?{...F.audit(p),maxError:errors[i],opening:p.web.opening,sun:p.web.sun,heat:p.web.heat,
    imports:p.web.imports,exports:p.web.exports,expired:p.web.expired,carcasses:p.web.carcasses,waste:p.web.waste,deaths:p.web.deaths,spawned:p.web.spawned,plankton:p.web.plankton}:null)}
 }finally{A.act=act;A.defend=defend;D.swallow=swallow}
}
if(require.main===module)console.log(JSON.stringify(run(process.argv[2],process.argv[3],Number(process.argv[4])||10000,process.argv[5])))
module.exports={run}
