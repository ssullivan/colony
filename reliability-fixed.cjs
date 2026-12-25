'use strict'
// One isolated process per world. Preserve each observation and the
// entire decision rule. Restore just the predictor weights after contact.
const assert=require('node:assert/strict'),fs=require('node:fs')
const V=require('./reliability'),{paired}=require('./silver-report.cjs')
if(process.argv[2]==='--one'){
 const learn=V.learn
 V.learn=(ctx,...args)=>{
  learn(ctx,...args)
  ctx.reliability.weights=V.prior.slice()
 }
 const {run,seeds}=require('./reliability-seas.cjs')
 console.log(JSON.stringify({...run(seeds[Number(process.argv[3])],'adaptive'),mode:'fixed'}))
}else{
 const dir=process.argv[2]
 const fixed=dir?Array.from({length:12},(_,i)=>({...JSON.parse(fs.readFileSync(dir+'/'+i+'.json')),mode:'fixed'})):require('./reliability-fixed.json')
 const adaptive=require('./reliability-seas.json').filter(r=>r.mode==='adaptive')
 assert.equal(fixed.length,12)
 for(const [i,r] of fixed.entries()){
  assert.equal(r.seed,adaptive[i].seed)
  assert.equal(r.mode,'fixed')
  assert(r.repeats>0&&r.loss===r.fixedLoss)
 }
 for(const k of ['visits900','stings900','net','alive','adults']){
  const rows=[fixed,adaptive].map(data=>data.map(r=>r[k]))
  console.log(k,rows.map(xs=>xs.reduce((a,b)=>a+b,0)),paired(rows[1],rows[0]))
 }
 if(dir)fs.writeFileSync('reliability-fixed.json',JSON.stringify(fixed)+'\n')
}
