'use strict'
// The trained model is in control. Count first decisions where its
// estimate changes whether the swimmer would wait at this exact moment.
const {run}=require('./shell-seas.cjs'),{seeds}=require('./field-record.cjs'),W=require('./wayfinding')
const fs=require('node:fs'),assert=require('node:assert/strict')
function trial(i){
 const finish=W.finish
 const info={opportunities:0,waits:0,personal:0,scored:0,loss:0,clear:0}
 const fish=new Set()
 W.finish=function(p,c,a){
  const view=a.visibility
  if(a.journey&&(a.look?.skip||a.look?.age===1)){
   fish.add(c)
   info.opportunities++
   if(!a.look.skip)info.waits++
   const fixedWait=view.field.base>=.25||c.imagine.scout?.skips>=4
   if(fixedWait!==!a.look.skip)info.personal++
  }
  const totals=p.imagination.travel
  const loss=totals.trendError,scored=totals.scored,clear=totals.clearings
  finish(p,c,a)
  if(!c.gen){
   info.scored+=totals.scored-scored
   info.loss+=totals.trendError-loss
   info.clear+=totals.clearings-clear
  }
 }
 try{
  const r=run(seeds[i+12],'tracks','field','fork')
  return {seed:r.seed,...info,fish:fish.size,blocked:r.route_blocked,completed:r.route_completed,
   interrupted:r.route_interrupted,improved:r.route_improved,started:r.route_starts}
 }finally{W.finish=finish}
}
const dir=process.argv[2]
if(dir==='--one')console.log(JSON.stringify(trial(+process.argv[3])))
else{
 const rows=dir?seeds.slice(12).map((_,i)=>JSON.parse(fs.readFileSync(dir+'/'+i+'.json'))):require('./field-live.json')
 assert.deepEqual(rows.map(r=>r.seed),seeds.slice(12))
 for(const r of rows){
  assert(r.scored>=r.clear&&r.loss<=10000*r.scored&&r.improved<=r.completed)
  assert(r.waits===r.started&&r.opportunities<=r.blocked&&r.fish<=r.opportunities)
  for(const n of Object.values(r).slice(1))assert(Number.isInteger(n)&&n>=0)
 }
 if(dir)fs.writeFileSync('field-live.json',JSON.stringify(rows,null,1)+'\n')
 for(const k of Object.keys(rows[0]).slice(1))console.log(k,rows.reduce((n,r)=>n+r[k],0))
 console.log('mean error',rows.reduce((n,r)=>n+r.loss/(10000*r.scored),0)/12)
}
