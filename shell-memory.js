'use strict'
// One visible shelf is the local reference. Positions use the fish's
// forward and right axes. No world coordinates or object handles persist.
const ShellMemory=(()=>{
 const Q=typeof module==='undefined'?Agency:require('./agency')
 const capacity=8,life=64
 const distance=(a,b)=>Math.hypot(a.front-b.front,a.side-b.side,a.down-b.down)
 function rotate(o,yaw){
  const u=Math.cos(yaw),v=Math.sin(yaw)
  return {...o,front:o.front*u+o.side*v,side:o.side*u-o.front*v}
 }
 function advance(state,yaw,flow){
  if(!state)return null
  const angle=Math.round(128*yaw)/128,anchor=rotate(state.anchor,angle)
  anchor.front-=flow.forward;anchor.side-=flow.side;anchor.down-=flow.down
  const slots=state.slots.filter(o=>o.age<life).map(o=>rotate({...o,age:o.age+1},angle))
  return slots.length?{anchor,slots}:null
 }
 function same(state,anchor){return state&&distance(state.anchor,anchor)<14}
 function spot(o){
  return {front:o.front,side:o.side,down:o.down,stone:!!o.stone,inside:!!o.inside,age:0,miss:0}
 }
 // Each observation and old prediction can win at most one match.
 // A clear empty look suppresses pursuit. A second removes the record.
 function look(state,anchor,view,clear,limit=capacity){
  const old=same(state,anchor)?state.slots:[]
  const fresh=view.map(spot).sort((a,b)=>a.front-b.front||a.side-b.side||a.down-b.down||
   +a.stone-+b.stone||+a.inside-+b.inside)
  const pairs=[]
  for(const [i,o] of old.entries())for(const [j,x] of fresh.entries()){
   if(x.stone!==o.stone||x.inside!==o.inside)continue
   const d=distance(o,x)
   if(d<=4.5+Math.min(2,.05*o.age))pairs.push({i,j,d})
  }
  pairs.sort((a,b)=>a.d-b.d)
  const matched=new Set(),seen=new Set()
  let returns=0,empty=0
  for(const {i,j} of pairs)if(!matched.has(i)&&!seen.has(j)){
   matched.add(i);seen.add(j)
   if(old[i].age>1)returns++
  }
  const retained=[]
  for(const [i,o] of old.entries()){
   if(matched.has(i))continue
   const miss=clear[i]?o.miss+1:0
   if(miss>=2){empty++;continue}
   retained.push({...o,miss})
  }
  // Prefer fresh evidence, then recent predictions. Never alias an
  // observation owned by another swimmer or inspector.
  retained.sort((a,b)=>a.age-b.age)
  const slots=fresh.concat(retained).slice(0,limit)
  return {state:{anchor:{front:anchor.front,side:anchor.side,down:anchor.down},slots},
   matches:matched.size,returns,empty,overflow:fresh.length+retained.length-slots.length}
 }
 // A mouth contact removes only the nearest matching loose prediction.
 function take(state,o){
  if(!state)return
  let best=6,index=-1
  for(const [i,x] of state.slots.entries()){
   if(x.inside||x.stone!==!!o.stone)continue
   const d=distance(x,o)
   if(d<best){index=i;best=d}
  }
  if(index>=0)state.slots.splice(index,1)
 }
 function place(state,o){
  state.slots.unshift(spot({...o,inside:true}))
  if(state.slots.length>capacity)state.slots.pop()
 }
 // Reconstruct a silhouette, not a count. Crowd two remembered pieces
 // into one connected shape and the learned visual readout can undercount.
 function paint(slots,inside=false){
  const image=Q.retina(),scale=inside?2:.72
  for(const o of slots){
   if(o.inside!==inside||o.miss)continue
   const x=40+Math.round(scale*o.front),y=40+Math.round(scale*o.side)
   if(o.stone){
    for(let v=-2;v<=2;v++)for(let u=-3;u<=3;u++)
     if(Math.abs(u)+Math.abs(v)<=4&&x+u>0&&x+u<79&&y+v>0&&y+v<79)
      image[(y+v)*Q.side+x+u]=1
   }else Q.disc(image,x,y,3)
  }
  return image
 }
 const estimate=(eye,state,inside=false)=>Q.estimate(eye,paint(state?.slots??[],inside))
 return {capacity,life,distance,advance,same,look,take,place,paint,estimate}
})()
if(typeof module!=='undefined')module.exports=ShellMemory
