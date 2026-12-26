'use strict'
// The visual expansion has private weights and two eyes with tied wiring.
// Only the seed and learned readout need to travel with a saved fish.
const VisualSparse=(()=>{
const cells=8192,fan=12,k=164,width=5120,outputs=12
function create(seed,readout,ArrayType=Float64Array){
 let n=(seed^0x5783a2ab)||1
 const rand=()=>{n^=n<<13;n^=n>>>17;n^=n<<5;return (n>>>0)/4294967296}
 const links=new Int16Array(cells*fan),scores=new Float64Array(cells)
 for(let i=0;i<links.length;i++){
  let id
  do{id=1+Math.floor(rand()*width)}
  while(links.subarray(i-i%fan,i).some(v=>Math.abs(v)===id))
  links[i]=rand()<.5?id:-id
 }
 const w=readout||ArrayType.from({length:cells*outputs},()=>.5*(rand()-.5))
 const gain=Float64Array.from({length:24},()=>1)
 const input=new Float64Array(2*width+1)
 function expand(field){
  const {grid,detail}=field
  let q=0
  for(let j=0;j<1024;j++){
   const v=grid[j],i=j*5+1
   input[width+i]=v;input[width-i]=-v
   for(let r=1;r<=4;r++){
    const x=v?4*detail[q++]:0
    input[width+i+r]=x;input[width-i-r]=-x
   }
  }
  // Maintain a min heap with deterministic ties. Silence earns no votes.
  const ids=new Uint16Array(k)
  const weaker=(i,j)=>scores[i]<scores[j]||scores[i]===scores[j]&&i>j
  let count=0
  for(let i=0,o=0;i<cells;i++){
   let v=0
   for(let j=0;j<fan;j++)v+=input[width+links[o++]]
   scores[i]=v
   if(v<=0)continue
   if(count<k){
    let h=count++
    while(h&&weaker(i,ids[(h-1)>>1])){ids[h]=ids[(h-1)>>1];h=(h-1)>>1}
    ids[h]=i
   }else if(weaker(ids[0],i)){
    let h=0
    while(2*h+1<count){
     let child=2*h+1
     if(child+1<count&&weaker(ids[child+1],ids[child]))child++
     if(!weaker(ids[child],i))break
     ids[h]=ids[child];h=child
    }
    ids[h]=i
   }
  }
  // Scale only strong inputs. Dim pixels retain their lower intensity.
  const wins=ids.subarray(0,count),values=Float64Array.from(wins,i=>scores[i])
  const norm=Math.max(1,Math.hypot(...values))
  const out=new Float64Array(outputs)
  for(let j=0;j<count;j++){
   const offset=wins[j]*outputs,x=values[j]/=norm
   for(let i=0;i<outputs;i++)out[i]+=x*w[offset+i]
  }
  return {wins,values,out}
 }
 return {expand,links,w,gain}
}
return {create,cells,fan,k,width,outputs}
})()
if(typeof module!=='undefined')module.exports=VisualSparse
