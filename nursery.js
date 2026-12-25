'use strict'

// Select a smaller founding school after generating all traits, chemistry
// and habitats. This keeps the same individuals comparable across copies.
const Nursery=(()=>{
 const names={coast:'Small school · Extended lives',standard:'Standard',long:'Long lives',small:'Smaller schools',shelter:'Longer protection',
  spacing:'Recovery between broods',haven:'Small schools + protection + recovery'}
 function sample(p,smallSea=true,coast=false){
  const keep=new Set()
  let h=(p.state^0xff213f79)>>>0
  for(const hunter of [false,true]){
   const group=p.cells.filter(c=>!!c.hunter===hunter)
   for(let i=group.length-1;i>0;i--){
    h=(Math.imul(h,1664525)+1013904223)>>>0
    const j=Math.floor(h/4294967296*(i+1))
    ;[group[i],group[j]]=[group[j],group[i]]
   }
   const n=coast?(smallSea?12:p.basin.i===0?8:7):smallSea?21:p.basin.i<3?13:12
   const predators=p.predation?(coast?(smallSea||p.basin.i===0?2:1):smallSea?3:p.basin.i===4?1:2):0
   for(const c of group.slice(0,hunter?predators:n-predators))keep.add(c)
  }
  return keep
 }
 function seed(w,mode){
  if(!Object.hasOwn(names,mode))throw Error('Unknown childhood setting')
  const original=w.basins.length===3
  if((!original&&w.basins.length!==5)||w.basins.some((p,i)=>p.t||p.nursery||p.cells.length!==(original?36:i<3?22:21)||p.cells.some(c=>c.age||c.gen)))
   throw Error('Set founding school size only at world creation')
  for(const p of w.basins){
   const coast=mode==='coast',fewer=coast||mode==='small'||mode==='haven'
   p.nursery=coast?
    {mode,guard:320,spacing:true,ripe:600,need:180,gap:750,bodyCost:.32,elder:8000,lifespan:12000}:
    mode==='long'?
    {mode,guard:180,spacing:true,ripe:400,need:170,gap:500,bodyCost:.6}:
    {mode,guard:mode==='shelter'||mode==='haven'?100:35,spacing:mode==='spacing'||mode==='haven'}
   if(fewer){
    const keep=sample(p,original,coast)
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
