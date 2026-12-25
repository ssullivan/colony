'use strict'

// Observer only. Keep identities, outcomes and true packet-to-trace links
// outside both the saved world and the controller.
const assert=require('node:assert/strict')
const D=require('./digestion'),M=require('./tasting'),T=require('./passage')
const G=require('./pursuit'),A=require('./changing')
const modes=['blend','aim','random']
const seeds=Array.from({length:24},(_,i)=>'sighting-'+String(i+1).padStart(2,'0'))
const ticks=600
function world(seed,mode){
 if(mode==='v35'||mode==='v36'){
  const w=require('./reach.cjs').habitat(seed,false)
  if(mode==='v35')for(const p of w.basins){
   delete p.orchard
   for(const c of p.cells){delete c.voyage;delete c.foraging}
  }
  return w
 }
 return G.enable(require('./reach.cjs').habitat(seed),mode)
}
function life(c){
 return {start:c.e,contacts:0,repeatParticle:0,skip:0,rejected:0,sampled:0,lessons:[],seen:new WeakSet(),
  visit:0,last:-100,reuse:0,valid:0,swallowed:0,absorbed:0,bites:0,harm:0,ordinary:0,
  reactions:0,clean:0,ambiguous:0,mixed:0,silent:0,missed:0,correct:0,wrong:0,
  distress:0,lived:0,eggs:0,priorN:0,priorError:0,tasteError:0,tasteN:0,firstVisit:0}
}
function sensed(c,k){
 return {kind:k,water:c.nose.sense.slice(),pressure:c.body.pressure}
}
function similar(a,b){
 return a.kind===b.kind&&Math.abs(a.pressure-b.pressure)<=.14&&
  a.water.every((x,i)=>Math.abs(x-b.water[i])<=.16)
}
function contact(f,food,t,context,prior){
 if(t-f.last>=40)f.visit++
 f.last=t
 if(f.seen.has(food)){f.repeatParticle++;return null}
 f.seen.add(food)
 const good=food.payload>=0
 const r={...context,prior,visit:f.visit,good,t}
 f.contacts++
 if(prior!=null){
  f.priorN++;f.priorError+=(Math.max(0,Math.min(1,(1+prior)/2))-Number(good))**2
 }
 if(f.firstVisit!==f.visit){
  const match=f.lessons.find(l=>l.at<t&&l.visit<f.visit&&similar(l,r))
  if(match){
   f.firstVisit=f.visit
   f.reuse++;f.valid+=+(match.good===good)
  }
 }
 return r
}
function reaction(f,arrivals,eligible,tags,t){
 const signal=Math.round(8*Math.tanh(arrivals.reduce((n,q)=>n+q.value,0)/18))
 for(const q of arrivals){
  const tag=tags.get(q)
  if(!tag)continue
  f.reactions++
  const {trace,r}=tag
  if(arrivals.length>1){f.mixed++;continue}
  if(!signal){f.silent++;continue}
  const winner=eligible.find(o=>o.left<=.02)
  if(winner===trace&&trace)f.correct++
  else if(winner)f.wrong++
  if(eligible.length>1){f.ambiguous++;continue}
  if(!trace||winner!==trace){f.missed++;continue}
  f.clean++
  if(r)f.lessons.unshift({...r,at:t})
 }
}
function summarize(group,ticks){
 const rows=Array.from(group,([c,r])=>{
  const {lessons,seen,...f}=r
  const gut=c.gut.packets.reduce((sum,q)=>sum+q.value*(1-q.steps/D.absorption),0)
  const dead=!!f.end
  const pending=f.ordinary-f.reactions
  assert(Math.abs(f.absorbed+gut-f.swallowed)<1e-6)
  assert.equal(f.reactions,f.clean+f.ambiguous+f.mixed+f.silent+f.missed)
  assert(f.valid<=f.reuse&&pending>=0)
  return {...f,alive:+!dead,young:+(f.lived>=A.maturity&&(!dead||f.lived>A.maturity)),
   juvenileHunt:+(f.end==='hunt'&&f.lived<=A.maturity),juvenileLoss:+(f.end==='energy'&&f.lived<=A.maturity),
   hunt:+(f.end==='hunt'),loss:+(f.end==='energy'),none:+!f.reactions,twice:+(f.reuse>=2),
   once:+(f.reuse>=1),pending,gut,net:c.e-f.start+55*f.eggs,retained:(dead?0:c.e+gut)-f.start+55*f.eggs,
   steering:c.pursuit?.ticks||0,swaps:c.pursuit?.swaps||0}
 })
 const n=rows.length,sorted=rows.map(r=>r.reactions).sort((a,b)=>a-b)
 const out={n,median:n?(sorted[n>>1]+sorted[(n-1)>>1])/2:null}
 for(const k of Object.keys(rows[0]||{})){
  if(['firstVisit','visit','start','last','end'].includes(k))continue
  out[k]=rows.reduce((s,r)=>s+r[k],0)
  assert(Number.isFinite(out[k]))
 }
 assert(!n||out.lived<=ticks*n)
 return out
}
function run(seed,mode,duration=ticks,setup){
 const w=setup?setup(seed,mode):world(seed,mode),founders=new Map(),young=new Map(),tags=new WeakMap(),contacts=new WeakMap()
 const live=new Map(),all=()=>w.basins.flatMap(b=>b.cells)
 for(const c of all())if(!c.hunter){
  const r=life(c)
  live.set(c,r);founders.set(c,r)
 }
 const {swallow,tick}=D,{contact:original}=M
 M.contact=(p,c,a)=>{
  const f=live.get(c),food=p.food[a.meal]
  if(!f||!M.ordinary(food))return original(p,c,a)
  const prior=a.mouthPrior,context=sensed(c,food.kind)
  const r=contact(f,food,p.t,context,prior)
  const old=M.view(c.mouth).log[0]
  original(p,c,a)
  const sample=M.view(c.mouth).log[0]
  if(r){
   if(old===sample)f.skip++
   else{
    f.sampled++
    f.rejected+=+sample.spit
    f.tasteError+=(Math.max(0,Math.min(1,(1+sample.score)/2))-Number(r.good))**2
    f.tasteN++
   }
  }
  // A repeated particle can still teach a lesson once swallowed.
  if(a.meal>=0)contacts.set(a,r||{...context,visit:f.visit,good:food.payload>=0,t:p.t})
 }
 D.swallow=(p,c,a,k,v)=>{
  const f=live.get(c),before=c.palate.traces.length
  swallow(p,c,a,k,v)
  if(!f)return
  f.swallowed+=v;f.bites++;f.harm+=+(v<0)
  if(contacts.has(a)){
   f.ordinary++
   tags.set(c.gut.packets.at(-1),{r:contacts.get(a),trace:c.palate.traces.length>before?c.palate.traces.at(-1):null})
  }
 }
 D.tick=(p,c)=>{
  const f=live.get(c)
  if(!f)return tick(p,c)
  const before=c.e,eligible=c.palate.traces.filter(r=>r.age<D.lifetime&&r.left>.02)
  tick(p,c)
  f.absorbed+=c.e-before
  const arrivals=c.gut.packets.filter(q=>q.steps===1)
  if(arrivals.length)reaction(f,arrivals,eligible,tags,p.t)
 }
 try{
  for(let t=1;t<=duration;t++){
   T.advance(w)
   const next=new Set(all())
   for(const [c,f] of live){
    f.lived++;f.distress+=+(c.body.distress>.12)
    if(c.due===t+A.gestation)f.eggs++
    if(!next.has(c)){
     f.end=c.e<=0?'energy':c.age>=A.lifespan?'age':'hunt'
     live.delete(c)
    }
   }
   for(const c of next)if(!c.hunter&&!live.has(c)){
    const r=life(c)
    live.set(c,r);young.set(c,r)
   }
  }
 }finally{D.tick=tick;D.swallow=swallow;M.contact=original}
 return {seed,mode,ticks:duration,hunters:all().filter(c=>c.hunter).length,founders:summarize(founders,duration),offspring:summarize(young,duration)}
}
if(require.main===module){
 if(process.argv[2]&&process.argv[2]!=='pilot')console.log(JSON.stringify(run(process.argv[2],process.argv[3],+(process.argv[4]||ticks))))
 else{
  const pilot=!!process.argv[2]
  const cases=pilot?['kelp-pilot-a','kelp-pilot-b']:seeds
  const jobs=cases.flatMap(seed=>(pilot?['v35','v36','blend','aim']:modes).map(m=>[seed,m,pilot?3000:ticks]))
  const exec=require('node:util').promisify(require('node:child_process').execFile)
  const cache=process.env.PURSUIT_CACHE,fs=require('node:fs')
  if(cache)fs.mkdirSync(cache,{recursive:true})
  const rows=[]
  let i=0
  async function worker(){
   while(i<jobs.length){
    const index=i++
    const file=cache&&cache+'/'+jobs[index].join('-')+'.json'
    const saved=file&&fs.existsSync(file)
    const row=JSON.parse(saved?fs.readFileSync(file,'utf8'):(await exec(process.execPath,[__filename,...jobs[index]])).stdout)
    if(file&&!saved)fs.writeFileSync(file,JSON.stringify(row))
    rows[index]=row
    const f=row.founders
    console.error(row.seed,row.mode,f.twice,f.clean,f.alive,row.hunters)
   }
  }
  Promise.all(Array.from({length:Math.min(+(process.env.PURSUIT_WORKERS||8),jobs.length)},worker)).then(()=>console.log(JSON.stringify(rows)))
 }
}
module.exports={world,life,similar,contact,reaction,run,seeds,modes,ticks}
