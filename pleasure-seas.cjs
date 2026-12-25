'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),L=require('./pleasure')
const {paired}=require('./silver-report.cjs'),{run}=require('./nest-study.cjs')
const control=require('./tempo-results.json').tempo
const [, ,cmd,i,mode]=process.argv
if(cmd==='--one'){
 assert(control[i]&&['full','feel'].includes(mode))
 const N=require('./nests'),enable=N.enable
 let basins
 N.enable=(...args)=>{
  const w=L.enable(enable(...args),mode)
  basins=w.basins
  return w
 }
 const r=run(control[i].seed,'tempo',true)
 r.centres=basins.map(p=>p.pleasure)
 console.log(JSON.stringify(r))
}else{
 const data=cmd?Object.fromEntries(['full','feel'].map(k=>[k,control.map((_,j)=>JSON.parse(fs.readFileSync(cmd+'/'+j+'-'+k+'.json')))])):require('./pleasure-seas.json')
 const sum=xs=>xs.reduce((s,n)=>s+n,0)
 const all={...data,off:control}
 const stat=(k,name)=>all[k].map(r=>r[name]??sum(r.basins.map((b,j)=>b[name]??r.centres?.[j][name]??0)))
 for(const k of ['full','feel','off']){
  assert.equal(all[k].length,12)
  for(const [j,r] of all[k].entries()){
   assert.equal(r.mode,'tempo');assert.equal(r.seed,control[j].seed)
   assert.equal(r.basins.length,3)
   assert.equal(r.error.length,3);assert(r.error.every(v=>v>=0&&v<1e-5))
   for(const [i,b] of r.basins.entries()){
    assert.equal(b.need,control[j].basins[i].need)
    if(k==='off')continue
    const s=r.centres[i]
    assert.equal(s.mode,k)
    assert(s.meals>0&&s.food>0&&s.food<=s.meals&&s.relief>=0&&s.rest>=0)
    assert(k==='feel'?s.lessons===0:s.lessons>0&&s.lessons<=s.meals)
   }
  }
  console.log(k,Object.fromEntries(['meals','lessons','food','rest','relief','adults','alive','finished'].map(name=>[name,sum(stat(k,name))])))
 }
 for(const [a,b] of [['full','off'],['full','feel'],['feel','off']]){
  console.log(a+' minus '+b,Object.fromEntries(['adults','alive','finished'].map(name=>[name,paired(stat(a,name),stat(b,name))])))
 }
 if(cmd)fs.writeFileSync('pleasure-seas.json',JSON.stringify(data)+'\n')
}
