'use strict'
// Compare learners on the same observations, actions and internal targets.
// The paired observer never steers, spends real energy or changes the pond.
process.env.COLONY_WIDTH='1440'
const assert=require('node:assert/strict')
const F=require('./frontier'),R=require('./rivals'),I=require('./intercept'),P=require('./patient')
const Pond=require('./pond'),M=require('./plastic-mind')
const trials=Number(process.argv[2]||24),strokes=Number(process.argv[3]||512)
const original=M.commit
function run(seed){
 const w=R.shared(I.enable(P.enable(F.start(seed,'world','hunters'),'learn','learn'),108))
 const p=w.basins[0],founders=p.cells.slice()
 const controls=new Map(founders.map(c=>{
  const o={id:c.id,e:0,plasticMind:structuredClone(c.plasticMind)}
  o.plasticMind.mode='worldFixed'
  return [c,o]
 }))
 const totals=()=>M.modes.world.map((delay,i)=>{
  let n=0,error=0,control=0,hold=0
  for(const [c,o] of controls){
   const a=c.plasticMind.heads[i],b=o.plasticMind.heads[i]
   assert.equal(a.n,b.n)
   assert.equal(a.hold,b.hold)
   n+=a.n;error+=a.error;control+=b.error;hold+=a.hold
  }
  assert(Number.isFinite(error+control+hold))
  return {delay,n,error,control,hold}
 })
 M.commit=(p,c,a)=>{
  original(p,c,a)
  const o=controls.get(c)
  if(o){o.age=c.age;original(p,o,a)}
 }
 let early
 try{
  for(let t=1;t<=strokes;t++){
   Pond.step(p)
   if(t===128)early=totals()
  }
 }finally{M.commit=original}
 return {seed,founders:founders.length,survivors:founders.filter(c=>p.cells.includes(c)).length,early,all:totals()}
}
const results=[]
for(let i=0;i<trials;i++){
 results.push(run('learning113-'+i))
 console.error('Completed',i+1,'of',trials)
}
console.log(JSON.stringify({strokes,results},null,1))
