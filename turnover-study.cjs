'use strict'
// Observer only. Neither branch labels nor the results of the probes
// are accessible from a swimmer. All branches start from the same sea.
const assert=require('node:assert/strict')
const R=require('./turnover'),N=require('./anemones'),T=require('./passage')
const {create}=require('./personal-study.cjs'),{batch}=require('./curiosity-study.cjs')
const seeds=Array.from({length:24},(_,i)=>'molting-'+i)
const grazers=w=>w.basins.flatMap(p=>p.cells.filter(c=>!c.hunter&&!c.gen))
const policies=['learn','revise','witness','shifted']
function fork(source,mode,turn){
 const w=structuredClone(source)
 N.enable(w,mode)
 const sys=w.basins[0].anemones
 const key=structuredClone(sys)
 R.swap(key,R.period+1)
 if(!turn)R.cycle(w,false)
 const {safe,harm}=key.season
 const group=grazers(w)
 const refs=group.map(c=>{
  const cues=N.names.map((_,i)=>N.features(c,i,false))
  return {c,cues,old:cues.map(x=>N.recall(c.anemone.context,x).risk>.18),
   visits:c.anemone.visits,stings:c.anemone.stings}
 })
 const parents=new Set(group.map(c=>c.id))
 // Each grazer is asked about the exact same four cues it saw in
 // the split-time probe. No new observations are committed here.
 function score(){
  const out={release:0,avoid:0,falseRelease:0,falseAvoid:0}
  for(const {c,cues,old} of refs){
   for(let k=0;k<4;k++){
    const high=N.forecast(mode,c.anemone.context,cues[k])>.18
    if(old[k]===high)continue
    if(k===safe&&old[k])out.release++
    if(k===harm&&!old[k])out.avoid++
    if(k!==safe&&sys.sting.includes(k)&&old[k])out.falseRelease++
    if(k!==harm&&!sys.sting.includes(k)&&!old[k])out.falseAvoid++
   }
  }
  return out
 }
 const totals={n:group.length,blocked:refs.filter(r=>r.old[safe]).length,
  open:refs.filter(r=>!r.old[harm]).length,safe,harm,steps:[]}
 let young=0
 for(let t=1;t<=R.period;t++){
  T.advance(w)
  for(const p of w.basins)for(const c of p.cells)if(!c.age&&parents.has(c.parent))young++
  if(t%150)continue
  const live=grazers(w)
  const r={tick:t,alive:live.length,energy:live.reduce((s,c)=>s+c.e,0),young,
   visits:0,stings:0,seen:0,direct:0,...score()}
  for(const {c,visits,stings} of refs){
   r.visits+=c.anemone.visits-visits;r.stings+=c.anemone.stings-stings
   r.seen+=c.anemone.context.changes?.seen||0
   r.direct+=c.anemone.context.changes?.direct||0
  }
  totals.steps.push(r)
 }
 for(const p of w.basins)assert.deepEqual(p.anemones.sting,turn?key.sting:source.basins[0].anemones.sting)
 return totals
}
function run(seed){
 const w=N.enable(create(seed))
 R.cycle(w)
 for(let i=0;i<R.period;i++)T.advance(w)
 const result={seed,original:w.basins[0].anemones.sting,changed:{},stable:{}}
 for(const mode of policies){
  result.changed[mode]=fork(w,mode,true)
  if(mode!=='shifted')result.stable[mode]=fork(w,mode,false)
 }
 return result
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(process.argv[2])))
 else batch(seeds.map(s=>[s]),__filename,8).then(rows=>console.log(JSON.stringify(rows)))
}
module.exports={run,fork,seeds}
