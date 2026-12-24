'use strict'
const assert=require('node:assert/strict')
const P=require('./pond'),B=require('./pain'),G=require('./pursuit')
const w=B.enable(G.enable(require('./reach.cjs').habitat('delta'),'blend'))
const subjects=w.basins.flatMap(p=>p.cells.filter(c=>!c.hunter).map(c=>[p,c]))
const before=JSON.stringify(w)
const signs={local:0,pooled:0,silent:0}
let n=0,neural=0
for(const [p,c] of subjects){
 const a=P.decide(p,c)
 if(a.evade||a.alarm||a.relay||a.surfacing||a.contact?.ascent||a.integration.sky.hazard)continue
 const test=(k,mode)=>{
  const probe={...c,pain:structuredClone(c.pain)}
  B.pulse(probe,k,.85)
  return P.decide({...p,pain:{mode}},probe)
 }
 for(const mode of Object.keys(signs)){
  const left=test(2,mode),right=test(3,mode)
  if(left.turn>0&&right.turn<0)signs[mode]++
  if(mode==='local'&&left.integration.state.some((x,i)=>Math.abs(x-right.integration.state[i])>1e-6))neural++
 }
 n++
}
assert.equal(signs.pooled,0);assert.equal(signs.silent,0)
assert(signs.local>n*.9&&neural>n*.9)
console.log({subjects:n,oppositeTurns:signs,differentTemporalState:neural})
const cases=subjects.map(([p,c],i)=>{
 const probe={...c,pain:structuredClone(c.pain)}
 B.pulse(probe,i%8,.5)
 return [p,probe]
})
let check=0
function time(mode,steer){
 const inputs=cases.map(([p,c])=>[{...p,pain:{mode},pursuit:{mode:steer}},c])
 const times=[]
 for(let j=0;j<18;j++){
  const start=performance.now()
  for(const [p,c] of inputs)check+=P.decide(p,c).turn
  if(j>=5)times.push((performance.now()-start)*1000/inputs.length)
 }
 return times.sort((a,b)=>a-b)[6].toFixed(1)
}
for(const [mode,steer] of [['silent','blend'],['local','blend'],['local','aim']])
 console.log(mode,steer,time(mode,steer),'µs per decision')
assert(Number.isFinite(check)&&before===JSON.stringify(w))
