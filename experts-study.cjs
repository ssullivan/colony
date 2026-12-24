'use strict'
// Shadow predictions for the same sensor stream, action and consequence.
// Only the adaptive mixture steers, so this compares prediction error.
const W=require('./warning'),N=require('./pain'),G=require('./pursuit'),T=require('./passage')
const {habitat}=require('./reach.cjs')
const seeds=Array.from({length:6},(_,i)=>'gate-pilot-'+i)
const modes=['proximity','scent','episode','equal','adaptive','zero','calibrated']
const fresh=seeds.map((_,i)=>'scale-check-'+i)
function counter(){return {ticks:0,hits:0,gate:[0,0,0],loss:modes.map(()=>0)}}
function score(m,r,y){
 const same=r.votes[0].map((v,k)=>(v+r.votes[1][k]+r.votes[2][k])/3)
 const forecasts=[...r.votes,same,r.risk,[0,0,0,0,0,0],r.risk.map(v=>v*r.scale)]
 m.ticks++
 m.hits+=Number(y.some(Boolean))
 for(let i=0;i<3;i++)m.gate[i]+=r.gate[i]
 for(let i=0;i<forecasts.length;i++)for(let k=0;k<6;k++)m.loss[i]+=(forecasts[i][k]-y[k])**2/6
}
function run(seed){
 const w=W.enable(G.enable(N.enable(habitat(seed)),'blend'),'mix')
 const row={seed,all:counter(),near:counter(),open:counter(),hit:counter()}
 const commit=W.commit
 W.commit=(p,c,a)=>{
  const r=a.warning,y=c.warning.touch
  if(!a.integration.next.asleep&&r?.votes){
   score(row.all,r,y)
   score(r.bin?row.near:row.open,r,y)
   if(y.some(Boolean))score(row.hit,r,y)
  }
  commit(p,c,a)
 }
 try{for(let t=0;t<400;t++)T.advance(w)}finally{W.commit=commit}
 // Preserve the initial pilot, which predates the calibration experiment.
 if(seeds.includes(seed))for(const key of ['all','open','near','hit'])row[key].loss.pop()
 return row
}
if(require.main===module)console.log(JSON.stringify((process.argv[2]?fresh:seeds).map(seed=>{
 const r=run(seed);console.error(seed,r.all.ticks,r.all.hits);return r
})))
module.exports={modes,seeds,fresh,run}
