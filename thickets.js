'use strict'

// Colonies live on twelve suspended, branching gardens in each basin.
// Geometry uses a separate seed stream. Each garden holds five colonies
// per pigment. Its arms are flexible substrate, not solid rock.
const Thickets=(()=>{
 const lakeWidth=typeof module==='undefined'?TankWidth:require('./tank-width')
 const H=typeof module==='undefined'?Habitat:require('./habitat')
 const wrap=(x,d)=>x-d*Math.round(x/d)
 const radius=(a,b)=>wrap(a.x-b.x,lakeWidth)**2+wrap(a.y-b.y,720)**2+(a.z-b.z)**2
 function layout(p){
  let bits=2166136261
  for(const ch of 'thicket/'+p.seed)bits=Math.imul(bits^ch.charCodeAt(0),16777619)
  const rand=()=>((bits=(Math.imul(bits,1664525)+1013904223)>>>0)/4294967296)
  const hubs=[],beds=[]
  for(let j=0;j<12;j++){
   const hub={x:(.5+j%4)*lakeWidth/4+(rand()-.5)*38,y:120+Math.floor(j/4)*240+(rand()-.5)*38,
    z:57+rand()*46,phase:rand()*6.28}
   // Keep the central axis clear of the two masonry arches.
   for(const wall of p.ledges.walls)if(Math.abs(hub.x-wall.x)<38&&Math.abs(hub.y-wall.y)<126)
    hub.x=wall.x+(hub.x<wall.x?-39:39)
   if(p.ledges.relief){
    for(let k=0;k<16;k++){
     const q={...hub}
     if(!H.ledges.resolve(p.ledges,q,18))break
     hub.x=Math.min(lakeWidth-78,Math.max(78,q.x))
     hub.y=Math.min(642,Math.max(78,q.y))
     hub.z=Math.max(46,Math.min(130,q.z))
    }
   }
   hubs.push(hub)
   for(let n=0,i=0;n<20;i++){
    if(i>12000)throw Error('Cannot fit a garden')
    const a=hub.phase+i*2.39996323,r=12+Math.sqrt(rand())*56
    const o={x:hub.x+r*Math.cos(a),y:hub.y+r*Math.sin(a),
     z:hub.z+64*(rand()-.5),kind:(n+j)%4,shut:0,hub:j}
    if(!H.clear({...o,z:o.z+9},10)||H.ledges.resolve(p.ledges,o,10))continue
    if(H.blocked(hub,o.x-hub.x,o.y-hub.y,r*r,o.z-hub.z,p.ledges))continue
    if(beds.some(b=>radius(o,b)<26**2))continue
    beds.push(o);n++
   }
  }
  return {beds,hubs}
 }
 function plant(w){
  for(const p of w.basins){
   const s=p.anemones
   if(!s||s.beds.length!==240)throw Error('Start with 240 anemones per basin')
   if(s.hubs)continue
   const {beds,hubs}=layout(p)
   // Replanting an existing reef retains closure timers within each
   // pigment, including when its chemistry has already changed.
   const byColor=[[],[],[],[]]
   for(const o of s.beds)byColor[o.kind].push(o.shut)
   for(const o of beds)o.shut=byColor[o.kind].pop()
   Object.assign(s,{beds,hubs,tracks:[]})
  }
  return w
 }
 return {layout,plant}
})()
if(typeof module!=='undefined')module.exports=Thickets
