'use strict'
// Compare decisions with a single sighting given ordinary strength.
// Include all grazers, even offspring, unlike the founder outcome table.
const {run}=require('./witness-audit.cjs'),{seeds}=require('./markings-study.cjs')
const {batch}=require('./curiosity-study.cjs')
if(process.argv[2]){
 const {row,w}=run(process.argv[2],900,true)
 const r=require('./markings-results.json').find(r=>r.seed===row.seed&&r.arm==='faces')
 const founders=w.basins.flatMap(b=>b.cells).filter(c=>!c.hunter&&c.age===900)
 const assert=require('node:assert/strict')
 assert.equal(founders.length,r.alive)
 assert.equal(founders.reduce((s,c)=>s+c.e,0).toFixed(6),r.energy.toFixed(6))
 console.log(JSON.stringify(row))
}else batch(seeds.map(s=>[s]),__filename,6).then(rows=>console.log(JSON.stringify(rows)))
