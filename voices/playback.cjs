'use strict'
const {setup}=require('../fitness-study.cjs'),R=require('../living-reef'),P=require('../pond')
const {create}=require('./recorder'),{run}=require('./chamber'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
function find(i){
 const seed='signal-water-'+i,p=R.enable(setup(seed)).basins[0],rec=create()
 const quiet=new Map()
 for(let t=0;t<640;t++){
  P.step(p,null,rec)
  for(let j=rec.records.length-1;j>=0;j--){
   const e=rec.records[j]
   if(e.t!==p.t)break
   if(e.hunter||e.kind==='scent')continue
   const key=e.id+'-'+e.kind
   if(!e.state[1]){quiet.set(key,e);continue}
   const c=p.cells.find(c=>!c.hunter&&c.id!==e.id&&!c.temporal.asleep)
   if(!c)continue
   const before=JSON.stringify(p),q=run(p,c,e,rec.records)
   assert.equal(before===JSON.stringify(p),true)
   const [silent,play]=q.rows
   const last=quiet.get(key)
   let control=null
   if(last){
    const alt=run(p,c,last,[last])
    control={t:last.t,band:last.band,power:last.power,duration:last.duration,peak:alt.rows[1].peak,
     first:alt.rows[1].first.map((v,k)=>v-alt.rows[0].first[k])}
    assert.deepEqual(alt.rows[0].first,silent.first)
   }
   return {seed,t:p.t,id:e.id,kind:e.kind,band:e.band,power:e.power,duration:e.duration,receiver:c.id,
    control,heard:q.heard,first:play.first.map((v,k)=>v-silent.first[k]),peak:play.peak,lessons:q.lessons,learning:q.learning}
  }
 }
 return {seed,t:null}
}
function summarize(rows){
 assert.equal(rows.length,12)
 rows.forEach((r,i)=>assert.equal(r.seed,'signal-water-'+(i+1)))
 const trials=rows.filter(r=>r.t),heard=trials.filter(r=>r.heard>.01)
 const paired=heard.filter(r=>r.control)
 console.log('Same-sender controls / changed / increased thrust and turned away',paired.length,
  paired.filter(r=>r.control.peak>=.001).length,paired.filter(r=>r.control.first[1]>.01&&r.control.first[0]<-.01).length)
 console.log('Predator context / received / changed / increased thrust and turned away / completed at least two lessons / third response changed',
  trials.length,heard.length,heard.filter(r=>r.peak>=.001).length,heard.filter(r=>r.first[1]>.01&&r.first[0]<-.01).length,
  heard.filter(r=>r.lessons>=2).length,heard.filter(r=>r.learning>=.001).length)
}
const arg=process.argv[2]
if(!arg)summarize(require('./playback.json'))
else if(/^\d+$/.test(arg))console.log(JSON.stringify(find(+arg)))
else{
 const rows=Array.from({length:12},(_,i)=>JSON.parse(fs.readFileSync(path.join(arg,i+1+'.json'),'utf8')))
 summarize(rows)
 fs.writeFileSync(path.join(__dirname,'playback.json'),JSON.stringify(rows,null,1)+'\n')
}
