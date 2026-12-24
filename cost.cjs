// Same founders and food at tick zero. Later events diverge between ponds.
const {pond,step}=require('./pond')
for(const seed of ['delta','fern','sand']){
 for(const [precision,cost] of [[8,1],[8,0],[18,1],[18,0]]){
  const p=pond(seed,true,'mixed')
  Object.assign(p,{precision,cost})
  for(let t=0;t<2000;t++)step(p)
  console.log(seed,precision,cost,'deep / total on day 20',p.cells.filter(c=>c.deep).length,p.cells.length)
 }
}
