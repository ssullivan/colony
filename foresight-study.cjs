'use strict'
const I=require('./imagination'),F=require('./foresight'),S=require('./silt')
const R=require('./regions'),T=require('./passage'),base=require('./imagination-study.cjs')
const seeds=['crossbill','widgeon','gannet','fulmar','tern','skimmer','skua','heron','stormpetrel','egret','sandpiper','dipper']
const policies=['short','full','near','blend','replay']
function create(seed,mode){
 const w=S.enable(base.create(seed,mode==='short'?'short':'full'))
 return F.names[mode]?F.enable(w,mode):w
}
function run(seed,mode,days=30){
 const w=create(seed,mode)
 const tags=new WeakMap()
 const shifts=['tide','chemistry','passage'].map(()=>[0,1].map(()=>I.horizons.map(()=>({n:0,used:0,hold:0,raw:0}))))
 const finish=I.finish,score=F.score
 // Tag in-flight decisions externally, after committing the choice.
 // Measure forecasts started in two 80-tick windows after each shift.
 I.finish=(p,c,a)=>{
  finish(p,c,a)
  if(!a.imaging||!p.foresight)return
  const region=p.regions[R.zone(c)]
  const lags=[p.t>250?(p.t-1)%250:Infinity,region.cycles?p.t-region.since:Infinity,
   p.basin.i===1?p.t-c.crossedAt-1:Infinity]
  tags.set(c.imagine.active,lags)
 }
 F.score=(sys,m,r,h,y,frozen)=>{
  score(sys,m,r,h,y,frozen)
  tags.get(r).forEach((lag,i)=>{
   if(!(lag>=0&&lag<160))return
   const row=shifts[i][+(lag>=80)][h]
   row.n++
   for(let j=0;j<5;j++){
    row.used+=(r.predicted[h][j]-y[j])**2/5
    row.raw+=(r.audit.raw[h][j]-y[j])**2/5
    row.hold+=(r.now[j]-y[j])**2/5
   }
  })
 }
 let ticks=0,distress=0
 try{
  for(let t=1;t<=days*100;t++){
   T.advance(w)
   for(const p of w.basins)for(const c of p.cells){
    ticks++
    distress+=+(c.body.distress>.12)
   }
  }
 }finally{I.finish=finish;F.score=score}
 const sum=f=>w.basins.reduce((n,p)=>n+f(p),0)
 const alive=sum(p=>p.cells.length),births=sum(p=>p.births-54)
 const row={seed,mode,ticks,distress,alive,births,deaths:108+births-alive,hunters:sum(p=>p.cells.filter(c=>c.hunter).length),
  sweeps:sum(p=>p.silt.attempts),eaten:sum(p=>p.silt.eaten),interrupted:sum(p=>p.imagination.interrupted)}
 for(const key of ['scored','error','hold','asleep'])row[key]=I.horizons.map((_,i)=>sum(p=>p.imagination[key][i]))
 if(F.names[mode]){
  for(const key of ['choices','changed','replays'])row[key]=sum(p=>p.foresight[key])
  row.shifts=shifts
  row.scores=I.horizons.map((_,h)=>{
   const total=f=>sum(p=>f(p.foresight.scores[h]))
   const v={n:total(s=>s.n),trusted:total(s=>s.trusted)}
   for(const key of ['direct','slope','trend','raw','used','hold'])v[key]=I.senses.map((_,i)=>total(s=>s[key][i]))
   return v
  })
 }
 return row
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(policies.map(mode=>run(process.argv[2],mode))))
 else{
  const launch=require('node:util').promisify(require('node:child_process').execFile)
  Promise.all(seeds.map(async seed=>{
   const rows=JSON.parse((await launch(process.execPath,[__filename,seed])).stdout)
   console.error(seed,rows.map(r=>r.alive))
   return rows
  })).then(rows=>console.log(JSON.stringify(rows.flat())))
 }
}
module.exports={create,seeds,policies,run}
