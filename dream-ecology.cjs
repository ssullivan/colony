'use strict'
// Competition is separate from the frozen, matched forecast tests.
const T=require('./temporal'),D=require('./dreaming')
const runs=[]
for(const seed of ['lagoon','kelp','sand']){
 for(let k=0;k<3;k++){
  const p=T.create(seed,true,'dream',k)
  while(p.t<14400&&p.cells.length)T.step(p)
  const alive=T.names.map((_,i)=>p.cells.filter(c=>c.g.type===i).length)
  const total=key=>p.stats.reduce((n,s)=>n+s[key],0)
  const r={seed,replay:D.names[k],ticks:p.t,births:p.serial-36,alive,fees:total('fees'),exposed:total('exposed'),survived:total('transitions')}
  console.error(seed,k,p.t,p.cells.length,r.births)
  runs.push(r)
 }
}
console.log(JSON.stringify({architectures:T.names,runs},null,2))
