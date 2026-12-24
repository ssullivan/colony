'use strict'

const assert=require('node:assert/strict')
const T=require('./passage'),U=require('./undertow'),P=require('./pond'),H=require('./habitat')
const {create}=require('./passage-study.cjs')
const near=(x,y)=>assert(Math.abs(x-y)<1e-10,x+' != '+y)
const w=U.enable(create('estuary',true))
const [a,b]=w.basins
{
 const c={x:320,y:260,z:63,a:0}
 const p={...a,basin:{...a.basin,flow:1,swell:0}}
 const [forward,side]=U.sense(p,c)
 assert(forward>.75);near(side,0)
 // Depth, basin, time and position alone do not distinguish equal shear.
 const other={...b,t:815,basin:{...b.basin,flow:-1,swell:0}}
 assert.deepEqual(U.sense(other,{...c,x:673,y:510,z:90}),[forward,side])
 const [u,v]=U.sense(p,{...c,a:Math.PI/2})
 near(u,0);near(v,-forward)
 const current=H.water(p,c,c.z)
 const off={...p,currents:false}
 assert(U.sense(off,c).every(x=>x===0))
 const obj={...c},baseline={...c}
 H.drift(p,obj,7);H.drift({...p,anticipation:null},baseline,7)
 near(obj.x-baseline.x,current.x);near(obj.y-baseline.y,current.y)
 assert(H.stream(p,30).x>0&&H.stream(p,170).x<0)
 w.open=false;T.tide(w)
 assert(U.sense(a,c).every(x=>x===0))
 w.open=true;T.tide(w)
}
{
 const m=structuredClone(a.cells[0].line),stats=U.metric()
 const update=(x,frozen)=>U.learn(m,U.predict(m,[x,0]),stats,frozen)
 for(let i=0;i<40;i++)update(.7)
 assert.equal(m.score.n,0)
 assert.deepEqual(m.banks[0].weights,[1,1])
 update(-.7)
 assert.equal(m.score.n,1)
 near(m.score.model,1.4**2)
 assert.equal(m.score.turns,1);assert.equal(m.score.calls,0)
 assert.notDeepEqual(m.banks[0].weights,[1,1])
 const fit=structuredClone(m.banks)
 for(let i=0;i<80;i++)update(.2,true)
 assert.deepEqual(m.banks,fit)
 assert.equal(stats.n,21)
 assert.deepEqual(m.score,stats)
}
// Hold the animal in a new test current with noisy yaw and an unseen period.
{
 const m=structuredClone(b.cells[0].line),stats=U.metric()
 for(let i=0;i<1400;i++){
  m.yaw=Math.round(Math.sin(i/19)*300)/128
  const x=.85*Math.sin(i*2*Math.PI/437)
  const sensors=U.rotate(x,0,-m.yaw)
  const q=U.predict(m,sensors)
  near(q.x,x);near(q.y,0)
  U.learn(m,q,stats,false)
 }
 assert(stats.model<stats.linear&&stats.linear<stats.hold)
 assert(stats.hits>10)
 assert.equal(m.history.length,64)
}
{
 for(let i=0;i<147;i++)T.advance(w)
 const snapshot=structuredClone(w)
 let deep=false,hybrid=false,move=false
 for(const p of w.basins)for(const c of p.cells){
  const a=P.decide(p,c)
  const other=mode=>P.decide({...p,anticipation:{...p.anticipation,mode}},c)
  const hold=other('hold')
  assert.deepEqual(hold.inputs,a.inputs)
  if(a.integration.next.asleep)continue
  deep||=a.deep.features.some((v,i)=>v!==hold.deep.features[i])
  hybrid||=a.integration.state.some((v,i)=>v!==hold.integration.state[i])
  move||=['turn','dive','thrust'].some(k=>Math.abs(a[k]-hold[k])>.001)
 }
 assert(deep&&hybrid&&move)
 assert.deepEqual(w,snapshot)
 for(const q of snapshot.basins)P.initializeBrains(q)
 for(let i=0;i<65;i++){T.advance(w);T.advance(snapshot)}
 assert.deepEqual(w,snapshot)
 const c=a.cells.find(c=>c.line.score.n>0)
 const child={id:a.basin.nextId}
 U.hatch(a,child,c)
 assert.deepEqual(child.line.banks[0].weights,[1,1])
 assert.equal(child.line.score.n,0)
 assert(child.line.genes.filter(([k,v],i)=>k===c.line.genes[i][0]&&Math.abs(v-c.line.genes[i][1])<=.1).length>=18)
 const m=c.line
 c.x=a.basin.x;c.y=a.basin.y;c.z=a.basin.z
 T.exchange(w)
 assert(b.cells.includes(c)&&c.line===m)
 const before=structuredClone(m.banks)
 U.commit(b,c,{heading:c.a,integration:{next:{asleep:true}}})
 assert(!m.queue.length&&!m.history.length&&!m.clock)
 assert.deepEqual(m.banks,before)
 U.commit({...b,memory:false},c,{heading:c.a,integration:{next:{asleep:false}}})
 assert.deepEqual(m.banks,child.line.banks)
}
console.log('Shear, sensory isolation, causal prediction, generalization, both neural paths, sleep, migration, inheritance and replay passed')
