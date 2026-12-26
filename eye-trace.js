'use strict'
// Reconstruct the signed terms of a projection from the same sparse tape
// used by visual learning. Does not advance a fish or update any weights.
const EyeTrace=(()=>{
 function map(u,field,i){
  if(field.vc){
   const net=u.spatial.cortex,v=field.vc
   const terms=Float64Array.from({length:64},(_,s)=>{
    let value=0
    for(let k=s*4;k<s*4+4;k++)value+=net.read[i*256+k]*v.local[k]
    return value
   })
   const direct=i<12?net.path[i]*v.direct[i]:0,sparse=i<12&&v.mb?v.mb.out[i]:0
   const sum=v.sum[i],conv=terms.reduce((a,b)=>a+b,0)
   if(Math.abs(conv+direct+sparse-sum)>1e-9)throw Error('Unaccounted visual input')
   return {terms,sum,output:Math.tanh(sum),conv,direct,sparse}
  }
  const {grid,detail}=field,b=u.spatial.blend,o=4*i
  let sum=0,n=0
  const terms=new Float64Array(1024)
  for(let j=0;j<1024;j++)if(grid[j]){
   const x=grid[j]+b[o]*detail[n]+b[o+1]*detail[n+1]+b[o+2]*detail[n+2]+b[o+3]*detail[n+3]
   sum+=terms[j]=u.visual[1024*i+j]*x
   n+=4
  }
  return {terms,sum,output:Math.tanh(sum)}
 }
 function trace(u,a){
  return a.images.map((v,j)=>{
   const r=map(u,a.fields[j%2],j>>1)
   if(r.output!==v)throw Error('Projection does not match frozen exposure')
   return r
  })
 }
 return {map,trace}
})()
if(typeof module!=='undefined')module.exports=EyeTrace
