'use strict'
process.env.COLONY_WIDTH='1440'
const F=require('./frontier'),T=require('./passage'),web=require('./food-web')
const seed=process.argv[2]||'delta',ticks=Number(process.argv[3]||1200)
function run(ocean){
 const w=ocean?F.start(seed,'legacy'):require('./coast-study.cjs').setup(seed)
 if(!ocean){
  web.enable(w,{shoal:'learn'})
  require('./kelp').shores(w)
 }
 const times=[]
 let error=0,peak=0
 for(let i=0;i<ticks;i++){
  const start=performance.now()
  T.advance(w)
  times.push(performance.now()-start)
  peak=Math.max(peak,w.basins.length)
  for(const p of w.basins){
   error=Math.max(error,Math.abs(web.audit(p).error))
   if(!(error<1e-5))throw Error('Energy drift at '+i+' in '+p.seed)
  }
 }
 times.sort((a,b)=>a-b)
 console.log({ocean,seed,ticks,peak,error,alive:w.basins.reduce((n,p)=>n+p.cells.length,0),
  explored:Object.keys(w.ocean?.visited||{}).length,moves:w.ocean?.moves,returns:w.returns,
  mean:times.reduce((a,b)=>a+b,0)/ticks,p50:times[Math.floor(ticks*.5)],p95:times[Math.floor(ticks*.95)]})
}
run(false);run(true)
