'use strict'
// One closed Sunlit Reef per process. Controls use the same body, neural
// controller, prey, tide and predation rules as the browser.
const {setup}=require('./fitness-study.cjs')
const P=require('./pond'),R=require('./living-reef'),H=require('./hunter-learning')
const assert=require('node:assert/strict')
const seeds=Array.from({length:8},(_,i)=>'strike-school-'+(i<4?i+1:i+6))
const ticks=900
function run(seed,mode){
 const w=R.enable(setup(seed)),p=w.basins[0]
 require('./experiments/live-sparse/memory').enable(w,2048)
 const start=require('node:crypto').createHash('sha256').update(JSON.stringify(p)).digest('hex')
 // Reproduce v90 without the later communication and baseline interventions.
 p.social.words='off'
 H.enable(w,mode==='learn'?'absolute':mode)
 const founders=new Set(p.cells.filter(c=>c.hunter).map(c=>c.id))
 const prey=new Set(p.cells.filter(c=>!c.hunter).map(c=>c.id))
 let hunterTicks=0,energy=0,adult=0,defenses=0
 for(let t=1;t<=ticks;t++){
  const before=p.cells.filter(c=>c.hunter).map(c=>[c,c.e,c.due])
  P.step(p)
  for(const [c,e,due] of before){
   hunterTicks++
   energy+=c.e-e+(!due&&c.due?63:0)
  }
  for(const c of p.cells)if(c.age===180&&founders.has(c.parent))adult++
  defenses=p.race.blocks
 }
 const n=p.hunt90.counts
 const active=p.cells.filter(c=>c.hunt90?.pending?.kind>0).length
 const waiting=p.cells.filter(c=>c.hunt90?.pending?.kind===0).length
 assert.equal(n.launched,n.missed+n.lost+n.landed+n.defended+n.switched+n.interrupted+n.rival+n.died+n.travel+active)
 assert.equal(n.waits,n.found+n.empty+n.held+n.abort+waiting)
 if(mode!=='off'){
  assert.equal(p.hunts,n.landed+n.incidental)
  assert.equal(defenses,n.defended+n.blocked)
 }
 return {seed,mode,start,ticks,width:p.fly.association,founders:founders.size,prey:prey.size,hunterTicks,energy,adult,
  alive:p.cells.filter(c=>founders.has(c.id)).length,grazers:p.cells.filter(c=>prey.has(c.id)).length,
  captures:p.hunts,defenses,active,waiting,...n}
}
if(require.main===module){
 const [i,mode]=process.argv.slice(2)
 assert(seeds[i]&&H.modes.includes(mode))
 console.log(JSON.stringify(run(seeds[i],mode)))
}
module.exports={run,seeds,ticks,modes:H.modes.filter(k=>k!=='absolute')}
