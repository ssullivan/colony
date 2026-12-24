'use strict'
const lab=require('./dream-trial'),D=require('./dreaming')
const T=require('./temporal')
const runs=[]
const n=process.argv.includes('--quick')?6:36
for(const seed of lab.seeds){
 const job=lab.study(seed,n)
 let result
 do result=job.next();while(!result.done)
 runs.push({seed,...result.value})
 console.error(seed,result.value.groups.map(g=>g.kept+'/'+g.attempts))
}
console.log(JSON.stringify({foundersPerSeed:n,architectures:T.names,conditions:D.names,tests:lab.names,runs,total:lab.merge(runs)},null,2))
