'use strict'
const assert=require('node:assert/strict')
const {modes,seeds,ticks}=require('./tasting-study.cjs')
const results=require('./tasting-results.json'),probe=require('./tasting-probe.json')
const {rows}=results
assert.equal(results.ticks,ticks)
assert.equal(rows.length,seeds.length*modes.length)
const table=mode=>seeds.map(seed=>rows.find(s=>s.mode===mode&&s.seed===seed))
const sum=a=>a.reduce((n,v)=>n+v,0)
const mean=a=>sum(a)/a.length
const round=v=>+v.toFixed(3)
for(const r of rows){
 assert(Object.values(r).every(x=>typeof x==='string'||Number.isFinite(x)))
 assert.equal(r.n,table('v33').find(x=>x.seed===r.seed).n)
 assert(Math.abs(r.swallowed-r.gut-r.absorbed)<1e-6)
 assert(r.alive<=r.n&&r.distress<=r.lived&&r.lived<=r.n*ticks)
 assert(r.badSpit<=r.spit&&r.spit<=r.samples&&r.bad<=r.bites)
 assert(r.samples-r.spit+r.skip<=r.bites)
 if(r.mode==='v33'||r.mode==='reflex')assert(!r.flips&&!r.credit)
}
const metrics={
 survival:r=>100*r.alive/r.n,net:r=>r.net/r.n,retained:r=>r.retained/r.n,
 gut:r=>r.gut/r.n,bites:r=>r.bites/r.n,harm:r=>r.bad/r.n,good:r=>(r.bites-r.bad)/r.n,
 distress:r=>100*r.distress/r.lived,conceptions:r=>r.eggs/r.n
}
const map=(obj,f)=>Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,f(v)]))
function paired(a){
 const n=a.length,m=mean(a)
 const half=({12:2.201,6:2.571})[n]*Math.sqrt(sum(a.map(v=>(v-m)**2))/(n*(n-1)))
 return [round(m),round(m-half),round(m+half),a.filter(v=>v>0).length]
}
for(const mode of modes){
 const rs=table(mode)
 console.log(mode,map(metrics,f=>round(mean(rs.map(f)))))
 if(mode==='learn'){
  console.log('totals',Object.fromEntries(['n','samples','skip','spit','badSpit','flips','credit','bites','bad'].map(k=>[k,sum(rs.map(r=>r[k]))])))
 }else{
  console.log('learn minus '+mode,map(metrics,f=>paired(table('learn').map((r,i)=>f(r)-f(rs[i])))))
 }
}
assert.equal(probe.length,6)
for(const [i,r] of probe.entries()){
 assert.deepEqual(r.replay,table('learn')[i])
 assert.equal(sum(r.bins.map(b=>b.n)),r.n)
 assert.equal(sum(r.bins.map(b=>b.harmSpit)),r.replay.badSpit)
 assert.equal(sum(r.bins.map(b=>b.spit)),r.replay.spit)
 assert.equal(r.changed,r.saved+r.lost)
}
const total=f=>sum(probe.map(f))
const bins=structuredClone(probe[0].bins)
const observed=JSON.parse(require('node:fs').readFileSync(__dirname+'/tasting-ui.js','utf8').match(/const observed=(.*)/)[1])
for(const [i,b] of bins.entries())for(const k of Object.keys(b))b[k]=total(r=>r.bins[i][k])
assert.deepEqual(bins.map(b=>[b.harm,b.n]),observed)
console.log('samples by bitterness',bins)
for(const k of ['n','again','changed','saved','lost'])console.log(k,total(r=>r[k]))
console.log('second taste, net per original contact',paired(probe.map(r=>(r.double-r.single)/r.n)))
console.log('second taste, net per recheck',paired(probe.map(r=>(r.double-r.single)/r.again)))
console.log('learn vs reflex at the same contacts',paired(probe.map(r=>(r.single-r.reflex)/r.n)))
