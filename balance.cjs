// Paired predator runs. Extinction is a legitimate outcome, so report the
// number of surviving ponds instead of asserting that every seed survives.
const {pond,step,setPredation}=require('./pond.js')
const assert=require('node:assert/strict')
const seeds=['delta','sand','reed','lake','fern']
const totals=[]
for(const evade of [false,true]){
 let survivors=0
 for(const seed of seeds){
  const p=pond(seed,true)
  setPredation(p,true)
  p.evade=evade
  for(let i=0;i<10000&&p.cells.length;i++)step(p)
  const hunters=p.cells.filter(c=>c.hunter).length
  if(p.cells.length)survivors++
  console.log(seed,evade?'escape':'control','day',p.t/100,p.cells.length-hunters,'grazers',hunters,'hunters',p.hunts,'captures')
 }
 totals.push(survivors)
}
assert(totals[1]>totals[0])
