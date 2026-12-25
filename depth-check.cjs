'use strict'
process.env.COLONY_WIDTH='1440'
const assert=require('node:assert/strict')
const F=require('./frontier'),P=require('./pond'),D=require('./digestion'),L=require('./life-history'),B=L.loop
const w=F.start('delta','adaptive'),source=w.basins[0],founder=source.cells.find(c=>c.hunter)
const close=(a,b)=>assert(Math.abs(a-b)<1e-9,a+' != '+b)
const copy=()=>structuredClone(founder)
const single={strength:.64,front:.5,side:.1,z:1,dist:30,taste:.3}
function view(c,tied,forecast=true){
 const targets=tied?[{...single},{...single,side:-.1}]:[{...single}]
 const thought={forecast}
 B.compare(c,targets,4,c.memory,thought)
 assert(thought.passes>=1&&thought.passes<=4)
 return {targets,thought,integration:{next:{asleep:false}}}
}
// The learner sees opposite synthetic payoffs for the same views.
// No reward rule used here is installed in the sea.
function train(reverse,fish=founder){
 const c=structuredClone(fish)
 for(let i=0;i<1024;i++){
  c.age=i
  const tied=!!(i%2),a=view(c,tied)
  a.progress=((a.thought.passes>1)===tied)!==reverse?1:-1
  const energy=c.e
  B.commit(source,c,a)
  close(energy-c.e,.0002*a.thought.passes*(1+a.targets.length))
  B.progress(c,a)
 }
 return c
}
function rates(c){
 const result=[0,0]
 for(let i=0;i<512;i++){
  c.age=2000+i
  for(let j=0;j<2;j++)result[j]+=+(view(c,j).thought.passes>1)/512
 }
 return result
}
const normal=train(false),reverse=train(true)
const easy=rates(normal),hard=rates(reverse)
console.log('Probability of continuing on single and close views',{initial:rates(copy()),normal:easy,reversed:hard})
assert(easy[0]<hard[0]&&easy[1]>hard[1])
assert(easy[0]<easy[1]&&hard[0]>hard[1])
reverse.loop100.gate.w.fill(0)
assert.deepEqual(rates(reverse),rates(copy()))
if(process.argv.includes('--cohort')){
 const rows=w.basins.flatMap(p=>p.cells).map(fish=>{
  const initial=rates(structuredClone(fish))
  const standard=rates(train(false,fish)),swapped=rates(train(true,fish))
  const frozen=structuredClone(fish)
  frozen.loop100.gate.fixed=true
  assert.deepEqual(rates(train(true,frozen)),initial)
  return {id:fish.id,role:fish.hunter?'hunter':'grazer',initial,standard,swapped}
 })
 const average=key=>[0,1].map(i=>rows.reduce((s,row)=>s+row[key][i],0)/rows.length)
 const summary={seed:'delta',train:1024,probePerView:512,initial:average('initial'),standard:average('standard'),
  swapped:average('swapped'),reversed:rows.filter(r=>r.standard[0]<r.standard[1]&&r.swapped[0]>r.swapped[1]).length}
 console.log(summary)
 require('node:fs').writeFileSync('depth-reversal.json',JSON.stringify({...summary,rows},null,2)+'\n')
}
const child={id:founder.id+1000,hunter:true}
L.hatch(source,child,normal)
assert(child.loop100.gate.w.every(x=>x===0)&&child.loop100.gate.trace.every(x=>x===0))
assert.notEqual(child.loop100.gate.prior,normal.loop100.gate.prior)
{
 const c=copy(),g=c.loop100.gate
 const r=view(c,true)
 assert(!r.thought.outlook)
 c.personal.queue=[{value:[0,.4,.1,0,0,0]}]
 c.personal.loss.fill(.09)
 const a=view(c,true)
 assert.deepEqual(a.thought.outlook,[1,.4])
 assert.equal(view(c,true,false).thought.outlook,null)
 g.blind=true
 assert.deepEqual(view(c,true).thought,r.thought)
 g.blind=false
 const before=JSON.stringify(c)
 assert.deepEqual(view(c,true),a)
 assert.equal(JSON.stringify(c),before)
 // A forced early exit has exactly the corresponding fixed-depth output.
 for(let age=0;age<100;age++){
  c.age=age
  const action=view(c,true),fixed=[{...single},{...single,side:-.1}]
  B.compare({...c,loop100:{...c.loop100,gate:null}},fixed,action.thought.passes,c.memory)
  assert.deepEqual(action.targets,fixed)
 }
 for(const setting of [{frozen:true},{memory:false},{reinforce:false},{}]){
  g.fixed=!Object.keys(setting).length
  const a=view(c,true)
  a.progress=1
  B.commit({...source,...setting},c,a)
  B.progress(c,a)
  assert(g.w.every(x=>x===0)&&g.trace.every(x=>x===0))
 }
}
{
 const p=structuredClone(source),c=p.cells.find(c=>c.hunter),pod=p.food.find(f=>f.pod)
 p.cells=[c];p.food=[pod];p.web.shoal.fish=[]
 Object.assign(c,{x:1000,y:340,z:20,a:0,age:700})
 Object.assign(pod,{x:1008,y:340,z:20})
 const before=JSON.stringify(c),a=P.decide(p,c)
 assert.equal(before,JSON.stringify(c))
 assert.equal(a.meal,0)
 assert.deepEqual(P.decide(p,c).thought,a.thought)
 const g=c.loop100.gate
 B.commit(p,c,a)
 D.swallow(p,c,a,4,26)
 c.gut.packets.at(-1).organic=26
 assert(g.trace.every(x=>x===0))
 for(let t=0;t<30;t++)D.tick(p,c)
 assert(g.w.every(x=>x===0))
 for(let t=0;t<75;t++)D.tick(p,c)
 assert(g.w.some(Boolean)&&g.meals===1)
 const clone=JSON.parse(JSON.stringify(c))
 assert.deepEqual(view(clone,true),view(c,true))
 B.commit({...p,memory:false},c,a)
 assert(g.w.every(x=>x===0)&&g.trace.every(x=>x===0))
 p.food=[];p.ledges.fringe=null
 const none=P.decide(p,c),energy=c.e
 B.commit(p,c,none)
 assert(!none.thought&&c.e===energy)
}
assert.equal(F.discover(w,274,74).life100.mode,'adaptive')
console.log('Depth, real early exit, synthetic reward reversal, world input, payment, controls, delay, reset and replay passed')
