'use strict'

// Paired filter feeders fruit on alternating faces of a reef wall.
// Their drifting odor is available even after a competitor eats the buds.
// Only the field, physics and observer have access to the patch coordinates.
const Orchards=(()=>{
 const S=typeof module==='undefined'?Sea:require('./sea')
 const N=typeof module==='undefined'?Places:require('./places')
 const L=typeof module==='undefined'?Ledges:require('./ledges')
 const names={return:'Scent + return memory',scent:'Scent alone',quiet:'Gardens without the new scent'}
 const cost=.018,life=58,extent=150
 const clamp=(v,lo=-1,hi=1)=>Math.max(lo,Math.min(hi,v))
 function memory(){return {records:[],visits:0,guided:0,homing:0,level:0}}
 function hatch(c){
  c.foraging=memory()
  c.voyage={passed:0,buds:0,returns:0,roundTrips:0,visits:[],inside:null}
 }
 function enable(w,mode='return'){
  if(!Object.hasOwn(names,mode))throw Error('Unknown orchard mode')
  for(const p of w.basins){
   if(p.orchard)continue
   if(!p.ledges||!p.forest.garden)throw Error('Start with reef arches and kelp')
   const beds=[]
   for(const wall of p.ledges.walls){
    const half=85+((p.ledges.walls[0].z+wall.band*19+p.basin.i*11)%34)
    for(const side of [-1,1]){
     const first=18+wall.band*36+(side>0?half:0)
     beds.push({x:wall.x+side*42,y:wall.y,z:wall.z,band:wall.band,side,
      first:p.t+first,period:half*2,reserve:0,scent:0,grown:0,eaten:0,shed:0})
    }
   }
   p.orchard={since:p.t,mode,beds,passed:0,returns:0,roundTrips:0,recent:[]}
   for(const c of p.cells)hatch(c)
  }
  return w
 }
 function tick(p){
  const sys=p.orchard
  for(let j=p.food.length-1;j>=0;j--){
   const f=p.food[j]
   if(f.orchard==null||f.expires>p.t)continue
   p.food.splice(j,1)
   sys.beds[f.orchard].shed++
   const i=S.index(f)
   if(p.web)(typeof module==='undefined'?FoodWeb:require('./food-web')).expire(p,f)
   else p.sea.debris[i]=Math.min(3,p.sea.debris[i]+cost)
  }
  for(const [id,b] of sys.beds.entries()){
   const age=(p.t-b.first+b.period)%b.period
   // Filter algae in the living web. Earlier worlds draw dissolved nutrients.
   const j=S.index(b),water=p.sea
   const source=p.web?water.algae:water.nutrients
   const uptake=Math.max(0,Math.min(4*cost-b.reserve,source[j],.00078*p.supply/100))
   b.reserve+=uptake;source[j]-=uptake
   if(!age){
    const n=Math.min(4,Math.floor((b.reserve+(p.web?0:1e-10))/cost))
    for(let k=0;k<n;k++){
     const a=2.4*(k+1)+id
     p.food.push({x:b.x+6*Math.sin(a),y:b.y+(k-1.5)*12,z:b.z+5*Math.cos(a),
      kind:5,bud:-1,orchard:id,opened:p.t,expires:p.t+life})
     b.grown++
    }
    b.reserve=Math.max(0,b.reserve-cost*n)
    b.release=n/4
   }
   const ripening=age>=b.period-14
   const target=ripening?b.reserve/(4*cost):age<life?(b.release||0):0
   b.scent+=(target>b.scent ? .16 : .085)*(target-b.scent)
  }
 }
 // Smooth approximate plume. Current shifts the center. Paired readings
 // at the head measure local differences, not distance or a target ID.
 function sense(p,c){
  if(p.orchard.mode==='quiet'||p.plumes.mode==='blind')return null
  const u=Math.cos(c.a),v=Math.sin(c.a)
  let strength=0,front=0,side=0,down=0
  const beds=p.grounds?.mode==='patch'?p.orchard.beds.concat(p.grounds.beds):p.orchard.beds
  for(const b of beds){
   const dx=b.x-c.x,dy=b.y-c.y,dz=b.z-c.z
   if(b.scent<.018||Math.abs(dx)>extent||Math.abs(dy)>extent||Math.abs(dz)>90)continue
   const t=p.t*.048+(b.band??b.kind)*3
   const x=dx+(p.currents?9*Math.sin(t):0),y=dy+(p.currents?12*Math.cos(t*.7):0)
   const z=dz+3*Math.sin(1.6*t)
   const field=(i,j,k)=>b.scent*Math.exp(-((x-i)**2+(y-j)**2+2.8*(z-k)**2)/6000)
   strength+=field(0,0,0)
   front+=field(6*u,6*v,0)-field(-6*u,-6*v,0)
   side+=field(-6*v,6*u,0)-field(6*v,-6*u,0)
   down+=field(0,0,4)-field(0,0,-4)
  }
  const level=Math.round(32*Math.min(1,strength))/32
  if(!level)return null
  const quant=v=>clamp(Math.round(128*v)/16)
  return {level,front:quant(front),side:quant(side),down:quant(down)}
 }
 function project(s,nerves){
  if(!s)return
  nerves[12]+=.35*s.level;nerves[13]+=.35*s.front
  nerves[14]+=.35*s.side;nerves[15]+=.35*s.down
 }
 function recall(c,view){
  let best
  for(const r of c.foraging.records){
   const age=c.age-r.at
   if(age>560||age<45)continue
   const pos=N.locate(r,view,true)
   const down=150*(r.pressure-c.body.pressure),d=Math.hypot(pos.front,pos.side,down)
   if(d<16||d>220)continue
   const travel=d/Math.max(.8,c.experience?.motion?.speed||2)
   const due=age+Math.min(95,travel)
   if(due<r.wait-24||age>r.wait+70)continue
   const value=r.confidence/(1+Math.abs(due-r.wait)/48+d/200)
   if(value>.16&&(!best||value>best.value))best={front:pos.front,side:pos.side,down,value,wait:r.wait,age}
  }
  return best
 }
 function plan(p,c,a,s){
  a.nectar=s
  if((p.predation&&c.hunter)||a.meal>=0||a.rest||a.evade||a.surfacing||a.relay||a.integration.sky.hazard||
     a.integration.next.asleep||c.body.distress>.25||c.gut.full>=1||c.body.hunger<.11)return
  if(a.targets[0]?.dist<32&&!a.route)return
  const use=s&&s.level>=.063&&Math.hypot(s.front,s.side,s.down)>.06
  const home=!use&&p.orchard.mode==='return'&&p.memory&&p.routes&&recall(c,a.view)
  if(!use&&!home)return
  const r=home||s,angle=Math.atan2(r.side,r.front)
  const turn=clamp(angle*1.9-c.yawRate*2)
  const dive=clamp((home?r.down/24:r.down*1.45)-.4*c.body.change)
  const weight=home ? .82 : .72+.18*s.level
  a.turn+=weight*(turn-a.turn)
  a.dive+=weight*(dive-a.dive)
  a.thrust+=weight*((.48+.46*Math.cos(angle))-a.thrust)
  a.orient=home?'return':'scent'
  a.behavior=home?'Returning to a feeding site':'Following a bloom'
  delete a.policy;delete a.choice
 }
 function update(p,c,a){
  const m=c.foraging
  if(!p.memory||!p.routes){
   if(m.records.length)c.foraging=memory()
   return
  }
  m.level=a.nectar?.level||0
  if(a.orient==='scent')m.guided++
  if(a.orient==='return')m.homing++
  const learn=!c.temporal.asleep&&p.reinforce&&!p.frozen
  const visit=learn&&a.swallowed&&m.level>=.31
  let match
  for(let i=m.records.length-1;i>=0;i--){
   const r=m.records[i]
   if(c.age-r.at>560){m.records.splice(i,1);continue}
   const fix=N.locate(r,a.view,!c.temporal.asleep)
   r.front=fix.front;r.side=fix.side
   const d=Math.hypot(r.front,r.side,150*(r.pressure-a.pressure))
   if(d<38&&visit)match=r
   else if(d<20&&learn&&c.age-r.at>r.wait)r.confidence*=.93
  }
  if(visit){
   const age=match?c.age-match.at:0
   if(!match||age>55){
    const wait=match?Math.round(.35*match.wait+.65*clamp(age,75,310)):160
    if(match)m.records.splice(m.records.indexOf(match),1)
    m.records.unshift({at:c.age,wait,confidence:match ? 1 : .7,pressure:a.pressure,front:0,side:0,
     anchors:a.view.slice(0,2).map(o=>({...o})),uncertainty:0})
    if(m.records.length>4)m.records.pop()
    m.visits++
   }
  }
  const u=Math.cos(c.a),v=Math.sin(c.a),b=c.body
  const eye=c.hydro?.eye
  N.integrate(m,c.a-a.heading,eye?.forward??(b.vx*u+b.vy*v),eye?.side??(b.vy*u-b.vx*v))
 }
 // Observer only. Count a crossing after completely clearing the rock
 // on the opposite side. Touches and detours do not count.
 function track(p,c,oldX){
  const m=c.voyage,sys=p.orchard
  for(const wall of p.ledges.walls){
   const x=c.x-wall.x,edge=L.half+7
   if(Math.abs(x)<edge){
    if(Math.abs(c.y-wall.y)>L.opening-7||Math.abs(c.z-wall.z)>L.lip-7){m.inside=null;return}
    if(!m.inside&&Math.abs(oldX-wall.x)>=edge)m.inside={band:wall.band,from:Math.sign(oldX-wall.x)}
   }else if(m.inside?.band===wall.band){
    if(Math.sign(x)!==m.inside.from){
     m.passed++;sys.passed++
     for(const v of m.visits)if(v.band===wall.band)v.crossings++
    }
    m.inside=null
   }
  }
  for(const v of m.visits){
   const b=sys.beds[v.id]
   if(Math.hypot(c.x-b.x,c.y-b.y,c.z-b.z)>60)v.left=true
  }
 }
 function harvest(p,c,f){
  const sys=p.orchard,b=sys.beds[f.orchard],m=c.voyage
  m.buds++;b.eaten++
  let v=m.visits.find(v=>v.id===f.orchard)
  if(v?.opened===f.opened)return
  const returned=!!v?.left,round=returned&&v.crossings>=2
  if(returned){m.returns++;sys.returns++}
  if(round){m.roundTrips++;sys.roundTrips++}
  sys.recent.unshift({id:c.id,bed:f.orchard,at:p.t,returned,round,crossings:v?.crossings||0})
  if(sys.recent.length>20)sys.recent.pop()
  if(!v){v={id:f.orchard,band:b.band};m.visits.push(v)}
  Object.assign(v,{left:false,opened:f.opened,crossings:0})
 }
 function migrate(c){
  c.voyage.visits=[];c.voyage.inside=null
  c.foraging.records=[]
 }
 return {enable,hatch,tick,sense,project,recall,plan,update,track,harvest,migrate,names,life,cost}
})()
if(typeof module!=='undefined')module.exports=Orchards
