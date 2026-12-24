'use strict'
const T=require('./temporal'),L=require('./skeptic-trial'),S=require('./skepticism')
const results=[]
for(const seed of L.seeds)for(const mode of L.modes){
 const p=S.equip(L.founder(seed),mode)
 while(p.cells.length&&p.t<14400)T.step(p)
 const r={seed,mode,ticks:p.t,living:p.cells.length,births:p.serial-36}
 console.error(seed,mode,r.living,r.births)
 results.push(r)
}
console.log(JSON.stringify(results,null,2))
