'use strict'
const assert=require('node:assert/strict')
const {setup}=require('./longevity-study.cjs'),P=require('./passage'),L=require('./longevity'),F=require('./food-web')
const seeds=L.seeds.slice(0,12),end=10000
const diet=process.env.WEB_DIET||'mixed',flexible=diet==='mixed',larger=diet==='larger'
assert(['mixed','hunt','larger'].includes(diet))
function run(seed){
 const w=F.enable(setup(seed,'long'),{flexible,larger})
 L.begin(w)
 const feeding=[]
 const history=[],min=[93,15],errors=[0,0,0],missing=[null,null]
 for(let t=1;t<=end;t++){
  P.advance(w)
  let h=0,g=0
  for(const [i,p] of w.basins.entries()){
   for(const c of p.cells)if(c.hunter)h++;else g++
   const e=F.audit(p).error
   assert(Number.isFinite(e)&&Math.abs(e)<1e-5,seed+' '+t+' '+i+' '+e)
   errors[i]=Math.max(errors[i],Math.abs(e))
   if(!(t%8))for(const a of [p.sea.algae,p.sea.debris,p.sea.nutrients])for(const v of a)assert(v>=0&&Number.isFinite(v))
  }
  if(!g)missing[0]??=t
  if(!h)missing[1]??=t
  min[0]=Math.min(g,min[0]);min[1]=Math.min(h,min[1])
  if([900,1800,3000,10000].includes(t)){
   const sum=f=>w.basins.reduce((n,p)=>n+f(p),0)
   feeding.push({t,founders:w.lifetimes.alive,adultYoung:w.lifetimes.adultYoung,births:sum(p=>p.births-p.web.initial),
    bites:sum(p=>p.digestion.bites),harmful:sum(p=>p.digestion.aversive),absorbed:sum(p=>p.digestion.absorbed),
    incidental:sum(p=>p.web.incidental),captures:sum(p=>p.hunts)})
  }
  if(!(t%250))history.push([g,h,w.lifetimes.alive,w.lifetimes.adultYoung])
  if(!(t%1000))console.error(seed,t,g,h,w.lifetimes.median,Math.max(...errors).toExponential(1))
 }
 const basins=w.basins.map((p,i)=>{
  const {phase,serial,...ledger}=p.web
  return {...ledger,...F.audit(p),maxError:errors[i]}
 })
 return {seed,flexible,larger,end,feeding,median:w.lifetimes.median,missing,min,history,basins}
}
async function study(){
 const exec=require('node:util').promisify(require('node:child_process').execFile)
 const fs=require('node:fs'),dir=process.env.WEB_CACHE
 if(dir)fs.mkdirSync(dir,{recursive:true})
 const rows=[]
 let next=0
 async function worker(){
  while(next<seeds.length){
   const i=next++,seed=seeds[i],file=dir&&dir+'/'+seed+'-'+diet+'.json'
   const saved=file&&fs.existsSync(file)
   let raw
   if(saved)raw=fs.readFileSync(file,'utf8')
   else{
    const job=exec(process.execPath,[__filename,seed])
    job.child.stderr.on('data',chunk=>process.stderr.write(chunk))
    raw=(await job).stdout
   }
   const r=JSON.parse(raw)
   assert(r.seed===seed&&r.flexible===flexible&&r.larger===larger&&r.end===end&&r.history.length===end/250)
   if(file&&!saved){
    fs.writeFileSync(file+'.tmp',raw)
    fs.renameSync(file+'.tmp',file)
   }
   rows[i]=r
  }
 }
 await Promise.all(Array.from({length:Number(process.env.WEB_WORKERS)||6},worker))
 console.log(JSON.stringify(rows))
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(process.argv[2])))
 else study().catch(e=>{console.error(e);process.exitCode=1})
}
module.exports={run,seeds,end}
