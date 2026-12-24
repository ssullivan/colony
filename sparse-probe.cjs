'use strict'

// Isolated wiring and learning-cost prototype. No simulator or training data.
const assert=require('node:assert/strict')
const width=48,fan=6
function hatch(seed,parent=null,n=500,heads=3){
 if(parent){n=parent.n;heads=parent.heads}
 const draw=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 const src=parent?parent.src.slice():new Uint8Array(n*fan)
 const sign=parent?parent.sign.slice():new Int8Array(n*fan)
 for(let i=0;i<src.length;i++){
  if(parent&&draw()>=.01)continue
  const start=i-i%fan
  let k
  do{k=Math.floor(draw()*width)}while(src.subarray(start,parent?start+fan:i).includes(k))
  src[i]=k
  sign[i]=draw()<.5?-1:1
 }
 // No learned weight, clock reading or event trace passes to the child.
 return {n,heads,src,sign,k:Math.round(n*.05),weights:new Float32Array(n*heads),ages:[-1,-1,-1]}
}
function inputs(net,receptors,nerves,phase,sun,state){
 // 12 local receptors, 24 projected nerves, 2 clock coordinates,
 // light, 3 recencies, 6 fixed taps of previous temporal state.
 const x=Float32Array.from([...receptors,...nerves,phase.x,phase.y,sun,
  ...net.ages.map(age=>age<0?-1:1/(1+age/60)),...state])
 assert.equal(x.length,width)
 return x
}
function commit(net,meal,danger,adverse){
 for(const [j,on] of [meal,danger,adverse].entries()){
  if(on)net.ages[j]=0
  else if(net.ages[j]>=0)net.ages[j]++
 }
}
function winners(net,x){
 const {n,k,src,sign}=net
 const ids=new Uint16Array(k),scores=new Float32Array(k)
 scores.fill(-Infinity)
 let min=0
 for(let i=0;i<n;i++){
  let y=0
  for(let j=i*fan;j<(i+1)*fan;j++)y+=sign[j]*x[src[j]]
  y=Math.fround(y)
  if(y<=scores[min])continue
  scores[min]=y;ids[min]=i
  for(let j=0;j<k;j++)if(scores[j]<scores[min])min=j
 }
 return ids
}
function predict(net,ids,h){
 let v=0
 for(let j=0;j<ids.length;j++)v+=net.weights[h*net.n+ids[j]]
 return 1/(1+Math.exp(-v))
}
function issue(net,x,h){
 const ids=winners(net,x)
 return {ids,h,p:predict(net,ids,h)}
}
function confirm(net,ticket,y){
 // Score the original prediction. Fit current weights only at the
 // stored winners, even if later observations have changed the readout.
 const {ids,h,p}=ticket
 const step=.5*(y-predict(net,ids,h))/ids.length
 for(let j=0;j<ids.length;j++)net.weights[h*net.n+ids[j]]+=step
 return (p-y)**2
}
function check(){
 const net=hatch(731),zero=n=>Array(n).fill(0)
 const sample=x=>inputs(net,zero(12),zero(24),{x,y:0},.4,zero(6))
 const before=sample(1),ticket=issue(net,before,1)
 assert.equal(before[39],-1)
 assert.equal(ticket.p,.5)
 assert.equal(new Set(ticket.ids).size,net.k)
 commit(net,true,false,false)
 assert.equal(sample(1)[39],1)
 commit(net,false,true,false)
 assert(sample(1)[39]<1&&sample(1)[40]===1)
 assert.equal(before[39],-1)
 assert.equal(confirm(net,ticket,1),.25)
 const changed=Array.from(net.weights.keys()).filter(i=>net.weights[i]!==0)
 assert.deepEqual(changed,Array.from(ticket.ids,i=>i+net.n).sort((a,b)=>a-b))
 const parent=structuredClone(net),child=hatch(7312,net)
 assert.deepEqual(net,parent)
 assert(child.weights.every(w=>w===0))
 assert.deepEqual(child.ages,[-1,-1,-1])
 assert.notDeepEqual(child.src,net.src)
 assert.deepEqual(child,hatch(7312,net))
 for(let i=0;i<child.n;i++)assert.equal(new Set(child.src.subarray(i*fan,(i+1)*fan)).size,fan)
 // Synthetic alternating contexts with delayed feedback. Never feed the label to the inputs.
 const pairs=[before,inputs(net,zero(12),zero(24),{x:-1,y:0},.4,zero(6))]
 const queue=[],loss=[]
 for(let t=0;t<128;t++){
  const r=issue(net,pairs[t%2],0)
  queue.push({r,y:t%2})
  if(queue.length>4){
   const {r:old,y}=queue.shift()
   loss.push(confirm(net,old,y))
  }
 }
 assert(loss.slice(-16).every(e=>e<.01))
 console.log('Sparse probe passed delayed toy feedback, event timing, mutation and child isolation')
}
function bench(n,heads){
 const net=hatch(31,null,n,heads),samples=256
 const inputs=Array.from({length:samples},(_,j)=>Float32Array.from({length:width},(_,i)=>Math.sin(j*3.7+i*.37)))
 const rows=[]
 for(let b=0;b<7;b++){
  const a=performance.now(),tickets=inputs.map((x,i)=>issue(net,x,i%heads)),end=performance.now()
  for(let j=0;j<samples;j++)confirm(net,tickets[j],j%2)
  rows.push([end-a,performance.now()-end])
 }
 const median=i=>+(rows.map(r=>r[i]).sort((a,b)=>a-b)[3]*1000/samples).toFixed(2)
 console.log({n,heads,winners:net.k,bytes:net.src.byteLength+net.sign.byteLength+net.weights.byteLength,
  issueMicroseconds:median(0),updateMicroseconds:median(1)})
}
if(require.main===module){
 check()
 if(process.argv.includes('--bench'))for(const n of [500,1000])bench(n,3)
}
module.exports={hatch,inputs,commit,issue,confirm}
