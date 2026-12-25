'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const {start,check}=require('./expanse-check.cjs')
const N=require('./anemones'),T=require('./passage'),O=require('./optic')
const {paired}=require('./silver-report.cjs')
const modes=['revise','adaptive']
const seeds=Array.from({length:12},(_,i)=>'ink-garden-'+i)
function run(seed,mode){
 const w=O.enable(start('long',true,seed),'split')
 for(const p of w.basins)p.navigation.outcomes=true
 require('./pursuit').enable(w,'blend')
 N.enable(w,mode)
 require('./thickets').plant(w)
 require('./turnover').cycle(w)
 const founders=check(w).filter(c=>!c.hunter)
 const stats={seed,mode,adults:0}
 for(let tick=1;tick<=900;tick++){
  T.advance(w)
  for(const p of w.basins)for(const c of p.cells)if(c.parent!=null&&c.age===180)stats.adults++
  if(tick%100===0)check(w)
  if(tick===450||tick===900){
   stats['visits'+tick]=w.basins.reduce((s,p)=>s+p.anemones.visits,0)
   stats['stings'+tick]=w.basins.reduce((s,p)=>s+p.anemones.stings,0)
  }
 }
 const live=new Set(check(w))
 stats.alive=founders.filter(c=>live.has(c)).length
 stats.net=stats.visits900-2*stats.stings900
 stats.repeats=stats.loss=stats.fixedLoss=0
 for(const c of founders){
  const m=c.anemone.context.reliability
  if(m)for(const k of ['repeats','loss','fixedLoss'])stats[k]+=m[k]
 }
 return stats
}
module.exports={run,seeds}
if(require.main===module)main()
function main(){
 if(process.argv[2]==='--one'){
  const i=Number(process.argv[3])
  console.log(JSON.stringify(run(seeds[Math.floor(i/2)],modes[i%2])))
  return
 }
 const dir=process.argv[2]
 const data=dir?Array.from({length:24},(_,i)=>JSON.parse(fs.readFileSync(dir+'/'+i+'.json'))):require('./reliability-seas.json')
 assert.equal(data.length,24)
 for(const [i,r] of data.entries()){
  assert.equal(r.seed,seeds[Math.floor(i/2)])
  assert.equal(r.mode,modes[i%2])
  assert.equal(r.net,r.visits900-2*r.stings900)
  assert.equal(r.repeats>0,r.mode==='adaptive')
  assert(r.visits900>=r.stings900&&r.alive<=93)
  for(const k of ['loss','fixedLoss'])assert(r[k]>=0&&r[k]<=r.repeats)
 }
 for(const k of ['visits450','stings450','visits900','stings900','net','alive','adults','repeats','loss','fixedLoss']){
  const rows=modes.map(m=>data.filter(r=>r.mode===m).map(r=>r[k]))
  console.log(k,rows.map(xs=>xs.reduce((a,b)=>a+b,0)),paired(rows[1],rows[0]))
 }
 const repeated=data.filter(r=>r.mode==='adaptive')
 const rates=['loss','fixedLoss'].map(k=>repeated.map(r=>r[k]/r.repeats))
 console.log('Mean squared error per sea, learned vs fixed',rates.map(xs=>xs.reduce((a,b)=>a+b,0)/xs.length),paired(...rates))
 if(dir)fs.writeFileSync('reliability-seas.json',JSON.stringify(data)+'\n')
}
