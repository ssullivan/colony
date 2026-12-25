'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),{run}=require('./nest-study.cjs')
const base=require('./pleasure-seas.json').full,{paired}=require('./silver-report.cjs')
const args=process.argv.slice(2)
const senses=args[0]==='--senses'
if(senses)args.shift()
const [cmd,i]=args
const file=senses?'water-results.json':'hydro-results.json'
if(cmd==='--one'){
 const N=require('./nests'),enable=N.enable
 let w
 N.enable=(...args)=>{
  w=require('./hydro').enable(require('./pleasure').enable(enable(...args)),senses)
  return w
 }
 const row=run(base[i].seed,'tempo',true)
 row.motion=w.basins.map(p=>p.hydro)
 console.log(JSON.stringify(row))
}else{
 const data=cmd?base.map((_,i)=>JSON.parse(fs.readFileSync(cmd+'/'+i+'.json'))):require('./'+file)
 const sum=xs=>xs.reduce((s,x)=>s+x,0)
 assert.equal(data.length,12)
 for(const [j,r] of data.entries()){
  assert.equal(r.seed,base[j].seed);assert.equal(r.mode,'tempo')
  assert.equal(r.motion.length,3);assert.equal(r.error.length,3)
  assert(r.error.every(e=>e>=0&&e<1e-5))
  for(const [i,m] of r.motion.entries()){
   assert.equal(!!m.senses,senses)
   assert(m.ticks>0&&m.speed>0&&m.slip>0&&m.slip<m.speed)
   assert.equal(r.basins[i].need,base[j].basins[i].need)
  }
 }
 for(const k of ['adults','alive','finished','placed']){
  const stat=d=>d.map(r=>r[k]??sum(r.basins.map(b=>b[k]??0)))
  console.log(k,sum(stat(base)),sum(stat(data)),paired(stat(data),stat(base)))
 }
 if(cmd)fs.writeFileSync(file,JSON.stringify(data)+'\n')
}
