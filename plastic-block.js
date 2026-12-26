'use strict'

// Rank-two changes to the six projections in the shared loop. The forward
// kernel is also used by v111. Only a training replay records activations.
const PlasticBlock=(()=>{
 const loop=typeof module==='undefined'?LoopBrain:require('./loop-brain')
 const D=32,H=4,W=D/H,F=64,R=2
 let offset=0,count=0
 const layers=[[D,D],[D,D],[D,D],[D,D],[D,F],[F,D]].map(([a,b])=>{
  const layer={a,b,offset,left:count,right:count+R*a}
  offset+=a*b;count+=R*(a+b)
  return layer
 })
 function init(random){
  const w=Array(count).fill(0)
  for(const {left,right} of layers)for(let i=left;i<right;i++)w[i]=.46*(random()-random())
  return w
 }
 function merge(base,w){
  const g=Float64Array.from(base)
  for(const {a,b,offset,left,right} of layers)for(let j=0;j<b;j++)for(let r=0;r<R;r++){
   const v=w[right+j*R+r]
   for(let i=0;i<a;i++)g[offset+j*a+i]+=w[left+r*a+i]*v
  }
  return g
 }
 // Vector-Jacobian products for the input and both factors of B A.
 function project(k,x,dy,g,w,dw){
  const {a,b,offset,left,right}=layers[k],dx=new Float64Array(x.length)
  for(let t=0;t<x.length/a;t++){
   for(let j=0;j<b;j++){
    const d=dy[t*b+j]
    if(!d)continue
    for(let i=0;i<a;i++)dx[t*a+i]+=d*g[offset+j*a+i]
   }
   for(let r=0;r<R;r++){
    let u=0,v=0
    for(let i=0;i<a;i++)u+=w[left+r*a+i]*x[t*a+i]
    for(let j=0;j<b;j++){
     const index=right+j*R+r
     v+=dy[t*b+j]*w[index]
     dw[index]+=dy[t*b+j]*u
    }
    for(let i=0;i<a;i++)dw[left+r*a+i]+=v*x[t*a+i]
   }
  }
  return dx
 }
 function residual(x,z,dy,skip){
  for(let i=0;i<x.length;i+=D){
   let square=0,radial=0
   for(let k=i;k<i+D;k++){
    square+=x[k]*x[k]
    radial+=dy[k]*z[k]
   }
   const inv=1/Math.sqrt(.00001+square/D)
   for(let k=i;k<i+D;k++)dy[k]=skip[k]+inv*(dy[k]-z[k]*radial/D)
  }
  return dy
 }
 function backward(t,dy,g,w,dw){
  const {input,first,q,key,v,weights,attended,middle,second,hidden}=t
  const dh=project(5,hidden,dy,g,w,dw)
  for(let i=0;i<dh.length;i++)dh[i]*=1-hidden[i]*hidden[i]
  const dm=residual(middle,second,project(4,second,dh,g,w,dw),dy)
  const da=project(3,attended,dm,g,w,dw),n=q.length/D
  const dq=new Float64Array(q.length),dk=new Float64Array(q.length),dv=new Float64Array(q.length)
  for(let i=0;i<q.length;i+=W)for(let j=0;j<n;j++){
   const p=weights[i/W*n+j],start=j*D+i%D
   let s=0
   for(let k=0;k<W;k++){
    s+=da[i+k]*(v[start+k]-attended[i+k])
    dv[start+k]+=p*da[i+k]
   }
   s*=p/Math.sqrt(W)
   for(let k=0;k<W;k++){
    dq[i+k]+=s*key[start+k]
    dk[start+k]+=s*q[i+k]
   }
  }
  const a=project(0,first,dq,g,w,dw),b=project(1,first,dk,g,w,dw),c=project(2,first,dv,g,w,dw)
  for(let i=0;i<a.length;i++)a[i]+=b[i]+c[i]
  return residual(input,first,a,dm)
 }
 const scratch={}
 function pass(x,g,tape){
  const t=tape?{input:x.slice()}:null
  loop.block(x,g,D,H,F,t||scratch,t)
  if(t)tape.push(t)
 }
 function gradient(tape,dy,g,w){
  const dw=new Float64Array(count)
  for(let i=tape.length-1;i>=0;i--)dy=backward(tape[i],dy,g,w,dw)
  return {dx:dy,dw}
 }
 return {init,merge,pass,gradient,layers,baseSize:offset,count}
})()
if(typeof module!=='undefined')module.exports=PlasticBlock
