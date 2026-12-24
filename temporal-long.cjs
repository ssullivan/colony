'use strict'
// Follow a lineage to the requested generation. A finite cap makes extinction
// or stalled reproduction an observable result.
const T=require('./temporal'),lab=require('./time-trial')
const p=T.create(process.argv[2]||'lagoon',false)
const target=Number(process.argv[3]||200)
let generation=0
while(p.t<1600000&&p.cells.length&&generation<target){
 T.step(p)
 if(p.t%60)continue
 const c=p.cells.at(-1)
 if(c&&c.gen>generation){
  generation=c.gen
  if(generation%25===0||generation===target){
   console.log('tick',p.t,'generation',generation,'living',p.history.at(-1).n.join('/'))
  }
 }
}
console.log(JSON.stringify({seed:p.seed,generation,t:p.t,living:lab.score(p.cells)}))
