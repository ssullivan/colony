'use strict'
const assert=require('node:assert/strict')
const F=require('./fanout'),P=require('./pond'),D=require('./digestion'),T=require('./passage')
const {create}=require('./foresight-study.cjs')
const make=mode=>F.enable(create('glimmer','replay'),mode)
const clone=structuredClone
{
 const w=make(),p=w.basins[0],c=p.cells.find(o=>!o.hunter)
 const f=c.fly,ctx=F.begin(p,c)
 assert.equal(F.labels.length,48)
 assert.equal(F.inputs(c,ctx).length,48)
 assert.deepEqual(ctx.time.slice(3),[0,0,0])
 const before=JSON.stringify(w),a=P.decide(p,c)
 const shifted=P.decide({...p,fly:{...p.fly,probe:Math.PI}},c)
 assert.notDeepEqual(a.nerves,shifted.nerves)
 assert.notDeepEqual(a.deep.features,shifted.deep.features)
 assert.notDeepEqual(a.integration.state,shifted.integration.state)
 assert.equal(a.integration.next.phase,shifted.integration.next.phase)
 assert.equal(before,JSON.stringify(w))
 F.taste(p,c,ctx,1,0)
 const code=ctx.read.code.slice()
 assert.equal(code.length,26)
 assert.deepEqual(ctx.read.risk,[.5,.5,.5])
 D.swallow(p,c,{fan:ctx,shear:{}},1,-16)
 assert.equal(f.events[0],0)
 const packet=c.gut.packets[0]
 packet.remaining=2
 const weights=clone(f.model.weights)
 D.tick(p,c);assert.deepEqual(f.model.weights,weights)
 c.temporal.mind.x*=-1
 for(let i=0;i<5&&!F.feedback(f);i++){c.age++;D.tick(p,c)}
 assert(F.feedback(f)&&F.feedback(f).bad===1)
 assert.equal(f.events[2],c.age)
 assert.deepEqual(F.feedback(f).code,code)
 assert.deepEqual(f.model.weights.flatMap((v,i)=>v?[i]:[]),code.map(i=>512+i).sort((a,b)=>a-b))
 assert.equal(f.stats.credit,1)
 assert.equal(f.stats.sparse,.25)
 assert.equal(f.model.samples[1],1)
 assert(F.taste(p,c,F.begin(p,c),1,0)<0)
 const old=clone(f.model.weights)
 p.frozen=true
 F.learn(p,c,c.palate.traces[0],1,1)
 assert.deepEqual(f.model.weights,old)
 p.frozen=false
 const child={id:500}
 F.hatch(p,child,c)
 assert.notEqual(child.fly.model.wires,f.model.wires)
 assert(!child.fly.model.weights.some(Boolean))
 assert.deepEqual(child.fly.events,[null,null,null])
 const wiring=f.model.wires
 p.memory=false
 F.commit(p,c,{})
 assert(!f.model.weights.some(Boolean))
 assert.equal(f.model.wires,wiring)
 assert.deepEqual(f.events,[null,null,null])
}
{
 for(const mode of ['sparse','watch','time']){
  const w=make(mode),p=w.basins[0],c=p.cells[0],ctx=F.begin(p,c)
  assert.equal(ctx.project,mode==='time')
  assert.equal(F.taste(p,c,ctx,1,.2),.2)
  if(mode==='time')assert(!ctx.read)
  if(mode==='sparse')assert.deepEqual(ctx.read.x.slice(0,6),[0,0,0,0,0,0])
 }
}
{
 const w=make()
 for(let t=0;t<87;t++)T.advance(w)
 assert(w.basins.some(p=>p.fly.stats.credit>0))
 const restored=JSON.parse(JSON.stringify(w))
 for(let t=0;t<40;t++){T.advance(w);T.advance(restored)}
 assert(JSON.stringify(w)===JSON.stringify(restored))
}
console.log('Direct neural inputs, frozen sleep clock, delayed credit, reset, controls, save and inheritance passed')
