// Same seeded founders, mutation disabled. Measure living descendants,
// the inherited horizontal assay and simulation time.
const {create,advance}=require('./observatory')
const {successRate}=require('./pond')
const [days=15,repeats=3]=process.argv.slice(2)
for(let i=0;i<repeats;i++){
 const seed=i?'delta-'+i:'delta'
 const [pool]=create(seed,'same','mixed','column')
 for(const mode of ['evolved','neural','planner']){
  const p=structuredClone(pool)
  p.authority=mode
  const start=performance.now()
  const [s]=advance([p],100*days)
  console.log(seed,mode,'living',s.living,'offspring',s.offspring,'births',s.births,
   'horizontal %',Math.round(1000*successRate(p.cells))/10,'ms/tick',((performance.now()-start)/p.t).toFixed(2))
 }
}
