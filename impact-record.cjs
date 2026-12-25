'use strict'
const {run}=require('./shell-seas.cjs'),I=require('./impact'),H=require('./hydro'),P=require('./pond')
const fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict')
const seeds=['train','test'].flatMap(k=>Array.from({length:12},(_,i)=>'shoal-turn-'+k+'-'+i))
const wrap=(d,w)=>d-w*Math.round(d/w)
// Isolate all physics writes, including gas exchange, contact and banking.
// Each body holds its final commands for five strokes in the same water.
// No neighbors or new goals intervene in the detached experiment.
function detached(pool,fish,a,command){
 const c={...fish,body:{...fish.body},rim:structuredClone(fish.rim),bank:fish.bank&&{...fish.bank},
  hydro:{...fish.hydro,flow:fish.hydro.flow.slice(),touch:structuredClone(fish.hydro.touch)},
  pain:structuredClone(fish.pain),warning:null}
 const p={...pool,ledges:{...pool.ledges},hydro:{...pool.hydro,optic:null},film:null,
  physiology:{...pool.physiology},sea:{...pool.sea,demand:new Float64Array(pool.sea.demand.length)}}
 const action={stride:a.stride}
 I.apply(action,command)
 return {c,p,action}
}
function project(pool,fish,a,command){
 const {c,p,action}=detached(pool,fish,a,command)
 const u=Math.cos(c.a),v=Math.sin(c.a),path=[]
 for(let k=0;k<I.horizon;k++){
  P.move(c,action,p)
  const x=wrap(c.x-fish.x,1440),y=wrap(c.y-fish.y,720)
  path.push([x*u+y*v,y*u-x*v,c.z-fish.z,c.rim.bumps-fish.rim.bumps,c.pain.hits-fish.pain.hits])
  p.t++;c.age++
 }
 return path
}
function trial(seed){
 const old=H.optic.plan,events=[]
 H.optic.plan=(p,c,a)=>{
  old(p,c,a)
  if(!I.eligible(c,a))return
  const x=I.senses(c,a),cmd=I.options(a)
  const paths=cmd.map(q=>project(p,c,a,q))
  events.push({id:c.id,t:p.t,x,cmd,paths})
 }
 try{
  const r=run(seed,'tracks','fieldFixed','fork')
  return {seed,events,bumps:r.route_bumps,alive:r.alive,meals:r.route_meals}
 }finally{H.optic.plan=old}
}
function read(dir,i){
 const r=JSON.parse(zlib.gunzipSync(fs.readFileSync(dir+'/'+i+'.json.gz')))
 assert.equal(r.seed,seeds[i]);return r
}
if(require.main===module){
 const [dir,i]=process.argv.slice(2)
 assert(seeds[i]&&dir)
 const r=trial(seeds[i])
 const raw=JSON.stringify(r,(_,v)=>typeof v==='number'?Math.round(v*1e5)/1e5:v)
 assert(!raw.includes('null'))
 fs.writeFileSync(dir+'/'+i+'.json.gz',zlib.gzipSync(raw))
 console.log(r.seed,r.events.length,'approaches, baseline hits',r.events.filter(e=>e.paths[0].at(-1)[3]).length)
}
module.exports={seeds,read,trial,project,detached}
