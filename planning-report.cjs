'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),J=require('./planning-trial.cjs')
const {seeds}=require('./century-study.cjs')
function replay(){
 // One predetermined body from the study. Keep unsuccessful swims too.
 const pool=J.pool('inlet-1',4),c=pool.cells[0],practice=J.practice(pool,c)
 const examples={}
 for(const course of ['close','fork','clear']){
  const out=examples[course]={}
  for(const mode of ['planning','oneStroke','map','deliberate','swap']){
   if(mode==='swap'&&course!=='fork')continue
   const {forms,frames,arrived,bumps,back}=J.swim(pool,c,practice,mode,{course,heading:.14,side:1,size:.14*18,record:true})
   out.forms=forms
   out[mode]={arrived,bumps,back,frames:frames.map(f=>f.map(x=>typeof x==='number'?+x.toFixed(3):x))}
  }
 }
 return examples
}
function summary(dir){
 const read=(mode,seed)=>{
  const row=JSON.parse(fs.readFileSync(dir+'/'+mode+'-'+seed+'.json'))
  assert.equal(row.seed,seed)
  if(mode!=='flume')assert(row.mode===mode&&row.ticks===900)
  return row
 }
 const flume=Array.from({length:8},(_,i)=>read('flume','inlet-'+(i+1)))
 const oceans=['planning','oneStroke'].flatMap(mode=>seeds.map(seed=>read(mode,seed)))
 const sum=(out,row)=>{for(const k of Object.keys(row))out[k]=(out[k]||0)+row[k]}
 const trials={},seas={}
 for(const row of flume)for(const [course,group] of Object.entries(row.results))
  for(const [mode,result] of Object.entries(group))sum((trials[course]??={})[mode]??={},result)
 for(const row of oceans){
  const out=seas[row.mode]??={hunters:{},grazers:{}}
  sum(out.hunters,{...row.huntersPlanning,alive:row.alive900})
  sum(out.grazers,{...row.grazersPlanning,alive:row.grazerFounders})
 }
 return {trials,seas,flume,oceans}
}
if(process.argv[2]==='replay')console.log('const Detours103='+JSON.stringify(replay()))
else console.log(JSON.stringify(summary(process.argv[2]),null,1))
