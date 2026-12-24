'use strict'

// Compile the same code twice. The reference scans all colonies in both
// phases. Compare the complete serialized states, including RNG and queues.
const fs=require('node:fs'),assert=require('node:assert/strict')
const T=require('./passage'),N=require('./anemones'),R=require('./turnover')
const {create}=require('./personal-study.cjs')
const source=fs.readFileSync(require.resolve('./anemones'),'utf8')
function compile(indexed){
 const code=indexed?source:source.replaceAll('of nearby(sys.beds,c)','of sys.beds')
 assert.equal((code.match(/of sys.beds/g)||[]).length,indexed?0:2)
 const box={}
 Function('module','require',code)(box,require)
 return box.exports
}
const variants=[compile(false),compile(true)]
const make=()=>N.enable(create(process.argv[2]||'sun-curl'),'witness')
const first=make(),second=make()
R.cycle(first);R.cycle(second)
const times=[[],[]],worlds=[first,second],calls=[0,0]
function step(i,t){
 let ms=0
 for(const name of ['plan','contact']){
  N[name]=(...args)=>{
   const start=performance.now()
   const v=variants[i][name](...args)
   ms+=performance.now()-start;calls[i]++
   return v
  }
 }
 T.advance(worlds[i])
 if(t>=60)times[i].push(ms)
}
for(let t=0;t<200;t++){
 if(t===100)for(const w of worlds)for(const p of w.basins)R.swap(p.anemones,p.t)
 step(t%2,t);step(1-t%2,t)
 if(t%40===39)assert.equal(JSON.stringify(first)===JSON.stringify(second),true)
}
assert.equal(calls[0],calls[1])
for(const [i,values] of times.entries()){
 const median=values.sort((a,b)=>a-b)[values.length>>1]
 console.log(i?'Local':'All',calls[i],'calls · median anemone planning and contact',median.toFixed(3),'ms per three-basin tick')
}
console.log('All five full-state comparisons passed')
