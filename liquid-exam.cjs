'use strict'
// Optional diagnostic for the external fish school. Practice only.
// Run each edition in a separate process. The school loads its own
// detached colony-vXX folder, so this cannot change a live swimmer.
const path=require('node:path'),root=process.argv[2]
if(!root||!process.env.EDITION)throw Error('Use EDITION=v82 node liquid-exam.cjs path-to-school-copy')
const load=name=>require(path.resolve(root,name+'.js'))
const T=load('tank'),K=load('tasks'),{enter}=load('fish')
const places=T.at('places'),update=places.update
const meal=c=>c.places.records.find(r=>r.kind==='meal')
let counts,last
T.hooks.peek=(p,c,a)=>{
 if(!counts)return
 last={x:c.x,y:c.y,r:meal(c)}
 counts.strokes++
 if(last.r)counts.held++
 if(a.journey)counts.planning++
}
places.update=(p,c,a,h)=>{
 update(p,c,a,h)
 if(!counts)return
 const d=Math.hypot(c.x-last.x,c.y-last.y)
 if(d<.2){
  counts.stuck++
  counts.travel+=d
  counts.estimated+=Math.hypot(c.hydro.eye.forward,c.hydro.eye.side)
 }
 if(last.r&&!meal(c)){
  counts.lost++
  if(p.t-last.r.at>960)counts.expired++
 }
}
function run(task,seed){
 counts=null
 const study=task.study(seed,'adaptive+solid')
 counts={seed,trials:0,missing:0,lost:0,expired:0,strokes:0,held:0,planning:0,stuck:0,travel:0,estimated:0,right:0,arrivals:0}
 for(const s of study){
  counts.trials++
  if(!meal(s.p.cells[0]))counts.missing++
  const r=task.test([s],()=>enter('colony',{}))
  if(r.raw>0)counts.right++
  counts.arrivals+=r.found
 }
 return counts
}
const result={}
for(const name of ['blocked','blocked3']){
 result[name]=['reef-00','reef-01','reef-02'].map(seed=>run(K[name],seed))
}
console.log(JSON.stringify(result,null,1))
