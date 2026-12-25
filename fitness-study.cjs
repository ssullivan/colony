'use strict'
// Run in a fresh Node process per sea. The browser has no treatment switches.
process.env.COLONY_WIDTH='1440'
const assert=require('node:assert/strict')
const P=require('./pond'),T=require('./passage'),L=require('./longevity')
const D=require('./dreaming'),S=require('./social'),G=require('./digestion')
const Plumes=require('./plumes'),Waters=require('./waters'),M=require('./tasting')
const maturity=require('./changing').maturity
const seeds=Array.from({length:24},(_,i)=>'synapse-fitness-'+(i+1))
const arms=['intact','noDream','noTrust','noTaste'],ticks=2400

// Match a new, five-basin Combined sea on the v84 page.
function setup(seed){
 const a=P.pond(seed,true,'deep','column',true,true,null,22)
 P.setPredation(a,true)
 for(const name of ['language','integrated','social','sea','body','expectations','places'])require('./'+name).enable(a)
 const w=T.extend(T.expand(T.connect(a,true,22),22))
 require('./reach.cjs').install(w,true)
 for(const b of w.basins)b.navigation.outcomes=true
 require('./nursery').seed(w,'long')
 L.begin(w)
 require('./pleasure').enable(w,'full')
 require('./hydro').enable(w,true,true)
 require('./hydro').optic.enable(w,'split')
 for(const b of w.basins)b.navigation.trail=true
 require('./pain').enable(w,'local')
 require('./pursuit').enable(w,'blend')
 require('./personal').enable(w,'watch')
 return require('./liquid').enable(w)
}

// Clear learned circuit outputs after each update, before the next action.
// Other learners, the physical gut, sensory pulses and sleep are unchanged.
function intervene(arm){
 assert(arms.includes(arm))
 const update=D.update,finish=S.finish,tick=G.tick,contact=M.contact
 if(arm==='noDream')D.update=(c,sky,sun,kind,was)=>update(c,sky,sun,0,was)
 if(arm==='noTrust')S.finish=(p,c,a)=>{
  const s=c.temporal.mind.social,n=s.completed
  finish(p,c,a)
  if(s.completed!==n)s.w=S.empty().w
 }
 if(arm==='noTaste'){
  G.tick=(p,c)=>{
   const b=c.palate,n=b.samples
   tick(p,c)
   if(b.samples===n)return
   for(const row of b.flavor)row.fill(0)
   b.odor=Plumes.weights()
   for(const row of c.mouth.contact)row.fill(0)
   c.mouth.coating=Waters.weights()
  }
  M.contact=(p,c,a)=>{
   contact(p,c,a)
   if(c.mouth.at===c.age)for(const row of c.mouth.fast)row.fill(0)
  }
 }
 return ()=>{D.update=update;S.finish=finish;G.tick=tick;M.contact=contact}
}
function run(seed,arm,end=ticks){
 const w=setup(seed)
 const all=()=>w.basins.flatMap(b=>b.cells)
 const founders=new Map(all().filter(c=>!c.hunter).map(c=>[c.id,c]))
 assert.equal(founders.size,93)
 const start=require('node:crypto').createHash('sha256').update(JSON.stringify(w)).digest('hex')
 const undo=intervene(arm)
 let adult=0,born=0,eligible=0,lived=0,harm=0,bites=0
 const curve=[],children=new Set()
 const swallow=G.swallow
 G.swallow=(p,c,a,k,gain)=>{
  if(founders.has(c.id)){bites++;harm+=+(gain<0)}
  swallow(p,c,a,k,gain)
 }
 try{
  for(let t=1;t<=end;t++){
   lived+=w.lifetimes.alive
   T.advance(w)
   let n=0
   for(const b of w.basins)for(const c of b.cells){
    if(founders.has(c.id))n++
    if(!founders.has(c.parent))continue
    if(!children.has(c.id)){
     children.add(c.id);born++
     if(t+maturity-c.age<=end)eligible++
    }
    if(c.age===maturity)adult++
   }
   assert.equal(w.lifetimes.alive,n)
   assert.equal(w.lifetimes.adultYoung,adult)
   if(t%300===0||t===end)curve.push([t,n,adult])
  }
 }finally{G.swallow=swallow;undo()}
 const total=f=>w.basins.reduce((n,b)=>n+f(b),0)
 const activity={replay:total(b=>b.integrated.dreams),adopted:total(b=>b.integrated.accepted),
  calls:total(b=>b.social.completed),recognized:total(b=>b.social.repeat),samples:total(b=>b.tasting.samples),
  reversals:total(b=>b.tasting.flips)}
 assert(adult<=eligible&&eligible<=born)
 if(arm==='noTrust')assert.equal(activity.recognized,0)
 if(arm==='noDream')assert.equal(activity.replay,0)
 return {seed,arm,start,end,n:founders.size,lived,adult,born,eligible,harm,bites,curve,activity}
}
module.exports={setup,run,intervene,arms,seeds,ticks}
if(require.main===module){
 const [seed,arm,end]=process.argv.slice(2)
 assert(seed&&arms.includes(arm))
 console.log(JSON.stringify(run(seed,arm,end?Number(end):ticks)))
}
