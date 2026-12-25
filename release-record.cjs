'use strict'
const {seeds,detached}=require('./impact-record.cjs'),{run}=require('./shell-seas.cjs')
const H=require('./hydro'),P=require('./pond'),I=require('./impact'),R=require('./release-touch')
const fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict')
// Only the recorder can use the pool to resolve hypothetical actions.
// A renewed touch is a mechanical impulse on the skin during this stroke.
function stroke(pool,fish,a,cmd){
 const {p,c,action}=detached(pool,fish,a,cmd)
 P.move(c,action,p)
 return [+c.hydro.touch.raw.some(v=>v>0),+(c.pain.hits>fish.pain.hits),
  +(c.rim.bumps>fish.rim.bumps)]
}
function trial(i){
 const seed=seeds[i],plan=I.plan,move=H.move
 const events=[],last=new WeakMap(),seen=new WeakMap(),audit={strokes:0,hits:0,repeats:0,back:0,
  pain:0,nearChange:0,byReason:{},repeatReason:{},renewed:0}
 let projecting=false
 I.plan=(p,c,a)=>{
  plan(p,c,a)
  if(c.hunter)return
  const why=R.reason(c,a)
  seen.set(c,{why,back:c.rim.back>0,changed:a.impact?.index?c.age:seen.get(c)?.changed})
  if(why!=='ready')return
  const cmd=R.options(a),x=R.senses(c)
  projecting=true
  const y=cmd.map(q=>stroke(p,c,a,q))
  projecting=false
  events.push({id:c.id,t:p.t,x,cmd,y})
 }
 H.move=(p,c,a,...rest)=>{
  if(c.hunter||projecting)return move(p,c,a,...rest)
  const prior=c.rim.bumps,pain=c.pain.hits,{why,back,changed}=seen.get(c)
  move(p,c,a,...rest)
  audit.strokes++
  audit.pain+=+(c.pain.hits>pain)
  if(c.hydro.touch.raw.some(v=>v>0))audit.renewed++
  if(c.rim.bumps===prior)return
  audit.hits++;audit.back+=+back
  audit.nearChange+=+(c.age-changed<5)
  const bump=o=>o[why]=(o[why]||0)+1
  bump(audit.byReason)
  if(last.get(c)===c.age-1){audit.repeats++;bump(audit.repeatReason)}
  last.set(c,c.age)
 }
 try{
  const r=run(seed,'tracks','impact','fork')
  if(i>=12){
   const v=require('./impact-live.json')[i]
   for(const [k,x] of Object.entries({contacts:audit.hits,pain:audit.pain,alive:r.alive}))assert.equal(x,v[k])
  }
  return {seed,audit,events}
 }finally{I.plan=plan;H.move=move}
}
function read(dir,i){
 const row=JSON.parse(zlib.gunzipSync(fs.readFileSync(dir+'/'+i+'.json.gz')))
 assert.equal(row.seed,seeds[i]);return row
}
if(require.main===module){
 const [dir,i]=process.argv.slice(2)
 assert(dir&&seeds[i])
 const r=trial(+i),raw=JSON.stringify(r,(_,v)=>typeof v==='number'?Math.round(v*1e5)/1e5:v)
 assert(!raw.includes('null'))
 fs.writeFileSync(dir+'/'+i+'.json.gz',zlib.gzipSync(raw))
 console.log(i,r.events.length,r.audit.hits,r.audit.repeats,r.audit.byReason.ready)
}
module.exports={seeds,stroke,trial,read}
