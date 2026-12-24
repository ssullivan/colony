'use strict'
const T=require('./temporal'),lab=require('./time-trial')
const ticks=Number(process.argv[2]||14400)
const seeds=process.argv.length>3?process.argv.slice(3):['lagoon','kelp','sand']
for(const seed of seeds)for(const light of [true,false]){
 const r=lab.run(seed,light,ticks)
 console.log(JSON.stringify(r))
 console.error(seed,light?'light':'dark',T.names.map((name,i)=>name+' '+r.living[i].n).join(' · '))
}
