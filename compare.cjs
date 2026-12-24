const {pond}=require('./pond')
const {run,modes}=require('./trials')
const founders=['brine','opal','moss'].flatMap(seed=>pond(seed,true,'mixed').cells.filter(c=>c.deep))
for(const moving of [false,true]){
 for(const [name,mode] of [modes[2],modes[4]]){
  const row=[]
  for(const kind of ['v6','actor','hybrid','shipped']){
   let hits=0,ticks=0
   for(const c of founders){
    const r=run(c.brain,{...mode,prior:kind==='shipped'?undefined:kind!=='actor'},{moving,deep:kind==='v6'?null:c.deep})
    hits+=r.hits
    ticks+=r.ticks
   }
   row.push([kind,hits,Math.round(ticks/(12*founders.length)*10)/10])
  }
  console.log(moving?'Orbit':'Still',name,row)
 }
}
