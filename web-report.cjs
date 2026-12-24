'use strict'
const assert=require('node:assert/strict')
const {assess,mean,baseline}=require('./web-report')
const L=require('./longevity'),earlier=L.assess(require('./longevity-results.json'))
assert.equal(baseline,earlier.long.median)
const rows=require(process.argv[2]||'./web-results.json')
const stats=assess(rows),prior=earlier.rows.slice(0,rows.length)
const total=(r,k)=>r.basins.reduce((s,b)=>s+b[k],0)
const births=r=>total(r,'deaths')+r.history.at(-1)[0]+r.history.at(-1)[1]-108
console.log(stats,'change',stats.median/baseline-1)
console.log('Matched baseline',mean(prior,r=>r.long.median))
console.log('Seed, v53 median, v54 median, minimum counts, first absence, final population, births')
for(const [i,r] of rows.entries())console.log(r.seed,prior[i].long.median,10*Math.ceil(r.median/10),...r.min,...r.missing,...r.history.at(-1).slice(0,2),births(r))
for(const k of ['opening','sun','heat','stock','carcasses','waste','expired','spawned','deaths'])console.log('Mean',k,mean(rows,r=>total(r,k)))
console.log('Mean births',mean(rows,births))
console.log('Final mean count [grazers, hunters, founders, adult young]',[0,1,2,3].map(i=>mean(rows,r=>r.history.at(-1)[i])))
console.log('Mean grazers, hunters, adult young per founder at day 30',[0,1,3].map(i=>mean(rows,r=>r.history[11][i]/(i===3?93:1))))
console.log('Matched v53',...['lastGrazers','lastHunters','adultYoung'].map(k=>mean(prior,r=>r.long[k])))

if(rows.every(r=>r.feeding))for(let i=0;i<4;i++){
 const stats=rows.map(r=>r.feeding[i])
 console.log('Mean across seeds at tick',stats[0].t,Object.fromEntries(Object.keys(stats[0]).slice(1).map(k=>[k,mean(stats,s=>s[k])])))
}
