'use strict'
const L=require('./skeptic-trial')
const runs=[],size=12
for(const seed of L.seeds){
 const tank=L.founder(seed)
 const entry={seed}
 for(const world of L.worlds){
  const rows=tank.cells.slice(0,size).map(c=>{
   const trial=L.test(c,world)
   let result
   do result=trial.next();while(!result.done)
   return result.value
  })
  entry[world]=Object.fromEntries(L.modes.map(mode=>[mode,L.summary(rows.map(row=>row[mode]))]))
  console.error(seed,world,...L.modes.map(mode=>{
   const v=L.add(entry[world][mode].slice(6,12))
   return [(v.loss/v.n).toFixed(3),(v.visits/v.safe).toFixed(3)]
  }))
 }
 runs.push(entry)
}
console.log(JSON.stringify({size,runs},null,2))
