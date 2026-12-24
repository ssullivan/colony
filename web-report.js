'use strict'

// Final snapshots contain both sides of the conservation equation. The
// simulation runner additionally checks all three basins on every tick.
const WebReport=(()=>{
 const count=12,duration=10000,epsilon=1e-5,baseline=1045
 const mean=(rows,read)=>rows.reduce((s,r)=>s+read(r),0)/rows.length
 function assess(rows){
  if(rows.length!==count)throw Error('Need 12 seas')
  let worst=0
  const whole=x=>Number.isSafeInteger(x)&&x>=0
  for(const [j,r] of rows.entries()){
   if(r.seed!=='longwater-'+j||r.end!==duration||!whole(r.median)||!r.median||r.median>6000||
     r.basins.length!==3||r.history.length!==40||r.min.length!==2||!r.min.every(whole)||
     r.missing.length!==2||r.missing.some((t,i)=>(t==null)!==(r.min[i]>0)||t!=null&&(!whole(t)||!t||t>duration))||
     r.history.some((line,i)=>line.length!==4||!line.every(whole)||line[0]<r.min[0]||line[1]<r.min[1]||
      line[2]>Math.min(line[0],i?r.history[i-1][2]:93)||i>0&&line[3]<r.history[i-1][3]))throw Error('Invalid census for '+r.seed)
   let net=0
   for(const b of r.basins){
    const pools=['algae','plants','food','fish','debris','buried'].map(k=>b.pools[k])
    if(![...pools,b.opening,b.sun,b.heat,b.imports,b.exports,b.maxError,b.stock,b.expected,b.expired,b.carcasses,b.waste].every(x=>Number.isFinite(x)&&x>=0)||
      !Number.isFinite(b.error)||!whole(b.deaths)||!whole(b.spawned))throw Error('Invalid ledger')
    const total=pools.reduce((a,b)=>a+b,0),flow=b.imports-b.exports
    const expected=b.opening+b.sun+flow-b.heat
    worst=Math.max(worst,b.maxError,Math.abs(total-expected),Math.abs(b.stock-total),Math.abs(expected-b.expected),Math.abs(b.error))
    net+=flow
   }
   worst=Math.max(worst,Math.abs(net))
  }
  const median=mean(rows,r=>10*Math.ceil(r.median/10))
  const survived=rows.filter(r=>r.min[0]&&r.min[1]).length
  const gates=[worst<epsilon,survived===count,Math.abs(median/baseline-1)<=.1]
  return {median,survived,baseline,worst,gates,passed:gates.every(Boolean)}
 }
 return {assess,mean,baseline,epsilon,duration}
})()
if(typeof module!=='undefined')module.exports=WebReport
