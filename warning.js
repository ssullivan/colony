'use strict'

// A short-range, directional water displacement sensor. Only this first
// stage has geometry. All six readouts refer to the animal's own axes.
const Warning=(()=>{
 const reef=typeof module==='undefined'?Habitat:require('./habitat')
 const A=typeof module==='undefined'?Associations:require('./associations')
 const modes={...A.modes,learn:'Proximity alone',fixed:'Fixed proximity reflex',off:'Body map alone'}
 const zeros=()=>[0,0,0,0,0,0]
 const limit=x=>Math.min(1,Math.max(-1,x))
 const span=16
 function sense(p,c){
  const nearby=c.z>=120-span?reef.tiles[reef.index(c.x,c.y)].visible:null
  const {x,y,z}=c
  let q
  const u=Math.cos(c.a),v=Math.sin(c.a),cp=Math.cos(c.pitch),sp=Math.sin(c.pitch)
  function source(dx,dy,dz){
   const d2=dx*dx+dy*dy+dz*dz
   if(d2>=span*span||!d2)return
   const d=Math.sqrt(d2),gain=(1-d/span)/d
   const forward=dx*u+dy*v
   q??=zeros()
   channel(0,1,(forward*cp+dz*sp)*gain)
   channel(3,2,(dy*u-dx*v)*gain)
   channel(5,4,(dz*cp-forward*sp)*gain)
  }
  function channel(plus,minus,strength){
   const i=strength>0?plus:minus
   q[i]=Math.max(q[i],Math.round(8*Math.abs(strength))/8)
  }
  // A small nonzero gap keeps direction meaningful at resting contact.
  if(z>177-span)source(0,0,Math.max(.25,177-z))
  if(nearby)for(const [rx,ry,r] of nearby){
   const dx=rx-x,dy=ry-y,rr=dx*dx+dy*dy
   if(rr>(r+7+span)**2)continue
   const d=Math.sqrt(rr),k=d?Math.max(z>=120?.25:0,d-r-7)/d:0
   source(dx*k,dy*k,Math.max(0,120-z))
  }
  for(const w of p.ledges.walls){
   if(Math.abs(x-w.x)>reef.ledges.half+7+span||Math.abs(y-w.y)>reef.ledges.span+7+span)continue
   for(const box of w.boxes){
    const gap=(a,j)=>Math.min(box[j+1]+6.75-a,Math.max(0,box[j]-6.75-a))
    source(gap(x,0),gap(y,2),gap(z,4))
   }
  }
  return q
 }
 function hatch(c){
  c.warning={weights:zeros(),trace:zeros(),touch:zeros(),lessons:0,turns:0,early:0,context:A.hatch()}
 }
 function enable(w,mode='learn'){
  if(!Object.hasOwn(modes,mode))throw Error('Unknown warning mode')
  for(const p of w.basins){
   if(!p.pain)throw Error('A body map is required')
   if(p.warning)continue
   p.warning={mode,since:p.t}
   for(const c of p.cells)hatch(c)
  }
  return w
 }
 function predict(m,q,mode){
  // No prior experience means no expectation. A fixed-gain control
  // receives exactly the same cues without having to learn anything.
  const risk=q.map((x,i)=>x*(mode==='fixed'?1:m.weights[i]))
  return {cue:q,risk,peak:Math.max(...risk)}
 }
 function read(p,c,nerves,view){
  const mode=p.warning.mode
  if(mode==='off'||!p.memory||!p.forecast||p.pain.mode!=='local')return
  const q=sense(p,c)
  if(!q&&!A.modes[mode])return
  const near=q?predict(c.warning,q,mode):null
  const r=A.modes[mode]?A.predict(c.warning.context,A.features(c,view,p.plumes.mode==='blind'),near,mode):near
  if(r.peak)for(let i=0;i<24;i++)if(i%8<6)nerves[i]+=.6*r.risk[i%8]*c.pain.wires[i]
  return r
 }
 function steer(c,a){
  const w=a.warning
  if(!w||w.peak<.14||a.rest||a.evade||a.alarm||a.relay||a.surfacing||a.victim||
   a.integration.sky.hazard||a.integration.next.asleep||a.contact?.ascent||
   a.maneuver!=null||c.body.distress>.12||a.hurt?.levels[6]>=.16)return
  const [nose,tail,left,right,back,belly]=w.risk
  const {turn,dive,thrust}=a
  const yaw=left-right,lift=back-belly
  // The learned prediction can pre-empt an approach or sustain the
  // retreat while the original reflex wears off.
  a.turn=limit(a.turn*(1-Math.abs(yaw))+1.65*yaw)
  a.dive=limit(a.dive*(1-Math.abs(lift))+1.65*lift)
  if(nose>tail+.12)a.thrust=Math.min(a.thrust,limit(.75-2.6*nose))
  if(tail>nose+.12)a.thrust=Math.max(a.thrust,Math.min(.94,1.6*tail))
  if(a.turn===turn&&a.dive===dive&&a.thrust===thrust)return
  w.acting=true
  a.behavior='Avoiding close contact'
  delete a.policy;delete a.choice;delete a.pursuit
 }
 // A short eligibility trace associates cues before the stroke with
 // the new touch pulse on that stroke. Old soreness cannot teach again.
 function update(m,q){
  let learned=false
  for(let k=0;k<6;k++){
   const input=q?.[k]||0
   const trace=m.trace[k]=Math.max(input,.68*m.trace[k])
   if(trace<.025){m.trace[k]=0;continue}
   const x=m.touch[k]
   if(x){
    m.weights[k]+=.86*trace*Math.sqrt(x)*(1-m.weights[k])
    learned=true
   }else m.weights[k]*=1-.012*input
  }
  if(learned)m.lessons++
 }
 function commit(p,c,a){
  const m=c.warning
  if(a.warning?.acting){
   m.turns++
   if(!a.withdraw)m.early++
  }
  if(!p.memory){
   m.weights.fill(0)
   if(m.context.samples.some(Boolean))m.context=A.hatch()
  }
  if((p.warning.mode==='learn'||A.modes[p.warning.mode])&&p.pain.mode==='local'&&p.memory&&p.forecast&&p.reinforce&&
     !p.frozen&&!a.integration.next.asleep){
   update(m,a.warning?.cue)
   if(a.warning?.votes)A.learn(m.context,a.warning,m.touch)
  }
  else m.trace.fill(0)
  m.touch.fill(0)
 }
 return {sense,modes,hatch,enable,predict,read,steer,update,commit}
})()
if(typeof module!=='undefined')module.exports=Warning
