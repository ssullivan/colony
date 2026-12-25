'use strict'
// One complete open ocean per run. Aggregate by seed, never by individual.
process.env.COLONY_WIDTH='1440'
const F=require('./frontier'),T=require('./passage'),web=require('./food-web'),assert=require('node:assert/strict')
const modes=['legacy','choice','mysids','swarm','once','loop'],seeds=['delta','brine-1','brine-2','brine-3','brine-4','brine-5']
function run(mode,seed,ticks=1500,summarize){
 assert(modes.includes(mode)||['planning','oneStroke','deliberate','noReview','adaptive','fixedGate','blindGate','trained','shuffled'].includes(mode))
 const w=F.start(seed,mode)
 const fish=()=>w.basins.flatMap(p=>p.cells)
 const founders=fish(),hunters=founders.filter(c=>c.hunter)
 assert.equal(hunters.length,6)
 const start=w.basins.reduce((n,p)=>n+p.web.opening,0)
 const row={seed,mode,ticks,start,opening:hunters.reduce((s,c)=>s+c.e,0),absorbed:0,harm:0,hunterTicks:0,
  alive600:0,alive900:0,alive:0,young:0,grazers:0,grazerFounders:0,fish:0,pods:0,mysids:0,silvers:0,
  shrimpLeft:0,copepodsLeft:0,digestionStarts:0,opportunities:0,updates:0,looks:0,passes:0,lessons:0,changed:0,error:0}
 for(let t=1;t<=ticks;t++){
  const alive=fish()
  for(const c of hunters)if(alive.includes(c)){
   row.hunterTicks++
   for(const q of c.gut.packets)if(q.steps===1){
    row.digestionStarts++;if(q.value<0)row.harm++
   }
  }
  T.advance(w)
  for(const p of w.basins){
   row.error=Math.max(row.error,Math.abs(web.audit(p).error))
   assert(row.error<1e-5,seed+' '+mode+' energy error at '+t)
  }
  if(t===600||t===900)row['alive'+t]=fish().filter(c=>hunters.includes(c)).length
 }
 for(const c of hunters){
  row.absorbed+=c.intake100||0
  for(const key of ['looks','passes','lessons','changed'])row[key]+=c.loop100?.[key]||0
  row.updates+=c.diet100?.updates||0
  row.opportunities+=c.diet100?.seen||0
 }
 for(const c of fish()){
  if(c.hunter){
   if(hunters.includes(c))row.alive++
   else row.young++
  }else{row.grazers++;if(founders.includes(c))row.grazerFounders++}
 }
 for(const p of [...w.basins,...Object.values(w.ocean.rest)]){
  row.silvers+=p.web.shoal.fish.length
  row.fish+=p.hunts
  row.pods+=p.web.pods.hunter
  row.mysids+=p.web.mysids?.hunter||0
  for(const f of p.food)if(f.pod)row[f.pod.mysid?'shrimpLeft':'copepodsLeft']++
 }
 row.absorbed=+row.absorbed.toFixed(2)
 if(summarize)summarize(row,founders)
 return row
}
if(require.main===module)console.log(JSON.stringify(run(process.argv[2],process.argv[3],Number(process.argv[4])||1500)))
module.exports={seeds,modes,run}
