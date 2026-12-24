'use strict'
// Build the public records from fresh runs. The early prey-only replay
// must reproduce the corresponding v54 census before matching founders.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const R=require('./web-report'),L=require('./longevity'),hunt=require('./web-hunt-results.json')
const original=require('./longevity-results.json').filter(r=>r.mode==='long')
const {mean}=R
const sum=(rows,f)=>rows.reduce((s,r)=>s+f(r),0)
const early=t=>t!=null&&t<=1000?t:null
const alive=(c,t)=>c.until==null||c.until>t
// A 10-day classification uses lifetime counters only for hunters whose
// lives had already ended by then. Route cues are excluded from visible.
function loss(c){
 if(alive(c,1000))return null
 if(c.kills)return 'after catch'
 if(!alive(c,180))return 'juvenile'
 if(!c.visible)return 'no sighting'
 return c.contact?'missed strike':'no contact'
}
function summary(r){
 const {seed,mode,end,records,min,missing,absent,history,median}=r
 const dead=records.filter(c=>c.until!=null)
 const founders=records.filter(c=>!c.start)
 const hunters=new Set(records.map(c=>c.id))
 assert.equal(hunters.size,records.length)
 assert.equal(founders.length,15)
 assert.equal(records.length-dead.length,history.at(-1)[1])
 for(const c of records){
  assert.equal(c.ticks,(c.until??end)-c.start)
  assert(c.contact>=c.blocked+c.kills)
  assert.equal(!c.kills,c.first===null)
  assert(c.start===0||c.parent!=null)
  if(mode==='fry'){
   assert(c.first==null||c.first-c.start>180)
   assert(c.bad<=c.small)
  }
 }
 const children=records.filter(c=>c.start&&hunters.has(c.parent))
 assert.equal(children.length,sum(records,c=>c.young))
 assert.equal(children.filter(c=>c.start+180<=end&&alive(c,c.start+180)).length,sum(records,c=>c.adultYoung))
 const never=dead.filter(c=>!c.kills)
 const stats={hunters:records.length,deaths:dead.length,starved:dead.filter(c=>c.starved).length,
  noKill:never.length,noContact:never.filter(c=>!c.contact).length,
  pending:dead.filter(c=>c.pending>0).length,contact:sum(records,c=>c.contact),blocked:sum(records,c=>c.blocked),
  captures:sum(records,c=>c.kills),young:children.length,adultYoung:sum(records,c=>c.adultYoung),
  switches:records.length-founders.length-children.length}
 if(mode==='fry'){
  stats.juvenileDeaths=dead.filter(c=>c.until-c.start<=180).length
  stats.noSight=never.filter(c=>!c.visible&&c.ticks>180).length
  stats.plankton=sum(records,c=>c.small)
  stats.harmful=sum(records,c=>c.bad)
  assert.equal(stats.plankton,sum(r.basins,b=>b.plankton))
 }
 return {seed,mode,end,min,missing,absent,history,median,stats}
}
function pair(fry,prey,prior){
 const r=summary(fry)
 assert.equal(r.mode,'fry')
 assert.equal(r.end,10000)
 assert.equal(prey.mode,'hunt')
 assert.equal(prey.end,1000)
 assert.equal(prey.seed,fry.seed)
 assert.equal(fry.seed,prior.seed)
 assert.deepEqual(prey.history,prior.history.slice(0,4))
 assert.deepEqual(fry.basins.map(b=>b.opening),prior.basins.map(b=>b.opening))
 const founders=fry.records.filter(c=>!c.start).map(c=>{
  const old=prey.records.find(o=>o.id===c.id&&!o.start)
  assert.equal(old.style,c.style)
  const twins=[old,c]
  for(const o of twins)assert.equal(o.adultEnergy!==null,alive(o,180))
  return {id:c.id,style:c.style,small:c.small,bad:c.bad,loss:twins.map(loss),
   energy:twins.map(o=>o.adultEnergy),first:twins.map(o=>early(o.first)),death:twins.map(o=>early(o.until))}
 })
 return {...r,basins:fry.basins,founders}
}
function build(dir,mode){
 const load=(sub,i)=>JSON.parse(fs.readFileSync(path.join(dir,sub,i+'.json'),'utf8'))
 const rows=hunt.map((prior,i)=>{
  if(mode==='fry')return pair(load('fry',i),load('early',i),prior)
  const r=summary(load('draw',i))
  const old=original.find(o=>o.seed===prior.seed)
  assert.equal(r.seed,old.seed)
  assert.equal(r.mode,'draw')
  assert.equal(r.median,L.summarize(old).exact)
  for(const t of [1500,3000])assert.deepEqual(r.history[t/250-1].slice(0,2),old.pop[t/300-1])
  return r
 })
 if(mode==='fry')R.assess(rows)
 return rows
}
function describe(rows){
 const summary={both:rows.filter(r=>r.min.every(Boolean)).length,
  finalHunters:rows.filter(r=>r.history.at(-1)[1]).length,
  missingTicks:sum(rows,r=>r.absent[1]),median:mean(rows,r=>10*Math.ceil(r.median/10)),
  day30AdultGrazerYoung:mean(rows,r=>r.history[11][3]/93),day100AdultGrazerYoung:mean(rows,r=>r.history.at(-1)[3]/93)}
 console.log(rows[0].mode,summary)
 for(const k of Object.keys(rows[0].stats))console.log(k,sum(rows,r=>r.stats[k]))
 console.log('First absences',rows.map(r=>r.missing[1]))
}
function compare(rows){
 const founders=rows.flatMap(r=>r.founders)
 const bites=sum(founders,c=>c.small)
 console.log('Founders',founders.length,'ate',bites,'harmful',sum(founders,c=>c.bad),'no plankton',founders.filter(c=>!c.small).length)
 for(const reason of ['juvenile','no sighting','no contact','missed strike','after catch',null])
  console.log(reason??'survived',...[0,1].map(i=>founders.filter(c=>c.loss[i]===reason).length))
 function contrast(label,f){
  const first=rows.map(r=>mean(r.founders,c=>+f(c,0))),second=rows.map(r=>mean(r.founders,c=>+f(c,1)))
  delta(label,first,second)
 }
 function delta(label,a,b){
  const avg=xs=>mean(xs,x=>x)
  const changes=a.map((x,i)=>b[i]-x),d=avg(changes)
  const margin=2.201*Math.sqrt(sum(changes,x=>(x-d)**2)/(changes.length*11))
  console.log(label,...[avg(a),avg(b),d,d-margin,d+margin].map(v=>+v.toFixed(4)))
 }
 console.log('Prey only, plankton first, paired difference and 95% t interval')
 for(const t of [180,500,900,1000])contrast('Alive '+t,(c,i)=>!c.death[i]||c.death[i]>t)
 // Include every founder. A dead juvenile has no remaining reserves.
 contrast('Reserves 180',(c,i)=>c.energy[i]??0)
 for(const t of [500,1000])contrast('First catch by '+t,(c,i)=>c.first[i]!==null&&c.first[i]<=t)
 for(const [label,f] of [['Median life',r=>10*Math.ceil(r.median/10)],['Grazers day 30',r=>r.history[11][0]],
   ['Grazers day 100',r=>r.history[39][0]],['Adult young day 30',r=>r.history[11][3]/93],['Adult young day 100',r=>r.history[39][3]/93],
   ['Both roles present',r=>+r.min.every(Boolean)]])delta(label,hunt.map(f),rows.map(f))
}
if(require.main===module){
 if(process.argv[2]){
  const mode=process.argv[3]
  assert(['fry','draw'].includes(mode))
  console.log(JSON.stringify(build(process.argv[2],mode)))
 }else{
  const fry=require('./web-fry-results.json'),draw=require('./hunter-draw-results.json')
  console.log(R.assess(fry))
  describe(draw);describe(fry);compare(fry)
 }
}
module.exports={summary,pair,build,compare}
