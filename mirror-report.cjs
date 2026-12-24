'use strict'
const assert=require('node:assert/strict')
const pilot=require('./coincidence-results.json'),rows=require('./mirror-results.json')
const {seeds,arms}=require('./mirror-study.cjs'),I=require('./mirror')
const sum=(rows,f)=>rows.reduce((s,r)=>s+f(r),0)
const mean=(rows,f)=>sum(rows,f)/rows.length
const fmt=x=>x.toFixed(5)
function interval(d){
 assert.equal(d.length,16)
 const avg=mean(d,x=>x)
 const width=2.131*Math.sqrt(mean(d,x=>(x-avg)**2)/(d.length-1))
 return [avg,avg-width,avg+width].map(fmt).join(' ')
}
for(let pose=0;pose<=1;pose++)for(let band=0;band<3;band++){
 const cells=pilot.map(r=>r.table[pose][band])
 console.log(pose?'Recoil':'Calm',['none','weak','strong'][band],sum(cells,c=>c.harm),'of',sum(cells,c=>c.n))
}
assert.equal(rows.length,seeds.length*arms.length)
const groups=Object.fromEntries(arms.map(a=>[a,seeds.map(s=>rows.find(r=>r.seed===s&&r.arm===a))]))
const metrics={stings:r=>r.stings/r.n,direct:r=>10*(r.visits-2*r.stings)/r.n,alive:r=>100*r.alive/r.n,
 reserves:r=>r.energy/r.n,births:r=>r.births/r.n}
const loss=(r,k)=>r.loss[k]/(r.watched-r.lost)
for(const [arm,data] of Object.entries(groups)){
 for(const r of data){
  assert(r&&r.n===93&&r.watched===r.lost+r.held[0]+r.held[1]+r.released[0]+r.released[1])
  if(arm!=='off')for(const k of Object.keys(I.modes))assert(Number.isFinite(loss(r,k)))
 }
 console.log(arm,Object.entries(metrics).map(([k,f])=>k+' '+fmt(mean(data,f))).join(' · '))
 console.log(...['samples','watched','lost','matched','changed'].map(k=>k+' '+sum(data,r=>r[k])))
}
const base=groups.delay
for(const k of ['held','released'])console.log(k,'safe / stinging',sum(base,r=>r[k][0]),sum(base,r=>r[k][1]))
for(const k of Object.keys(I.modes)){
 console.log(k,'MSE',fmt(mean(base,r=>loss(r,k))),'minus motion',interval(base.map(r=>loss(r,k)-loss(r,'motion'))),
  base.filter(r=>loss(r,k)>loss(r,'motion')).length,'motion wins')
}
for(const arm of ['off','delay','both']){
 console.log('Motion minus',arm,'mean and paired 95% interval')
 for(const [k,f] of Object.entries(metrics))console.log(k,interval(groups.motion.map((r,i)=>f(r)-f(groups[arm][i]))))
}
// Reference decoders use only the visibly held vs relaxing pose.
// The held-out estimate pools the other 15 seas and never reaches fish.
const fixed=r=>((r.held[1]+r.released[0])*.04+(r.held[0]+r.released[1])*.64)/(r.watched-r.lost)
const heldOut=r=>sum(['released','held'],pose=>{
 const others=base.filter(o=>o!==r)
 const y=sum(others,o=>o[pose][1])/sum(others,o=>o[pose][0]+o[pose][1])
 return r[pose][0]*y**2+r[pose][1]*(1-y)**2
})/(r.watched-r.lost)
for(const f of [fixed,heldOut])console.log(f.name,fmt(mean(base,f)),'minus motion',interval(base.map(r=>f(r)-loss(r,'motion'))))
