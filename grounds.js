'use strict'

// Intercept one newly spawned loose particle per territory and flavor.
// One slot per bed, counted against the ordinary-food cap even while
// growing. A missed delivery is never replaced with free food.
const Grounds=(()=>{
 const lakeWidth=typeof module==='undefined'?TankWidth:require('./tank-width')
 const R=typeof module==='undefined'?Regions:require('./regions')
 const names={patch:'Replenishing grounds',quiet:'Grounds without scent',off:'Original drift'}
 const sites=[
  [[95,115],[234,98],[143,296]],[[483,94],[564,224],[471,289]],[[687,86],[811,209],[894,310]],
  [[93,407],[227,454],[163,594]],[[367,416],[477,492],[549,635]],[[688,403],[852,484],[799,616]]
 ]
 function enable(w,mode='patch'){
  if(!Object.hasOwn(names,mode))throw Error('Unknown feeding grounds')
  for(const p of w.basins){
   if(!p.orchard)throw Error('Gardens are required')
   if(p.grounds||mode==='off')continue
   const beds=sites.flatMap((points,j)=>points.map(([x,y],k)=>{
    const kind=(k+j+p.basin.i)%3,period=82+8*((k+j)%3)
    return {x:x*lakeWidth/960,y,z:35+28*((k+2*j)%3),kind,period,next:p.t+12+((47*j+31*k)%65),
     scent:0,reserve:null,released:0,eaten:0}
   }))
   if(p.ledges?.relief){
    const H=typeof module==='undefined'?Habitat:require('./habitat')
    for(const bed of beds){
     // Search in the same territory so the local chemistry stays intact.
     const zone=R.zone(bed)
     for(let n=0;n<180;n++){
      const r=9*Math.sqrt(n),a=n*2.4
      const o={x:bed.x+r*Math.cos(a),y:bed.y+r*Math.sin(a),z:bed.z}
      if(R.zone(o)!==zone||!H.clear(o,10)||H.ledges.resolve(p.ledges,o,10))continue
      Object.assign(bed,o);break
     }
    }
   }
   p.grounds={beds,mode,since:p.t,pending:0,caught:0,released:0,eaten:0,returns:0}
  }
  return w
 }
 function intercept(p,f){
  if(!f||f.site!=null||f.hand||f.bud!=null||f.sifted!=null||f.mineral||f.kind>2)return
  const sys=p.grounds,zone=R.zone(f)
  for(let j=zone*3;j<zone*3+3;j++){
   const b=sys.beds[j]
   if(b.kind!==f.kind||b.reserve||f.expires<=b.next)continue
   if(p.food.at(-1)!==f)throw Error('Only intercept a new spawn')
   b.reserve=p.food.pop()
   sys.pending++;sys.caught++
   return
  }
 }
 function tick(p){
  const sys=p.grounds
  for(const [id,b] of sys.beds.entries()){
   if(p.t===b.next){
    b.next+=b.period
    if(b.reserve){
     const f=b.reserve
     Object.assign(f,{x:b.x,y:b.y,z:b.z,ground:id,opened:p.t})
     p.food.push(f)
     b.reserve=null;sys.pending--;sys.released++;b.released++
     b.last=p.t
    }
   }
   const active=b.reserve&&b.next-p.t<=12||p.t-b.last<28
   b.scent+=((active?.95:0)-b.scent)*.18
  }
 }
 // Persistent local background compounds feed the same four sluggish
 // receptors. The short ripening pulse uses the garden gradient.
 function perfume(p,c,water){
  if(p.grounds.mode!=='patch')return
  for(const b of p.grounds.beds){
   const dx=c.x-b.x,dy=c.y-b.y
   if(Math.abs(dx)>64||Math.abs(dy)>64)continue
   const f=1-(dx*dx+dy*dy+2*(c.z-b.z)**2)/4096
   if(f<=0)continue
   water[b.kind]+=.32*f*f
   water[3]+=.08*f*f
  }
 }
 // Observer-only history. A repeat needs a later release and a physical
 // departure of more than 55 units, or a crossing into another basin.
 function track(p,c){
  for(const r of c.groundVisits||[]){
   if(r.left)continue
   const b=p.grounds.beds[r.id]
   if(p.basin.i!==r.basin||Math.hypot(c.x-b.x,c.y-b.y,c.z-b.z)>55)r.left=true
  }
 }
 function harvest(p,c,f){
  const sys=p.grounds,b=sys.beds[f.ground]
  b.eaten++;sys.eaten++
  const visits=c.groundVisits??=[]
  let record=visits.find(r=>r.id===f.ground&&r.basin===p.basin.i)
  if(!record){record={id:f.ground,basin:p.basin.i};visits.push(record)}
  if(record.left&&f.opened>record.opened)sys.returns++
  if(!record.opened||f.opened>=record.opened)Object.assign(record,{left:false,opened:f.opened})
 }
 return {names,enable,tick,perfume,intercept,harvest,track}
})()
if(typeof module!=='undefined')module.exports=Grounds
