'use strict'
// Repeat the original v17 competition without the v18 clock or forecast.
const T=require('./temporal')
const seeds=process.argv.length>2?process.argv.slice(2):['cedar','quartz','drift','ember','spruce','mist']
const runs=[]
for(const seed of seeds)for(const light of [true,false]){
 const p=T.create(seed,light)
 while(p.t<14400&&p.cells.length)T.step(p)
 const n=T.names.map((_,i)=>p.cells.filter(c=>c.g.type===i).length)
 runs.push({seed,light,t:p.t,n})
 console.error(seed,light,n.join('/'))
}
console.log(JSON.stringify({architectures:T.names,runs},null,2))
