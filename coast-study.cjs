'use strict'
process.env.COLONY_WIDTH='1440'
const assert=require('node:assert/strict'),P=require('./pond'),T=require('./passage')
function setup(seed,mode='coast',marks=true){
 const a=P.pond(seed,true,'deep','column',true,true,null,22)
 P.setPredation(a,true)
 for(const name of ['language','integrated','social','sea','body','expectations','places'])require('./'+name).enable(a)
 const w=T.extend(T.expand(T.connect(a,true,22),22))
 require('./reach.cjs').install(w,true)
 require('./nursery').seed(w,mode)
 require('./experiments/live-sparse/memory').enable(w)
 require('./pleasure').enable(w,'full')
 require('./hydro').enable(w,true,true)
 require('./hydro').optic.enable(w,'split')
 for(const b of w.basins)b.navigation.trail=b.navigation.outcomes=true
 require('./pain').enable(w,'local')
 require('./hunter-learning').enable(w)
 require('./pursuit').enable(w,'blend')
 require('./living-reef').enable(w)
 require('./personal').enable(w,'watch')
 require('./liquid').enable(w)
 if(marks)require('./free-marks').enable(w)
 return w
}
module.exports={setup}
if(require.main===module){
 const [seed='delta',mode='coast',marks='yes',steps='1500']=process.argv.slice(2)
 const w=setup(seed,mode,marks==='yes'),all=()=>w.basins.flatMap(p=>p.cells)
 const founders=all(),initial=founders.length
 const subset=mode==='coast'?founders:w.basins.flatMap(p=>[...require('./nursery').sample(p,false,true)])
 const start=performance.now()
 let ticks=0,through=0
 for(let t=1;t<=+steps;t++){
  T.advance(w)
  const alive=new Set(all()),n=founders.filter(c=>alive.has(c)).length
  const matched=subset.filter(c=>alive.has(c)).length
  ticks+=n;through+=matched
  if(t%300===0||t===+steps){
   const total=f=>w.basins.reduce((v,p)=>v+(f(p)??0),0)
   const energy=total(p=>p.nursery.deaths?.energy),hunted=total(p=>p.nursery.deaths?.hunted),age=total(p=>p.nursery.deaths?.age)
   const born=total(p=>p.births)-initial
   assert.equal(alive.size,initial+born-energy-hunted-age)
   const stats={}
   for(const k in w.basins[0].nests?.free)stats[k]=total(p=>p.nests.free[k])
   console.log(JSON.stringify({seed,mode,marks,t,initial,alive:n,matched,through:Math.round(through/36),
    meanThrough:Math.round(ticks/initial),living:alive.size,born,energy,hunted,age,
    ms:+((performance.now()-start)/t).toFixed(2),lifts:total(p=>p.nests?.lifts),drops:total(p=>p.nests?.drops),
    spills:total(p=>p.nests?.spills),...stats}))
  }
 }
}
