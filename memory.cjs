'use strict'
const assert=require('node:assert/strict')
const N=require('./pain'),W=require('./warning'),A=require('./associations'),T=require('./twins')
const H=require('./habitat'),R=require('./regions'),G=require('./grounds'),P=require('./pond')
const {habitat}=require('./reach.cjs'),M=require('./passage'),S=require('./pursuit'),U=require('./nursery')
const make=()=>S.enable(N.enable(habitat('delta')),'blend')
const w=W.enable(G.enable(U.seed(make(),'haven')),'mix'),p=w.basins[0],c=p.cells.find(c=>!c.hunter)
{
 const world=JSON.stringify(w)
 const r=T.compare(p,c)
 assert.deepEqual(r.episodes,[3,3,3])
 assert.equal(JSON.stringify(w),world)
 const [hit,safe,other]=r.rows.intact
 assert(hit[0].risk>.3&&!hit[1].risk)
 assert(!safe[0].risk&&!safe[1].risk&&!other[0].risk&&other[1].risk>.3)
 assert.equal(r.rows.both[0][0].risk,0)
 assert.equal(r.rows.transfer[0][0].risk,hit[0].risk)
 const v=T.train(p,c,1,0,0,160)
 assert(v.warning.context.events.length===1&&v.warning.context.links.length===1)
 const gru=v.temporal.memory.slice(0,16)
 assert(v.temporal.memory.slice(16).some(Boolean))
 T.cut(v,'ssm')
 assert.deepEqual(v.temporal.memory.slice(0,16),gru)
 assert(!v.temporal.memory.slice(16).some(Boolean))
 const probe=T.probe(p,v,0,'mix')
 assert(probe.turn<0)
 T.cut(v,'episode')
 assert(v.warning.context.links.length&&!v.warning.context.events.length)
 T.cut(v,'odor')
 assert.equal(T.probe(p,v,0,'mix').risk,0)
 W.hatch(v)
 assert.deepEqual(v.warning.context,A.hatch())
}
{
 const wall=p.ledges.walls[0]
 const v=structuredClone(c)
 Object.assign(v,{x:wall.x-25,y:wall.y,z:135,a:0,pitch:0})
 const q=W.sense(p,v)
 assert(q[0]>.5&&q.slice(1).every(x=>!x))
 v.a=Math.PI/2
 assert(W.sense(p,v)[2]>.5)
 v.a=0;v.z=wall.z
 assert(W.sense(p,v)[0]<q[0]) // The two lips remain within sensor range.
 v.x=80;v.y=80;v.z=176
 assert(W.sense(p,v)[5]>.8)
 v.z=115;v.x=H.rocks[0][0];v.y=H.rocks[0][1]
 assert(W.sense(p,v)[5]>.5)
 const n=Array(24).fill(0)
 for(const cond of [{memory:false},{forecast:false},{pain:{mode:'silent'}},{pain:{mode:'pooled'}}]){
  assert(!W.read({...p,...cond},v,n))
 }
 const a={warning:W.read(p,v,n),integration:{next:{},sky:{}}}
 N.strike(v,0,0,1,2)
 W.commit(p,v,a)
 const m=v.warning
 assert(m.weights[5]>.3&&m.context.pulses===1)
 const before=structuredClone(m.context)
 W.commit({...p,frozen:true},v,a)
 assert.deepEqual(before,m.context)
 const b=W.read(p,v,n)
 assert(n.some(Boolean)&&b.peak>.14)
 for(const flag of ['evade','rest','alarm','relay','surfacing','victim']){
  const cmd={...a,[flag]:true,warning:b}
  W.steer(v,cmd)
  assert(!cmd.warning.acting)
 }
 for(let j=0;j<100;j++)W.commit(p,v,{...a,warning:W.read(p,v,n)})
 assert(m.context.pulses===1&&m.weights[5]<.3)
 assert(W.read(p,v,n).scale<.1)
 W.commit({...p,memory:false},v,a)
 assert.deepEqual(m.context,A.hatch())
}
{
 const b=structuredClone(p)
 const f={x:100,y:90,z:50,kind:1,expires:245,payload:13,film:.4}
 b.food=[f]
 G.intercept(b,f)
 assert(!b.food.length&&b.grounds.pending===1)
 const bed=b.grounds.beds.find(o=>o.reserve===f)
 b.food=Array(279).fill({kind:2})
 assert.equal(R.spawn(b,()=>.75),undefined)
 b.food=[]
 b.t=bed.next-1;G.tick(b)
 assert.equal(b.food.length,0)
 b.t++;G.tick(b)
 assert.equal(b.food[0],f)
 assert.equal(f.expires,245);assert.equal(f.payload,13);assert.equal(f.kind,1)
 assert.equal(b.grounds.pending,0)
 assert.equal(b.grounds.caught,b.grounds.released)
 const v={x:f.x,y:f.y,z:f.z}
 G.harvest(b,v,f)
 G.track(b,v)
 assert(!v.groundVisits[0].left)
 v.x+=60;G.track(b,v)
 assert(v.groundVisits[0].left)
 const water=[0,0,0,0]
 G.perfume(b,f,water)
 assert(water[1]>0&&water[3]>0)
 for(const q of w.basins)for(const [i,bed] of q.grounds.beds.entries()){
  assert.equal(R.zone(bed),Math.floor(i/3))
  assert(!H.ledges.resolve(q.ledges,{...bed},7)&&H.clear(bed,7))
 }
}
for(let i=0;i<245;i++)M.advance(w)
const saved=JSON.parse(JSON.stringify(w))
for(let i=0;i<9;i++){M.advance(w);M.advance(saved)}
assert(JSON.stringify(w)===JSON.stringify(saved))
for(const b of w.basins){
 const sys=b.grounds
 assert(sys.pending===sys.beds.filter(s=>s.reserve).length)
 assert(sys.caught===sys.released+sys.pending&&sys.released>0)
 for(const member of b.cells){
  assert(Number.isFinite(member.e))
  assert(member.warning.context.events.length<=8)
  assert(member.warning.context.links.length<=8)
  assert(member.warning.weights.every(x=>x>=0&&x<=1))
  const a=P.decide(b,member)
  assert([a.turn,a.thrust,a.dive].every(Number.isFinite))
 }
}
console.log('Twins, ablations, recovery, fresh contact, sensory limits, priorities, food conservation and JSON replay passed')
