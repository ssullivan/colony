'use strict'
const assert=require('node:assert/strict')
const M=require('./tasting'),F=require('./fanout'),D=require('./digestion')
const T=require('./passage'),A=require('./changing')
const {create}=require('./foresight-study.cjs')
const seeds=Array.from({length:12},(_,i)=>'brackish-'+String(i+1).padStart(2,'0'))
const modes=['v33','sham','reflex','learn'],ticks=600
function run(seed,mode,experiment){
 const w=F.enable(create(seed,'replay'))
 if(experiment)experiment.setup(w,mode)
 else if(mode!=='v33')M.enable(w,mode)
 const fish=new Map(w.basins.flatMap(p=>p.cells.filter(c=>!c.hunter).map(c=>[c,{start:c.e}])))
 const r={seed,mode,n:fish.size,bites:0,bad:0,swallowed:0,absorbed:0,samples:0,spit:0,badSpit:0,skip:0,flips:0,
  credit:0,eggs:0,lived:0,distress:0,alive:0,net:0,retained:0,gut:0}
 const {swallow,tick}=D,{contact}=M
 D.swallow=(p,c,a,k,v)=>{
  if(fish.has(c)){r.bites++;r.swallowed+=v;r.bad+=+(v<0)}
  swallow(p,c,a,k,v)
 }
 D.tick=(p,c)=>{
  const before=c.e
  tick(p,c)
  if(fish.has(c))r.absorbed+=c.e-before
 }
 M.contact=(p,c,a)=>{
  const f=p.food[a.meal]
  contact(p,c,a)
  if(!fish.has(c)||!M.ordinary(f))return
  if(a.sample==null&&a.meal>=0){r.skip++;return}
  r.samples++
  const event=M.view(c.mouth).log[0]
  if(experiment)experiment.observe(p,c,f,event)
  r.flips+=+(event.reflex!==event.spit)
  if(a.meal<0){r.spit++;r.badSpit+=+(f.payload<0)}
 }
 try{
  for(let t=1;t<=ticks;t++){
   T.advance(w)
   const live=new Set(w.basins.flatMap(p=>p.cells))
   for(const [c,x] of fish){
    if(x.dead)continue
    if(c.due===t+A.gestation)r.eggs++
    r.lived++
    if(c.body.distress>.12)r.distress++
    if(!live.has(c))x.dead=true
   }
  }
 }finally{D.swallow=swallow;D.tick=tick;M.contact=contact}
 for(const [c,x] of fish){
  const gut=c.gut.packets.reduce((n,g)=>n+g.value*(1-g.steps/D.absorption),0)
  r.alive+=+!x.dead
  r.gut+=gut
  r.net+=c.e-x.start
  r.retained+=(x.dead?0:c.e+gut)-x.start
  if(c.mouth)r.credit+=[0,1,2,3,4].reduce((v,b)=>v+M.evidence(c.mouth.contact,b),0)
 }
 r.net+=55*r.eggs;r.retained+=55*r.eggs
 assert(Math.abs(r.swallowed-r.absorbed-r.gut)<1e-6)
 return r
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(process.argv[2],process.argv[3])))
 else{
  const launch=require('node:util').promisify(require('node:child_process').execFile)
  const jobs=seeds.flatMap(seed=>modes.map(mode=>[seed,mode])),rows=[]
  let next=0
  async function worker(){
   while(next<jobs.length){
    const i=next++
    const {stdout}=await launch(process.execPath,[__filename,...jobs[i]])
    rows[i]=JSON.parse(stdout)
    console.error(...jobs[i],rows[i].samples,rows[i].bad,rows[i].alive)
   }
  }
  Promise.all(Array.from({length:6},worker)).then(()=>console.log(JSON.stringify({ticks,rows})))
 }
}
module.exports={seeds,modes,ticks,run}
