'use strict'

// Sparse, quantized genomes. Each row starts with a bias and continues with
// (source, weight) pairs. Negative sources address the previous memory state.
const Cortex=(()=>{
 const zeros=n=>Array(n).fill(0)
 const clamp=(x,b=1)=>Math.max(-b,Math.min(b,x))
 const logistic=x=>1/(1+Math.exp(-x))
 const pick=(rng,n)=>Math.floor(rng()*n)
 const weight=rng=>pick(rng,97)-48||1
 function row(rng,width,count){
  const r=[pick(rng,11)-5]
  while(r.length<1+2*Math.min(width,count)){
   const j=pick(rng,width)
   if(!linked(r,j))r.push(j,weight(rng))
  }
  return r
 }
 function linked(r,j){
  for(let k=1;k<r.length;k+=2)if(r[k]===j)return true
  return false
 }
 function create(rng){
  const rows=(n,w,k)=>Array.from({length:n},()=>row(rng,w,k))
  const gates=rows(48,24,4)
  gates.forEach((r,i)=>{
   r.push(-1-i%16,weight(rng))
   if(i<16)r[0]-=40 // A small initial update gate retains the cue.
  })
  return {layers:[rows(24,12,4),gates,rows(12,16,5),rows(8,12,5),rows(5,8,6)],edit:'Founder'}
 }
 function width(net,i){return i<0?12:i===1?16:net.layers[i].length}
 function size(net){
  let edges=0,units=0
  net.layers.forEach((rows,i)=>{
   units+=width(net,i)
   for(const r of rows)edges+=(r.length-1)/2
  })
  return {units,edges,depth:net.layers.length,cost:edges*.000018+units*.00006}
 }
 // One compact integer per neuron. The low three bits select a curve.
 // Gain is quantized in twentieths, so 160 encodes the original tanh.
 const types=['Tanh','ReLU','SiLU','Gaussian','Sine','Sigmoid','Identity','Threshold']
 const standard=160
 function gene(net,i,k){return net.functions?.[i][k]??standard}
 function activate(code,sum,output=false){
  const x=sum*(code>>3)/20
  let y
  switch(code&7){
   case 0:return Math.tanh(x)
   case 1:y=Math.max(0,x);break
   case 2:y=x*logistic(x);break
   case 3:return Math.exp(-x*x)
   case 4:return Math.sin(x)
   case 5:return logistic(x)
   case 6:y=x;break
   case 7:return x>0?1:0
  }
  return clamp(y,output?1:3)
 }
 function mutate(net,rng,forced,variants){
  const layers=net.layers.map(rows=>rows.map(r=>r.slice()))
  const next={layers,edit:'Weights'}
  const genes=net.functions?.map(layer=>layer.slice())||
   (variants?layers.map((_,i)=>Array(width(net,i)).fill(standard)):null)
  if(genes)next.functions=genes
  for(const rows of layers)for(const r of rows)for(let j=0;j<r.length;j+=2){
   if(rng()<.035)r[j]=clamp(r[j]+pick(rng,21)-10,96)
  }
  const roll=forced??rng()
  if(roll<.04&&layers.length<7){
   // Insert a near-identity block in the planning pathway.
   const i=3+pick(rng,layers.length-4)
   const block=layers[i-1].map((_,k)=>[0,k,48])
   layers.splice(i,0,block)
   genes?.splice(i,0,Array(block.length).fill(standard))
   next.edit='Inserted layer'
  }else if(roll<.07&&layers.length>5){
   // Remove a block and remap its outgoing connections.
   const i=3+pick(rng,layers.length-5)
   genes?.splice(i,1)
   const removed=layers.splice(i,1)[0]
   for(const r of layers[i])for(let j=1;j<r.length;j+=2)r[j]=removed[r[j]][1]
   next.edit='Pruned layer'
  }else if(roll<.31){
   // Fixed memory and decision widths keep the learning heads compatible.
   const i=rng()<.35?0:2+pick(rng,layers.length-4)
   const rows=layers[i], downstream=layers[i+1]
   if((roll<.20&&rows.length<32)||rows.length<=6){
    const dest=downstream[pick(rng,downstream.length)]
    dest.push(rows.length,weight(rng))
    genes?.[i].push(standard)
    rows.push(row(rng,width(next,i-1),4))
    next.edit='Added neuron'
   }else{
    const deleted=pick(rng,rows.length)
    genes?.[i].splice(deleted,1)
    rows.splice(deleted,1)
    for(const r of downstream)for(let j=r.length-2;j>0;j-=2){
     if(r[j]===deleted){
      if(r.length>3)r.splice(j,2)
      else r[j]=pick(rng,rows.length)
     }else if(r[j]>deleted)r[j]--
    }
    next.edit='Pruned neuron'
   }
  }else if(roll<.72){
   const recurrent=roll<.44
   const i=recurrent?1:pick(rng,layers.length)
   const r=layers[i][pick(rng,layers[i].length)]
   const j=recurrent?-1-pick(rng,16):pick(rng,width(next,i-1))
   if(!linked(r,j)&&r.length<23&&roll<.61){
    r.push(j,weight(rng))
    next.edit=recurrent?'Added feedback':'Added connection'
   }else if(r.length>3){
    const k=1+2*pick(rng,(r.length-1)/2)
    next.edit=r[k]<0?'Pruned feedback':'Pruned connection'
    r.splice(k,2)
   }
  }
  if(variants)for(const layer of genes)for(let k=0;k<layer.length;k++){
   let kind=layer[k]&7,gain=layer[k]>>3
   if(variants()<.025)kind=(kind+1+pick(variants,7))%8
   if(variants()<.06)gain=Math.min(60,Math.max(5,gain+pick(variants,11)-5))
   layer[k]=gain*8+kind
  }
  return next
 }
 function dot(row,x,h){
  let sum=row[0]
  for(let j=1;j<row.length;j+=2){
   const src=row[j]
   sum+=row[j+1]*(src<0?h[-1-src]:x[src])
  }
  return sum/48
 }
 function forward(net,inputs,previous,lesion,nerves){
  const h=previous||zeros(16),activity=[inputs]
  let x=inputs,update,reset
  for(let i=0;i<net.layers.length;i++){
   const rows=net.layers[i]
   if(i===1){
    update=zeros(16);reset=zeros(16)
    const gated=zeros(16)
    for(let k=0;k<16;k++){
     update[k]=logistic(dot(rows[k],x,h))
     reset[k]=logistic(dot(rows[k+16],x,h))
     gated[k]=h[k]*reset[k]
    }
    const out=zeros(16)
    for(let k=0;k<16;k++){
     const sum=dot(rows[k+32],x,gated)
     const proposal=net.functions?activate(net.functions[i][k],sum):Math.tanh(sum)
     out[k]=h[k]+update[k]*(proposal-h[k])
    }
    x=out
   }else if(net.functions){
    const output=i===net.layers.length-1
    x=rows.map((r,k)=>activate(net.functions[i][k],dot(r,x,h)+(i===0&&nerves?nerves[k]||0:0),output))
   }else x=rows.map((r,k)=>Math.tanh(dot(r,x,h)+(i===0&&nerves?nerves[k]||0:0)))
   if(lesion?.layer===i)x[lesion.unit]=0
   activity.push(x)
  }
  return {activity,update,reset,state:activity[2],features:activity.at(-2),outputs:x}
 }
 return {create,mutate,forward,size,width,types,gene,activate}
})()
if(typeof module!=='undefined')module.exports=Cortex
