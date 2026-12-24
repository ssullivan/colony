'use strict'
const test=require('./revision-trial')
const seeds=process.argv.length>2?process.argv.slice(2):['lagoon','kelp','sand']
const T=require('./temporal')
function compete(seed,mode){
 const p=T.create(seed,true,mode)
 let before
 const totals=()=>({alive:p.cells.length,births:p.serial-36,fees:p.stats.reduce((n,s)=>n+s.fees,0)})
 while(p.t<test.end&&p.cells.length){
  if(p.t===2400)before=totals()
  T.step(p,test.on(p.t))
 }
 return {before,after:totals()}
}
const runs=seeds.map(seed=>({...test.run(seed),free:{fixed:compete(seed,'fixed'),adaptive:compete(seed,'adaptive')}}))
console.log(JSON.stringify({protocol:'six training blooms, then six 80 ticks late',horizon:120,runs},null,2))
