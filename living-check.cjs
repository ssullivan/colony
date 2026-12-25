'use strict'
const assert=require('node:assert/strict')
const W=require('./tank-width'),T=require('./touch'),P=require('./passage'),H=require('./habitat')
const {start,check}=require('./expanse-check.cjs'),L=H.ledges,R=L.relief,Hydro=require('./hydro')
const w=start('long',true,'delta',true)
require('./grounds').enable(w)
require('./optic').enable(w,'split')
L.enableBank(w)
assert.equal(require('./sea').X,W/60)
assert.equal(new Set(w.basins.map(b=>b.ledges.relief.name)).size,5)
for(const p of w.basins){
 p.navigation.trail=true
 const sys=p.ledges,r=sys.relief
 assert.equal(require('./thickets').layout(p).beds.length,240)
 for(const o of [...p.cells,...p.food,...p.nests.sites,...p.nests.objects,...p.grounds.beds,p.basin,...(p.basin.branch?[p.basin.branch]:[])]){
  assert(!L.resolve(sys,{x:o.x,y:o.y,z:o.z},o.body?7:3),p.basin.name+' overlapping site at '+o.x+', '+o.y)
 }
 for(const [x,y,z,a,b,h] of r.forms){
  const dz=z?-1:1
  const t={x,y,z:z+dz*h/2,body:{vx:0,vy:0},vz:-dz}
  assert(R.blocked(r,{x:x-a-15,y,z:t.z},2*a+30,0,0))
  assert(R.resolve(r,t,7));assert(Math.abs(t.vz)<1e-9)
  assert(!R.resolve(r,t,7))
  assert(Math.abs(R.deflect(r,t,{x:0,y:0,z:1}).z)<.25)
  if(!z)assert.equal(R.shade(r,t),.4)
 }
 for(const m of sys.walls){
  const flow={x:1,y:0,z:0}
  R.arch(m,m,flow);assert.equal(flow.x,1.55)
  assert(!L.resolve(sys,{...m},7))
 }
}
const animal=(x,id)=>{const c={id,x,y:310,z:78,a:0,pitch:0,roll:0,body:{vx:0,vy:0},vz:0,age:180,hydro:{}}
 T.hatch(c,null,()=>.44);return c}
const a=animal(W-5,1),b=animal(6,2)
b.age=0
const p={cells:[a,b],ledges:{walls:[]}}
T.prepare(p)
assert(a.body.vx<0&&Math.abs(a.body.vx+.82*b.body.vx)<1e-12)
assert(a.hydro.touch.signal[0]&&b.hydro.touch.signal[1])
const c=animal(400,3),m=c.hydro.touch
c.roll=Math.PI/2
T.press(c,0,1,0,.5);T.read(m);assert.equal(m.signal[8],.5)
for(let i=0;i<30;i++){T.press(c,0,1,0,.5);T.read(m)}
assert(m.signal[8]<.35&&m.signal[8]>.31)
for(let j=0;j<20;j++)T.read(m)
assert(!m.signal.some(Boolean))
const child=animal(489,4)
T.hatch(child,c,()=>.4)
assert.notEqual(child.hydro.touch.weights,m.weights)
assert.deepEqual(child.hydro.touch.weights,m.weights)
assert.equal(child.hydro.touch.events,0)
const d=w.basins[0].cells[0],n=Array(24).fill(0),v=n.slice()
Hydro.project(d,n);d.hydro.touch.signal.fill(.7);Hydro.project(d,v)
assert.notDeepEqual(n,v)
// Hold body state and every other sense fixed across the two decisions.
function decide(load){
 const pool=structuredClone(w.basins[0]),subject=pool.cells[0]
 subject.hydro.touch.signal.fill(0)
 subject.hydro.touch.signal[6]=load
 return require('./pond').decide(pool,subject,[]).deep.outputs
}
assert.notDeepEqual(decide(.8),decide(0))
let events=0,east=0,contacts=0,hidden=0
for(let i=0;i<240;i++){
 P.advance(w)
 check(w)
 if(i===119){
  const clone=JSON.parse(JSON.stringify(w))
  P.advance(clone);P.advance(w);i++
  assert.deepEqual(clone.basins.flatMap(b=>b.cells.map(c=>[c.x,c.y,c.z,c.hydro.touch.signal])),fishValues(w))
 }
 for(const p of w.basins)for(const c of p.cells){
  assert(c.x>=0&&c.x<W&&c.y>=0&&c.y<720&&c.z>0&&c.z<180)
  east+=+(c.x>960)
  if(c.hydro.touch.signal.some(Boolean))contacts++
  if(R.blocked(p.ledges.relief,c,0,0,0))hidden++
 }
}
function fishValues(w){return w.basins.flatMap(b=>b.cells.map(c=>[c.x,c.y,c.z,c.hydro.touch.signal]))}
for(const c of check(w))events+=c.hydro.touch.events
console.log({W,east,events,contacts,hidden,alive:check(w).length})
assert(events>0&&contacts>0&&!hidden&&(W===960||east>0))
