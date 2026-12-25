'use strict'
// Local surface returns in forward/right coordinates. There is no access
// to terrain, target identity, elapsed world time, or absolute position.
const ReefMap=(()=>{
 const capacity=48,life=52,step=6,half=9,spacing=Math.PI/20
 const clip=(x,lo,hi)=>Math.min(hi,Math.max(lo,x))
 const sq=(a,b)=>(a.front-b.front)**2+(a.side-b.side)**2
 function merge(old,view,range,pressure){
  const fresh=view.map(({front,side})=>({front,side,age:0,pressure}))
  const slots=fresh.slice(),reach=4*Math.floor(Math.min(80,range)/4)
  for(const o of old||[]){
   if(slots.length>=capacity)break
   if(Math.abs(o.pressure-pressure)>.055||fresh.some(x=>sq(x,o)<4**2))continue
   const bearing=Math.atan2(o.side,o.front),ray=Math.round(bearing/spacing)
   const d=Math.hypot(o.front,o.side)
   // A closer surface can obscure an older one. A clear line through
   // its former location rules it out. Do not infer absence in murk.
   if(Math.abs(ray)<=12&&d+4<reach&&Math.abs(bearing-ray*spacing)*d<3&&
      !fresh.some(x=>Math.round(Math.atan2(x.side,x.front)/spacing)===ray&&Math.hypot(x.front,x.side)<d+4))continue
   slots.push(o)
  }
  return slots
 }
 function advance(slots,yaw,forward,right){
  const a=Math.round(yaw*128)/128,u=Math.cos(a),v=Math.sin(a)
  const f=Math.round(forward*4)/4,s=Math.round(right*4)/4
  const next=[]
  for(const x of slots){
   if(x.age>=life)continue
   const front=x.front*u+x.side*v-f,side=x.side*u-x.front*v-s
   if(front*front+side*side<=96**2)next.push({front,side,age:x.age+1,pressure:x.pressure})
  }
  return next
 }
 // Project candidate routes in a narrow fan toward a remembered goal.
 // Each column advances six units. Relax the cost of reaching the goal
 // backwards so a blockage beyond the next turn affects the first turn.
 function paths(goal,points,solid=false){
  const distance=Math.hypot(goal.front,goal.side)
  if(!distance)return [[0,0]]
  const u=goal.front/distance,v=goal.side/distance
  const end=Math.min(14,Math.max(1,Math.floor(distance/step))),width=half*2+1
  const risk=new Float64Array((end+1)*width),next=new Int8Array(risk.length)
  const costs=new Float64Array(risk.length)
  // A detected surface can be the near face of a solid. Charge
  // a smaller cost for entering the unseen water just behind it.
  for(const o of points)for(let depth=0;depth<=(solid?18:0);depth+=6){
   const scale=1+depth/Math.max(1,Math.hypot(o.front,o.side))
   const f=scale*(u*o.front+v*o.side),s=scale*(u*o.side-v*o.front)
   if(f<=0||f>distance+2)continue
   for(let i=Math.max(1,Math.ceil((f-14)/step));i<=Math.min(end,Math.floor((f+14)/step));i++){
    for(let j=Math.max(-half,Math.ceil((s-14)/step));j<=Math.min(half,Math.floor((s+14)/step));j++){
     const d=Math.sqrt((i*step-f)**2+(j*step-s)**2)
     const k=i*width+half+j
     const penalty=8*Math.max(0,10-d)+.44*Math.max(0,14-d)
     risk[k]=Math.max(risk[k],depth?penalty*(.45-depth/60):penalty)
    }
   }
  }
  for(let i=end;i>0;i--)for(let j=-half;j<=half;j++){
   const k=i*width+half+j
   let best=Infinity
   if(i===end)best=Math.hypot(distance-end*step,j*step)
   else for(const d of [0,-1,1]){
    if(Math.abs(j+d)>half)continue
    const cost=costs[k+width+d]+(d?Math.SQRT2:1)*step
    if(cost<best){best=cost;next[k]=d}
   }
   costs[k]=risk[k]+best
  }
  const path=[]
  let j=0
  for(let i=1;i<=end;i++){
   if(i===1){
    let best=Infinity
    for(const d of [0,-1,1]){
     const cost=costs[width+half+d]+(d?Math.SQRT2:1)*step
     if(cost<best){best=cost;j=d}
    }
   }else j+=next[(i-1)*width+half+j]
   path.push([step*(i*u-j*v),step*(i*v+j*u)])
  }
  return path
 }
 // Choose a command by projecting four strokes toward the next bend.
 // A swimmer's estimate of speed, yaw response and drift comes from
 // the same fitted motion model as its ordinary pursuit forecast.
 function choose(model,goal,points,record=false,burden,solid=false){
  const path=paths(goal,points,solid)
  const [x,y]=path[Math.min(path.length-1,Math.round(1+model.speed*.45))]
  const bearing=Math.atan2(goal.side,goal.front)
  const angle=t=>Math.atan2(Math.sin(t),Math.cos(t))
  const direct=clip(3.4*(bearing-.95*model.yaw),-1,1)
  const straight=clip(Math.cos(bearing),.16,.86)
  const aim=Math.atan2(y,x)
  const offset=angle(aim-bearing)
  let best,raw
  for(const bias of [0,-.22,.22]){
   const err=angle(aim+bias)
   const turn=clip(3.4*(err-.95*model.yaw),-1,1)
   const thrust=clip(Math.cos(err),.16,.86)
   let f=0,s=0,yaw=model.yaw,a=0
   for(let t=0;t<4;t++){
    yaw+=.56*(model.turn*turn-yaw);a+=yaw
    f+=model.speed*thrust*Math.cos(a)+model.driftF
    s+=model.speed*thrust*Math.sin(a)+model.driftS
   }
   const cost=Math.hypot(x-f,y-s)+1.4*Math.abs(angle(aim-a))
   const score=cost+30*(burden?burden(thrust):0)
   const row={turn,thrust,cost,score,f,s}
   if(!best||score<best.score)best=row
   if(!raw||cost<raw.cost)raw=row
  }
  return {turn:best.turn,thrust:best.thrust,offset,blocked:path.some(([x,y])=>Math.abs(x*Math.sin(bearing)-y*Math.cos(bearing))>1),
   changed:Math.abs(best.turn-direct)+Math.abs(best.thrust-straight)>.001,
   left:Math.hypot(goal.front-best.f,goal.side-best.s),reranked:best!==raw,
   ...(record?{path,view:points,predicted:[best.f,best.s]}:{})}
 }
 return {merge,advance,choose,paths,capacity,life}
})()
if(typeof module!=='undefined')module.exports=ReefMap
