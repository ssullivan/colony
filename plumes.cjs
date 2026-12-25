'use strict'
const assert=require('node:assert/strict')
const {setup}=require('./plume-study.cjs'),P=require('./plumes'),D=require('./digestion')
const S=require('./sea'),T=require('./passage'),pond=require('./pond'),trial=require('./plume-trial')
const same=assert.deepEqual,close=(x,y)=>assert(Math.abs(x-y)<1e-10)
const w=setup('currant')
const copy=()=>structuredClone(w)
{
 const p=copy().basins[0],c=p.cells.find(c=>!c.hunter)
 const action=pond.decide(p,c)
 // No direct regional code, advance weather signal, future or true food
 // value should reach a decision made from the same sensory history.
 for(const r of p.regions){
  r.signal^=3;r.forecast^=2;r.next^=3;r.state^=1
 }
 same(pond.decide(p,c),action)
 for(const a of p.plumes.field)a.fill(.6)
 same(pond.decide(p,c),action)
 P.breathe(p,c)
 const sensed=pond.decide(p,c)
 same(action.inputs,sensed.inputs)
 assert.notDeepEqual(action.deep,sensed.deep)
 assert.notDeepEqual(action.integration.state,sensed.integration.state)
 same(pond.decide({...p,plumes:{...p.plumes,mode:'quiet'}},c),action)
 const first=c.nose.level[0]
 assert(first>0&&first<.4)
 P.inhale(c.nose,[0,0,0,0])
 assert(c.nose.level[0]>0&&c.nose.level[0]<first)
 const frozen=structuredClone(p)
 pond.decide(p,c);pond.decide(p,c)
 same(p,frozen)
}
{
 const [a,b]=copy().basins
 const sum=k=>[a,b].reduce((v,p)=>v+p.plumes.field[k].reduce((s,x)=>s+x,0),0)
 const before=[0,1,2,3].map(sum)
 const i=S.index({...a.basin,z:45}),old=a.plumes.field[0][i]
 T.mix(a,b,-.85)
 before.forEach((v,k)=>close(v,sum(k)))
 assert.notEqual(old,a.plumes.field[0][i])
 const o={x:0,y:0,z:14}
 same(P.sample(a,o),P.sample(a,{...o,x:960,y:720}))
 const field=a.plumes.field
 a.t=7;P.tick(a)
 same(a.plumes.field,field)
 a.t=8
 const calm=structuredClone(a)
 calm.currents=false
 P.tick(a);P.tick(calm)
 assert.notDeepEqual(a.plumes.field,calm.plumes.field)
 const index=S.index({x:195,y:210,z:15})
 const initial=a.plumes.field[0][index]
 a.regions[0].state=1
 const end=P.source(a,index)[0]
 for(let k=1;k<=20;k++){
  a.t+=8;P.tick(a)
  if(k===1)assert(a.plumes.field[0][index]>end&&a.plumes.field[0][index]<initial)
 }
 assert(a.plumes.field[0][index]<initial*.25)
 for(const values of a.plumes.field)values.forEach((v,j)=>{
  assert(Number.isFinite(v)&&v>=0&&v<=1)
  if(S.cells[j].solid)assert.equal(v,0)
 })
}
{
 const p=copy().basins[0],c=p.cells[0],m=c.palate
 const one=[.8,.1,.1,.2],two=[.1,.8,.1,.2],other=[.1,.1,.8,.8]
 const eat=(kind,value)=>D.swallow(p,c,{shear:{choice:null}},kind,value)
 const wait=()=>{for(let i=0;i<130;i++)D.tick(p,c)}
 c.nose.sense=one.slice()
 eat(1,38)
 c.nose.sense.splice(0,4,...two)
 assert(!m.odor.input.length)
 wait()
 same(m.odor.input[0],one)
 assert(m.odor.value[0][1]>0)
 eat(1,-16);wait()
 assert(D.estimate(p,c,1,one)>0&&D.estimate(p,c,1,two)<0)
 const off={...p,plumes:{mode:'sense'}}
 same(D.estimate(p,c,1,other),D.estimate(off,c,1))
 assert.notEqual(D.estimate(p,c,1,one),D.estimate(off,c,1))
 assert.equal(D.estimate({...p,memory:false},c,1),0)
 assert.equal(D.estimate({...p,reinforce:false},c,1),0)
 assert.equal(D.estimate({...p,context:false},c,1,one),require('./flavor').read(m.flavor,1))
 for(let i=0;i<31;i++)P.learn(m,{kind:1,scent:one},.5,-1)
 assert.equal(m.odor.input.length,2)
 assert(P.recall(c,1,0,one)<0)
 const child={id:45678,palate:{}}
 P.hatch(p,child,c)
 assert(Math.abs(child.nose.width-c.nose.width)<.019)
 assert(Math.abs(child.nose.rise-c.nose.rise)<.027)
 same(child.nose.sense,[0,0,0,0])
 same(child.palate.odor.input,[])
 p.memory=false;D.tick(p,c)
 same(m.odor.input,[])
}
{
 for(const mode of Object.keys(P.modes)){
  const p=copy().basins[0],c=p.cells[0]
  p.plumes.mode=mode
  P.breathe(p,c)
  assert.equal(c.nose.sense.some(v=>v>0),mode!=='blind')
  D.swallow(p,c,{shear:{choice:null}},2,-16)
  for(let t=0;t<128;t++)D.tick(p,c)
  assert.equal(c.palate.odor.input.length,+P.paired(p))
 }
}
{
 const q=copy(),[a,b]=q.basins,c=a.cells[0]
 a.cells=[c];b.cells=[];a.t=b.t=124;c.age=80
 for(const key of ['x','y','z'])c[key]=a.basin[key]
 P.breathe(a,c)
 const remembered=c.nose.sense.slice()
 D.swallow(a,c,{shear:{choice:null}},2,34)
 T.advance(q)
 assert.equal(b.cells[0],c)
 const saved=JSON.parse(JSON.stringify(q))
 for(let k=0;k<92;k++){T.advance(q);T.advance(saved)}
 same(c.palate.odor.input[0],remembered)
 same(JSON.parse(JSON.stringify(q)),JSON.parse(JSON.stringify(saved)))
}
{
 const q=copy(),animal=q.basins[0].cells[4]
 for(const site of [5,4,1]){
  const env=trial.prepare(q,45,site)
  const rows=trial.run(animal,env,1)
  same(rows,trial.run(animal,env,1))
  same(rows.map(r=>r.better),site===5?[2,1]:[1,2])
  same(rows[0].curve.map(v=>v.plain),rows[1].curve.map(v=>v.plain))
  assert(rows[0].curve.every(v=>[v.full,v.guard,v.plain].every(Number.isFinite)))
 }
 same(q,w)
}
console.log('Plume transport, lag, isolation, neural integration, smell at bite, novelty, controls, migration, saves and paired transfers passed')
