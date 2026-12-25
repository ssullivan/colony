'use strict'
// Collect only founder observations from the v78 policy. Each time
// series is broken at a skipped observation or change of basin.
const {run}=require('./shell-seas.cjs'),W=require('./wayfinding')
const assert=require('node:assert/strict'),fs=require('node:fs'),zlib=require('node:zlib')
const seeds=['train','test'].flatMap(k=>Array.from({length:12},(_,i)=>'field-'+k+'-'+i))
function record(seed){
 const traces=[],last=new WeakMap()
 const observe=W.observe
 W.observe=function(p,c,a){
  observe(p,c,a)
  if(c.gen||!a.visibility)return
  const {bin,forecast}=a.visibility,{light,contrast}=c.hydro.skin
  const row=[bin,Math.round(64*light),Math.round(64*contrast),Math.round(64*c.body.pressure),Math.round(10000*forecast)]
  let s=last.get(c)
  if(!s||s.pool!==p||s.t+1!==p.t){
   const trace={id:c.id,at:p.t,rows:[]}
   traces.push(trace);s={trace,pool:p};last.set(c,s)
  }
  s.trace.rows.push(row);s.t=p.t
 }
 try{
  const result=run(seed,'tracks','school','fork')
  assert.equal(result.route_students,93)
  return {seed,traces,blocked:result.route_blocked}
 }finally{W.observe=observe}
}
function read(dir,i){
 const x=JSON.parse(zlib.gunzipSync(fs.readFileSync(dir+'/'+i+'.json.gz')))
 assert.equal(x.seed,seeds[i]);return x
}
if(require.main===module){
 const [dir,index]=process.argv.slice(2)
 if(!dir||!seeds[index])throw Error('Pass output directory and an index from 0 to 23')
 const data=record(seeds[index])
 fs.writeFileSync(dir+'/'+index+'.json.gz',zlib.gzipSync(JSON.stringify(data)))
 console.log(data.seed,data.traces.length,'segments')
}
module.exports={seeds,read,record}
