'use strict'
const ShellTrial=(()=>{
 const [N,M,B]=typeof module==='undefined'?[Nests,ShellMemory,Builder]:[require('./nests'),require('./shell-memory'),require('./builder')]
 function run(n=7,limit=8,gone=false,phase=0){
  const b={x:240,y:210,z:60,until:0}
  const objects=Array.from({length:n},(_,i)=>{
   const a=B.gate(54)+phase+i*2*Math.PI/n,r=30+4*(i%3)
   return {x:b.x+r*Math.cos(a),y:b.y+r*Math.sin(a),z:b.z,settled:true,stone:i%2===1}
  })
  const p={memory:true,nests:{objects,sites:[b]}}
  const c={...b,nest:N.mind(),a:0}
  const frames=[]
  for(let t=0;t<=98;t++){
   p.t=t
   if(t===54&&gone)objects.shift()
   const q=N.scan(p,c,90,limit)
   frames.push({a:c.a,truth:objects.length,view:q.view,state:q.state,empty:q.empty,returns:q.returns})
   const yaw=.039
   c.a+=yaw
   c.nest.shelf=M.advance(q.state,yaw,{forward:0,side:0,down:0})
  }
  return frames
 }
 return {run}
})()
if(typeof module!=='undefined')module.exports=ShellTrial
