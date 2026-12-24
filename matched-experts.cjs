'use strict'
// Give all five nonzero predictors the identical online calibrator on
// identical experiences. The calibrated adaptive blend controls movement.
const W=require('./warning'),N=require('./pain'),G=require('./pursuit'),T=require('./passage')
const {habitat}=require('./reach.cjs')
const seeds=Array.from({length:6},(_,i)=>'matched-gates-'+i)
const modes=['proximity','scent','episode','equal','adaptive','zero']
function run(seed){
 const w=W.enable(G.enable(N.enable(habitat(seed)),'blend'),'calibrated')
 const fits=new WeakMap()
 const row={seed,n:0,hits:0,loss:modes.map(()=>0),impact:modes.map(()=>0)}
 const commit=W.commit
 W.commit=(p,c,a)=>{
  const r=a.warning,y=c.warning.touch
  if(!a.integration.next.asleep&&r?.votes){
   if(!fits.has(c))fits.set(c,modes.map(()=>[[0,0],[0,0]]))
   const equal=r.votes[0].map((v,k)=>(v+r.votes[1][k]+r.votes[2][k])/3)
   const hit=y.some(Boolean)
   row.n++;row.hits+=+hit
   for(const [i,output] of [...r.votes,equal,r.raw,[0,0,0,0,0,0]].entries()){
    const fit=fits.get(c)[i][r.bin]
    const scale=Math.min(1,fit[0]/(.25+fit[1]))
    if(i===4&&scale!==r.scale)throw Error('Calibration mismatch')
    fit[0]*=.985;fit[1]*=.985
    for(let k=0;k<6;k++){
     const loss=(output[k]*scale-y[k])**2/6
     row.loss[i]+=loss
     if(hit)row.impact[i]+=loss
     fit[0]+=output[k]*y[k]
     fit[1]+=output[k]**2
    }
   }
  }
  commit(p,c,a)
 }
 try{for(let t=0;t<400;t++)T.advance(w)}finally{W.commit=commit}
 return row
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(process.argv[2])))
 else{
  const exec=require('node:util').promisify(require('node:child_process').execFile)
  const rows=[]
  let n=0
  async function worker(){
   while(n<seeds.length){
    const i=n++,r=rows[i]=JSON.parse((await exec(process.execPath,[__filename,seeds[i]])).stdout)
    console.error(r.seed,r.n,r.hits)
   }
  }
  Promise.all([worker(),worker()]).then(()=>console.log(JSON.stringify(rows)))
 }
}
module.exports={run,seeds,modes}
