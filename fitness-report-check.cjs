'use strict'
const assert=require('node:assert/strict')
const {validate,analyze,pair}=require('./fitness-report.cjs'),data=require('./fitness-results.js')
const results=analyze(data)
const zeros=Array(24).fill(0),ones=Array(24).fill(1)
assert.deepEqual(pair(ones,zeros),{with:1,without:0,delta:1,low:1,high:1,positive:24,equal:0})
for(const corrupt of [
 r=>r.pop(),
 r=>r[0].wide.width=512,
 r=>r[0].noTaste.seed='different',
 r=>r[0].noDream.start='different',
 r=>r[0].intact.adult++,
 r=>r[3].noTrust.activity.recognized++,
 r=>r[3].wide.curve.pop()
]){
 const clone=structuredClone(data)
 corrupt(clone);assert.throws(()=>validate(clone))
}
for(const [arm,summary] of Object.entries(results)){
 const wide=arm==='wide',end=wide?900:2400
 const k='adult'+end
 const change=data.map(s=>wide?s.wide.curve[2][2]-s.intact.curve[2][2]:s.intact.adult-s[arm].adult)
 const mean=change.reduce((a,b)=>a+b,0)/24
 assert(Math.abs(summary[k].delta*93-mean)<1e-10)
 assert.equal(summary[k].positive,change.filter(x=>x>0).length)
}
console.log('Required width, matching seeds and starts, follow-up time, adult counts and directions passed')
