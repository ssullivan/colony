'use strict'
// Transfer only a pair of place values to a fresh copy. No odor,
// visible target, innate preference, or digestive state marks a side.
const assert=require('node:assert/strict'),fs=require('node:fs')
const P=require('./pond'),M=require('./places'),D=require('./digestion'),B=require('./body')
const I=require('./integrated'),C=require('./cognition'),H=require('./hydro')
const {paired}=require('./silver-report.cjs'),{setup}=require('./longevity-study.cjs')
const modes=['learned','erased','swapped']
const seeds=Array.from({length:12},(_,i)=>'homecoming-'+i)
const dx=46,dy=32,ticks=52,radius=16
function condition(arena,original,side){
 const c=structuredClone(original)
 const p={...arena,t:0,digestion:{...arena.digestion},relearning:{...arena.relearning}}
 c.z=32
 const values=[]
 for(const sign of [-1,1]){
  const a={shear:{}}
  D.swallow(p,c,a,1,sign===side?24:-24)
  M.meal(c,p.t,B.pressure(32),[],.5)
  const r=c.places.records[0]
  // The experimenter positions each memory. The swimmer only sees
  // two body-relative vectors of equal length at the release point.
  r.front=dx;r.side=sign*dy
  assert.equal(r.outcome,0)
  for(let i=0;i<145;i++){p.t++;D.tick(p,c)}
  assert(r.outcome*sign*side>0)
  values.push(r.outcome)
 }
 return values
}
function swim(arena,original,values,mode){
 const c=structuredClone(original)
 const p={...arena,cells:[c],t:600,training:false,currents:false,food:[],
  navigation:{...arena.navigation},hydro:{...arena.hydro}}
 Object.assign(c,{x:100,y:100,a:0,z:32,vz:0,e:20,age:240})
 Object.assign(c.body,{pressure:B.pressure(32),hunger:.85})
 c.hydro.trim=c.z
 P.calibrate(c)
 for(const [i,sign] of [-1,1].entries()){
  M.remember(c.places,120+i*145,'meal',c.body.pressure,[],.5)
  const r=c.places.records[0]
  Object.assign(r,{front:dx,side:dy*sign,outcome:mode==='erased'?0:values[mode==='learned'?i:1-i]})
 }
 const path=[[0,0,0]]
 let first=0,choice=0
 for(let i=0;i<ticks;i++){
  p.t++;H.sense(p,c)
  const a=P.decide(p,c)
  if(!i)choice=Math.sign(a.route?.side||0)
  I.commit(p,c,a);P.remember(c,a)
  const {x,y,a:heading}=c
  P.move(c,a,p)
  C.learn(p,c,a,x,y,heading,960,720)
  M.update(p,c,a,heading)
  c.age++
  const point=[c.x-100,c.y-100,c.z-32]
  path.push(point.map(x=>Math.round(10*x)/10))
  for(const sign of [-1,1])if(Math.hypot(point[0]-dx,point[1]-sign*dy,point[2])<=radius)first=sign
  if(first)break
 }
 return {choice,first,path}
}
function run(seed){
 const w=H.enable(require('./pleasure').enable(setup(seed,'long')),true),p=w.basins[0]
 p.navigation.outcomes=true
 const trials=[]
 for(const c of p.cells.filter(c=>!c.hunter).slice(0,12)){
  for(const side of [-1,1]){
   const values=condition(p,c,side)
   const row={id:c.id,side,values}
   for(const mode of modes){
    const result=swim(p,c,values,mode)
    if(trials.length>=2)delete result.path
    row[mode]=result
   }
   trials.push(row)
  }
 }
 return {seed,trials}
}
function report(rows){
 assert.equal(rows.length,seeds.length)
 for(const [i,r] of rows.entries()){
  assert.equal(r.seed,seeds[i]);assert.equal(r.trials.length,24)
  for(const [j,t] of r.trials.entries()){
   assert.equal(t.side,j%2?1:-1)
   assert.equal(t.learned.choice,t.side);assert.equal(t.swapped.choice,-t.side)
   const opposite=r.trials[j^1]
   assert.deepEqual(t.erased,opposite.erased)
   assert.deepEqual(t.swapped,opposite.learned)
   for(const mode of modes){
    const {first,path}=t[mode]
    assert([-1,0,1].includes(first))
    if(j>=2)continue
    assert(path.length<=ticks+1)
    assert.deepEqual(path[0],[0,0,0])
    // Archive coordinates are rounded to the nearest tenth.
    for(const [n,[x,y,z]] of path.entries()){
     for(const side of [-1,1]){
      const distance=Math.hypot(x-dx,y-side*dy,z)
      if(n===path.length-1&&side===first)assert(distance<=radius+.09)
      else assert(distance>=radius-.09)
     }
    }
    if(!first)assert.equal(path.length,ticks+1)
   }
  }
 }
 const hits=m=>rows.map(r=>r.trials.filter(t=>t[m].first===t.side).length/24)
 const all=rows.flatMap(r=>r.trials)
 for(const m of modes)console.log(m,[1,-1,0].map(k=>all.filter(t=>t[m].first*t.side===k).length))
 console.log('learned minus erased',paired(hits('learned'),hits('erased')))
}
function archive(rows){
 return "// Recorded swims from node return-study.cjs --run\nconst ReturnData="+JSON.stringify(rows)+"\nif(typeof module!=='undefined')module.exports=ReturnData\n"
}
if(require.main===module){
 const fresh=process.argv[2]==='--run'
 const rows=fresh?seeds.map(run):require('./return-data')
 report(rows)
 if(fresh)fs.writeFileSync('return-data.js',archive(rows))
}
module.exports={run,swim,condition,archive}
