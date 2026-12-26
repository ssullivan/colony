'use strict'

// Select a smaller founding school after generating all traits, chemistry
// and habitats. This keeps the same individuals comparable across copies.
const Nursery=(()=>{
 const names={hunters:'Extended lives · Larger hunting population',coast:'Small school · Extended lives',standard:'Standard',long:'Long lives',small:'Smaller schools',
  spacing:'Recovery between broods',haven:'Small schools + recovery'}
 function sample(p,smallSea=true,coast=false,largerHunt=false){
  const keep=new Set()
  let h=(p.state^0xff213f79)>>>0
  // Keep the original grazers and draw extra hunters from the same pool.
  const first=p.basin.i===0
  let n=smallSea?21:p.basin.i<3?13:12
  let predators=smallSea?3:p.basin.i===4?1:2
  if(coast){
   predators=smallSea||first?2:1
   if(largerHunt)predators=smallSea?(first?4:3):2
   n=(smallSea?10:6)+predators
  }
  if(!p.predation)predators=0
  for(const hunter of [false,true]){
   const group=p.cells.filter(c=>!!c.hunter===hunter)
   for(let i=group.length-1;i>0;i--){
    h=(Math.imul(h,1664525)+1013904223)>>>0
    const j=Math.floor(h/4294967296*(i+1))
    ;[group[i],group[j]]=[group[j],group[i]]
   }
   for(const c of group.slice(0,hunter?predators:n-predators))keep.add(c)
  }
  return keep
 }
 function seed(w,mode){
  if(!Object.hasOwn(names,mode))throw Error('Unknown childhood setting')
  const original=w.basins.length===3
  if((!original&&w.basins.length!==5)||w.basins.some((p,i)=>p.t||p.nursery||p.cells.length!==(original?36:i<3?22:21)||p.cells.some(c=>c.age||c.gen)))
   throw Error('Set founding school size only at world creation')
  const largerHunt=mode==='hunters',coast=largerHunt||mode==='coast'
  const fewer=coast||mode==='small'||mode==='haven'
  for(const p of w.basins){
   p.nursery=coast?
    {mode,spacing:true,ripe:600,need:180,gap:750,bodyCost:.32,elder:8000,lifespan:12000}:
    mode==='long'?
    {mode,spacing:true,ripe:400,need:170,gap:500,bodyCost:.6}:
    {mode,spacing:mode==='spacing'||mode==='haven'}
   if(fewer){
    const keep=sample(p,original,coast,largerHunt)
    for(const c of p.cells)if(!keep.has(c))delete p.origins[c.root]
    p.cells=p.cells.filter(c=>keep.has(c))
    p.births=p.cells.length
    if(coast)p.nursery.capacity=p.cells.length+2
    if(typeof module==='undefined')resetFounders(p)
    else require('./pond').resetFounders(p)
   }
  }
  return w
 }
 return {sample,seed,names}
})()
if(typeof module!=='undefined')module.exports=Nursery
