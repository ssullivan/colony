'use strict'
const ImpactBrain=(()=>{
 const weights=typeof module==='undefined'?ImpactWeights:require('./impact-weights')
 const sigmoid=x=>1/(1+Math.exp(-x))
 function forward(params,x,command){
  let hidden
  let v=x.concat(command).map((q,i)=>(q-params.center[i])/params.scale[i])
  for(const k of [0,2,4]){
   if(k===4)hidden=v
   const matrix=params['layers.'+k+'.weight'],bias=params['layers.'+k+'.bias']
   v=matrix.map((row,i)=>{
    let y=bias[i]
    for(let j=0;j<row.length;j++)y+=v[j]*row[j]
    return k===4?y:y*sigmoid(y)
   })
  }
  return {hidden,logits:v}
 }
 function predict(x,command){
  const {logits:v}=forward(weights,x,command)
  return [10*v[0],10*v[1],10*v[2],sigmoid(v[3]),sigmoid(v[4])]
 }
 const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
 function cost(q,base,i){
  return 8*q[4]+2.5*q[3]+.35*distance(q,base)+(i===0?0:.25)
 }
 function choose(rows){
  let pick=0
  for(let i=1;i<rows.length;i++)if(cost(rows[i],rows[0],i)<cost(rows[pick],rows[0],pick))pick=i
  return pick
 }
 function compare(x,cmd){
  const predicted=cmd.map(q=>predict(x,q))
  return {predicted,pick:choose(predicted)}
 }
 return {forward,predict,distance,cost,choose,compare}
})()
if(typeof module!=='undefined')module.exports=ImpactBrain
