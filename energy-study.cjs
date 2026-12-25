'use strict'
// Node-only observer. Run one sea per process. All CLI variants use the
// current capture rules. Only family and wild match the v94 paired trial.
// See ENERGY.md for the earlier controls and their different rules.
const {setup}=require('./coast-study.cjs')
const social=require('./social')
const assert=require('node:assert/strict'),T=require('./passage'),D=require('./digestion')
const seeds=['delta','brine-1','brine-2','brine-3','brine-4','brine-5']
const categories=['basal','motor','vision','agility','cortex','temporal','learning','forecast','gills','dive','thermal','traits','hypoxia','pitch','arms','calls','scent','social','taste','silt','shell','brood','harm','old']
const fields=['ticks','food','bites','badBites','asleep','lowAir','spent',...categories]
const empty=()=>Object.fromEntries(fields.map(k=>[k,0]))
function add(sum,row){
 for(const k of fields)sum[k]+=row[k]
}
const sum=(fish,key)=>fish.reduce((n,c)=>n+c[key],0)
function gut(c){
 return c.gut.packets.reduce((n,q)=>n+q.value*(1-q.steps/D.absorption),0)
}
function run(seed,ticks=1500,marks=true,rate=1,starter=false,web=false,care=true,shores=false){
 assert(Number.isInteger(ticks)&&ticks>0&&[1,.5].includes(rate))
 const w=setup(seed,'coast',marks),school=()=>w.basins.flatMap(p=>p.cells)
 const active=new Map(),fish=[],restore=[]
 // The half-price treatment changes only the two network tariffs. The
 // fixed clock charge, replay fees and brain operations are unchanged.
 if(rate!==1){
  const temporal=require('./temporal'),old=temporal.costs
  temporal.costs=old.map(v=>v*rate)
  restore.push(()=>{temporal.costs=old})
  for(const p of w.basins)p.cost=rate
 }
 if(!care)for(const p of w.basins)p.care=false
 if(shores)require('./kelp').shores(w)
 if(web)require('./food-web').enable(w,{shoal:'learn'})
 if(starter)for(const p of w.basins)p.nursery.planktonUntil=320
 let worst=0
 // Instrument actual module boundaries, including swimmers that die before
 // the normal post-step observer is called. Measure nested expenses once.
 function tap(name,key,after){
  const mod=require('./'+name),original=mod[key]
  restore.push(()=>{mod[key]=original})
  mod[key]=function(p,c,...args){
   const r=active.get(c),before=c.e,result=original(p,c,...args)
   after(r.step,before-c.e,p,c,...args)
   return result
  }
 }
 for(const [name,key,label] of [['undertow','commit','forecast'],['nests','commit','shell'],
  ['silt','sweep','silt'],['tasting','contact','taste'],['language','commit','calls'],['body','exchange','gills']]){
  tap(name,key,(s,fee)=>{s[label]+=fee})
 }
 tap('integrated','commit',(s,fee,p,c,a)=>{
  const r=active.get(c)
  r.a=a
  s.asleep=+c.temporal.asleep
  s.learning=c.temporal.mind.spent-r.spent
  s.temporal=fee-s.learning
 })
 tap('column','metabolism',(s,fee,p,c,a,effort,temp)=>{
  const [,,storage,fin,tolerance,dark]=c.diving
  s.dive=.012*effort**2
  s.thermal=.003*Math.max(0,Math.abs(temp-15)-4-7*tolerance)
  s.traits=.006*(storage+tolerance+dark+fin)
  s.hypoxia=.35*Math.max(0,1-c.air/.14)
  s.lowAir=+(c.air<.14)
  assert(Math.abs(fee-s.dive-s.thermal-s.traits-s.hypoxia-s.gills)<1e-8)
 })
 tap('digestion','swallow',(s,fee,p,c,a,kind,value)=>{
  s.bites++;s.badBites+=+(value<0)
  if(c.hunter&&kind!==4){
   assert(kind===0&&(starter&&c.age<p.nursery.planktonUntil||web&&c.age<180))
   const f=active.get(c).row
   f.plankton=(f.plankton??0)+1
  }
 })
 function enter(c,t){
  const row={id:c.id,role:c.hunter?'hunter':'grazer',born:t,start:c.e,end:c.e,total:empty()}
  fish.push(row)
  active.set(c,{row,recent:[]})
 }
 for(const c of school())enter(c,0)
 try{
  for(let t=1;t<=ticks;t++){
   for(const [c,r] of active){
    r.step=empty();r.step.ticks=1;r.a=null;r.due=c.due;r.spent=c.temporal.mind.spent
    // A bite changes reserves over several releases. Keep positive and
    // harmful packets separate even when their effects cancel on a tick.
    r.packets=c.gut.packets.map(q=>[q,q.steps])
   }
   T.advance(w)
   const alive=new Set(school())
   for(const [c,r] of active){
    const {row,a,step:s}=r
    assert(a&&row.role===(c.hunter?'hunter':'grazer'))
    for(const [q,n] of r.packets)if(q.steps>n){
     if(q.value>=0)s.food+=q.value/D.absorption
     else s.harm-=q.value/D.absorption
    }
    const [motor,sense,agility]=c.g
    const factor=(c.hunter?(a.rest?.17:.32):.45)*(s.asleep?.3:1)*.32
    s.basal=factor*.09
    s.motor=factor*.18*motor**2*(.35+.65*a.thrust**2)
    s.vision=factor*.13*sense**2
    s.agility=factor*.075*agility**2
    s.cortex=c.build.cost*rate
    s.social=social.fee
    s.arms=a.cost
    s.pitch=.004*(a.pitch??0)**2+.007*Math.min(0,a.thrust)**2
    s.scent=.006*a.emit.reduce((n,v)=>n+v,0)
    if(!r.due&&c.due){s.brood=63;row.conceived=t}
    if(c.age>=8000)s.old=.05
    s.spent=categories.reduce((n,k)=>n+s[k],0)
    const error=Math.abs(row.end+s.food-s.spent-c.e)
    worst=Math.max(worst,error)
    assert(error<1e-8,JSON.stringify({t,id:c.id,error,before:row.end,after:c.e,s}))
    if(s.food)row.lastFood=t
    add(row.total,s);row.end=c.e
    r.recent.push(s)
    if(r.recent.length>100)r.recent.shift()
    if(!alive.has(c)||t===ticks){
     row.outcome=alive.has(c)?'alive':c.e<=0?'energy':c.age>=12000?'age':'caught'
     row.pending=gut(c);row.recent=empty()
     for(const q of r.recent)add(row.recent,q)
     if(!alive.has(c))active.delete(c)
    }
   }
   for(const c of alive)if(!active.has(c)){
    enter(c,t)
    if(t===ticks)Object.assign(fish.at(-1),{outcome:'alive',pending:gut(c),recent:empty()})
   }
  }
 }finally{for(const f of restore)f()}
 for(const [k,code] of [['energy','energy'],['caught','hunted'],['age','age']])
  assert.equal(fish.filter(f=>f.outcome===k).length,w.basins.reduce((n,p)=>n+(p.nursery.deaths?.[code]??0),0))
 const totals=empty()
 for(const f of fish)add(totals,f.total)
 assert(Math.abs(sum(fish,'start')+totals.food-totals.spent-sum(fish,'end'))<1e-6)
 let chain
 if(web){
  const count=fn=>w.basins.reduce((n,p)=>n+fn(p),0)
  chain={silverStart:count(p=>p.web.shoal.founders),silverEnd:count(p=>p.web.shoal.fish.length),
   podStart:count(p=>p.web.pods.founders),podEnd:count(p=>p.food.filter(f=>f.pod).length),
   silversEaten:count(p=>p.web.shoal.eaten),podsByHunter:count(p=>p.web.pods.hunter),
   podsBySilver:count(p=>p.web.pods.silver),podsByGrazer:count(p=>p.web.pods.grazer),
   maxBasinError:Math.max(...w.basins.map(p=>Math.abs(require('./food-web').audit(p).error)))}
 }
 const family={}
 for(const k of ['follow','cover','charge','contact','updates'])
  family[k]=w.basins.reduce((sum,p)=>sum+(p.familyStats?.[k]??0),0)
 const banks=shores?w.basins.map(p=>p.shore95):undefined
 return {seed,ticks,marks,rate,starter,worst,chain,care,family,banks,fish}
}
module.exports={seeds,categories,fields,empty,add,run}
if(require.main===module){
 const [seed='delta',duration='1500',arm='family']=process.argv.slice(2)
 assert(['base','off','half','starter','bridge','wild','family','shores'].includes(arm))
 console.log(JSON.stringify(run(seed,+duration,arm!=='off',arm==='half'?.5:1,arm==='starter'||arm==='bridge',['bridge','wild','family','shores'].includes(arm),arm!=='wild',arm==='shores')))
}
