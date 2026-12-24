'use strict'
const assert=require('node:assert/strict')
const Pond=require('./pond')
const F=require('./food-web'),S=require('./sea'),P=require('./passage'),D=require('./digestion')
const {setup}=require('./longevity-study.cjs')
const close=(a,b=0,e=1e-7)=>assert(Math.abs(a-b)<e,a+' differs from '+b)
const base=F.enable(setup('detritus','long')),copy=()=>structuredClone(base)
const reset=p=>{p.web.opening=F.audit(p).stock}
const balanced=p=>close(F.audit(p).error)
const matter=w=>w.basins.reduce((s,p)=>s+F.audit(p).stock+F.unit*p.sea.nutrients.reduce((a,b)=>a+b,0),0)
assert.throws(()=>F.enable(base))
{
 const w=setup('depleted','long')
 for(const p of w.basins)p.sea.algae.fill(0)
 F.enable(w)
 for(const p of w.basins){
  assert.equal(p.food.length,0)
  p.web.phase.fill(1)
  for(let j=0;j<8;j++){p.t++;F.bloom(p,1,()=>{})}
  assert.equal(p.food.length,0)
  const f={kind:0,x:20,y:20,z:10,hand:true}
  assert(!F.hand(p,f))
  p.sea.algae[0]=.025
  reset(p)
  assert(F.hand(p,f))
  assert.equal(p.sea.algae[0],0)
  balanced(p)
  p.food.pop();F.expire(p,f)
  balanced(p)
  close(p.web.expired,45)
 }
}
{
 // Only one vacant slot. Across a full rotation every depth must get
 // a chance, even when the surface always has enough algae to pay.
 const p=copy().basins[0],seen=new Set()
 p.ledges=null;p.food=Array(279).fill({kind:0})
 p.sea.algae.fill(1)
 for(let j=0;j<S.N/S.interval;j++){
  p.t=j*S.interval;p.web.phase.fill(1)
  F.bloom(p,1,()=>{})
  assert.equal(p.food.length,280)
  const f=p.food.pop()
  seen.add(Math.floor(f.z/30))
  assert(p.sea.algae[S.index(f)]<1)
 }
 assert.equal(seen.size,6)
}
{
 const p=copy().basins[1]
 // No light, no photosynthesis. Debris sinks and returns minerals.
 p.weather.light=0;p.currents=false
 p.sea.debris.fill(0);p.sea.debris[0]=1
 p.sea.nutrients.fill(0)
 reset(p)
 p.t=8;S.tick(p)
 assert.equal(p.web.sun,0)
 assert(p.web.heat>0&&p.sea.debris[S.S]>0&&p.sea.nutrients[0]>0)
 balanced(p)
 p.weather.light=1;p.t=16;S.tick(p)
 assert(p.web.sun>0)
 balanced(p)
}
{
 // Exchange through two open passages, including a pregnant parent
 // carrying a partly absorbed meal, then delivery in the new basin.
 const w=copy(),[p,q]=w.basins
 const c=p.cells.find(c=>!c.hunter)
 Object.assign(c,{age:460,due:126,x:p.basin.x,y:p.basin.y,z:p.basin.z,e:80})
 c.gut.packets.push({organic:45,value:12,age:80,remaining:0,steps:6})
 for(const b of w.basins){b.t=125;reset(b)}
 const energy=F.animal(c)
 close(F.portion(c,true),85)
 close(F.portion({...c,due:null,e:14,gut:{packets:[]}},true),16)
 P.exchange(w)
 assert(q.cells.includes(c))
 close(energy,80+6+61+22.5)
 close(p.web.exports,energy)
 w.basins.forEach(balanced)
 P.advance(w)
 assert(q.cells.some(y=>y.parent===c.id))
 w.basins.forEach(balanced)
 P.mix(p,q,.95)
 w.basins.forEach(balanced)
 close(w.basins.reduce((s,b)=>s+b.web.exports-b.web.imports,0))
}
{
 const w=copy(),p=w.basins[0],c=p.cells[0]
 Object.assign(c,{e:.001,due:10})
 c.gut.packets.push({organic:45,value:-24,age:86,remaining:0,steps:5})
 reset(p)
 P.advance(w)
 assert(!p.cells.includes(c))
 close(p.web.carcasses,6+61+45*6/D.absorption)
 assert(p.web.waste>=45/D.absorption)
 balanced(p)
}
{
 const w=copy(),p=w.basins[0]
 const h=p.cells.find(c=>c.hunter),g=p.cells.find(c=>!c.hunter)
 p.cells=[h,g];p.food=[];p.supply=0
 Object.assign(h,{x:92,y:110,z:30,a:0,e:50})
 Object.assign(g,{x:96,y:110,z:30,a:Math.PI,e:40,age:230})
 g.arms.spines=0
 reset(p)
 P.advance(w)
 assert.equal(p.hunts,1)
 assert.equal(h.gut.packets.length,1)
 assert(p.web.carcasses>0)
 assert.equal(h.gut.packets[0].organic,h.gut.packets[0].value)
 balanced(p)
}
{
 // Mouth contact can change the diet, never the heading or distant sight.
 const p=copy().basins[0],c=p.cells.find(c=>c.hunter)
 p.cells=[c]
 Object.assign(c,{x:92,y:110,z:30,a:0,e:24})
 c.body.hunger=.8
 const f={x:109,y:110,z:30,kind:0,hand:true,expires:210}
 p.food=[f]
 assert.equal(Pond.decide(p,c).meal,-1)
 f.x=104
 p.web.flexible=false
 const only=Pond.decide(p,c)
 assert.equal(only.meal,-1)
 p.web.flexible=true
 const mixed=Pond.decide(p,c)
 assert.equal(mixed.meal,0)
 for(const k of ['inputs','turn','thrust','dive','targets'])assert.deepEqual(mixed[k],only[k])
 c.digest=1;assert.equal(Pond.decide(p,c).meal,-1)
 c.digest=0;c.body.hunger=.5
 assert.equal(Pond.decide(p,c).meal,-1)
 c.body.hunger=.8
 reset(p);Pond.step(p)
 assert.equal(p.web.incidental,1)
 assert.equal(c.gut.packets.at(-1).organic,45)
 balanced(p)
}
{
 // Count mineral matter independently of the chemical energy ledger.
 // Include optional beds, defensive stings, switching the current,
 // a save and a branch with no exchange between basins.
 const w=copy()
 require('./pursuit').enable(w,'blend')
 require('./personal').enable(w,'watch')
 require('./grounds').enable(w)
 require('./anemones').enable(w,'learn')
 const start=matter(w)
 for(let t=0;t<320;t++){
  if(t===127)w.open=false
  if(t===168){w.open=true;w.basins[1].currents=false}
  P.advance(w)
  for(const p of w.basins)balanced(p)
  close(matter(w),start,1e-6)
 }
 assert(w.basins.some(p=>p.web.expired&&p.web.carcasses&&p.web.waste&&p.web.spawned))
 assert(w.basins.some(p=>p.grounds.released>0))
 assert(w.basins.some(p=>p.anemones.visits>0))
 const saved=JSON.parse(JSON.stringify(w))
 for(let t=0;t<9;t++){P.advance(w);P.advance(saved)}
 assert(JSON.stringify(saved)===JSON.stringify(w))
 // A deliberately removed meal must show up in the audit.
 const p=w.basins[0],f=p.food.pop()
 close(F.audit(p).error,-F.price(f))
}
console.log('Algae payments, fair depth access, decay, light, pregnancy, exchange, capture, digestion, death, matter, optional habitats, save and missing-energy detection passed')
