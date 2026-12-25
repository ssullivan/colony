'use strict'

// Wide-field silhouettes arrive before a resolved danger cue. Geometry
// ends at scan(). Neither the retina nor the learner gets a swimmer ID.
const Shadows=(()=>{
 const lakeWidth=typeof module==='undefined'?TankWidth:require('./tank-width')
 const M=typeof module==='undefined'?Mushroom:require('./mushroom')
 const H=typeof module==='undefined'?Habitat:require('./habitat')
 const A=typeof module==='undefined'?Arms:require('./arms')
 const F=typeof module==='undefined'?Markings:require('./markings')
 const B=typeof module==='undefined'?Safety:require('./safety')
 const modes={off:'Off',watch:'Watch only',motion:'Motion alone',learn:'Learn markings',shift:'Misread markings',...B.modes}
 const delay=8,threshold=.15
 const clip=x=>Math.max(0,Math.min(1,x)),round=(v,k=16)=>Math.round(k*v)/k
 const wrap=(x,n)=>x-n*Math.round(x/n)
 const scale=(o,hunter)=>(o.age<180?.81:1.03)*(1+.24*o.g[0])*(hunter?1.65+.35*o.arms.power:1)
 function empty(){
  return {frame:null,pending:null,weights:null,last:null,issued:0,samples:0,alerts:0,seen:0,
   learned:0,strokes:0,changed:0,loss:0,base:0}
 }
 function hatch(c){c.shadow=empty()}
 function clearFrame(c){if(c.shadow)c.shadow.frame=c.shadow.pending=null}
 function enable(w,mode){
  if(!Object.hasOwn(modes,mode))throw Error('Unknown silhouette rule')
  for(const p of w.basins){
   if(!p.fly||!p.pursuit)throw Error('Use a Combined sea')
   const old=p.shadows?.mode
   if(mode==='off')delete p.shadows
   else p.shadows={mode}
   for(const c of p.cells){
    if(!p.shadows)delete c.shadow
    else if(!c.shadow)hatch(c)
    else{
     clearFrame(c)
     if(!B.modes[mode]||mode!==old&&[mode,old].some(k=>k==='pooled'||k==='paired'))delete c.shadow.safety
    }
   }
  }
 }
 function scan(p,c,range){
  const reach=Math.min(144,1.7*range),views=[]
  const u=Math.cos(c.a),v=Math.sin(c.a),cp=Math.cos(c.pitch),sp=Math.sin(c.pitch)
  for(const o of p.cells){
   if(o===c)continue
   const dx=wrap(o.x-c.x,lakeWidth),dy=wrap(o.y-c.y,720),dz=o.z-c.z
   const d2=dx*dx+dy*dy+dz*dz
   if(!d2||d2>=reach*reach||!A.visible(c,o,d2,reach))continue
   const length=Math.sqrt(d2),axis=dx*u+dy*v,front=(axis*cp+dz*sp)/length
   if(front<-.86||H.blocked(c,dx,dy,dx*dx+dy*dy,dz,p.ledges))continue
   const width=round(2*Math.atan(7*scale(o,p.predation&&o.hunter)/length),128)
   const mark=F.pattern(o.id)
   // The five spots resolve only above a minimum apparent width.
   const spots=width>=.125?Array.from({length:5},(_,i)=>F.pigment(mark,i)):null
   const image={front:round(front),side:round((dy*u-dx*v)/length),down:round((dz*cp-axis*sp)/length),width,spots}
   let j=views.length
   while(j&&views[j-1].width<width)j--
   if(j<4){views.splice(j,0,image);if(views.length>4)views.pop()}
  }
  return views
 }
 function motion(v,prior){
  let nearest,dist=.52
  for(const b of prior){
   if(v.spots&&b.spots&&v.spots.some((x,i)=>x!==b.spots[i]))continue
   const d=(v.front-b.front)**2+(v.side-b.side)**2+(v.down-b.down)**2
   if(d<dist){dist=d;nearest=b}
  }
  const growth=nearest?(v.width-nearest.width)/Math.max(.08,nearest.width):0
  const expansion=clip(6*growth),size=clip(v.width/.65)
  const still=.016+.04*size
  return {...v,growth,size,still,risk:still+.22*expansion}
 }
 function attend(views,prior){
  let best=null
  for(const image of views){
   const v=motion(image,prior)
   if(!best||v.risk>best.risk)best=v
  }
  return best
 }
 // Reuse the food expansion's actual 3,072 inherited connections. The
 // new output is private. Each patch and pair contributes a one-hot cue.
 function features(v,shift=false){
  const x=Array(48).fill(0)
  if(v.spots)for(let i=0;i<5;i++){
   const k=(v.spots[i]+Number(shift))%4,next=(v.spots[(i+1)%5]+Number(shift))%4
   x[4*i+k]=1
   x[20+4*i+(k+2*next)%4]=1
  }
  x[40]=v.size;x[41]=clip(v.growth*6);x[42]=clip(-v.growth*6)
  x[43]=v.front;x[44]=v.side;x[45]=v.down;x[46]=v.size**2;x[47]=+!!v.spots
  return x
 }
 function mean(weights,code){
  if(!weights)return 0
  let value=0
  for(const i of code)value+=weights[i]
  return value/code.length
 }
 function forecast(c,v,shift=false){
  if(!v)return {code:null,risk:.008,still:.008,value:.008}
  const code=M.encode(c.fly.model,features(v,shift))
  return {code,risk:v.risk,still:v.still,value:clip(v.risk+mean(c.shadow.weights,code))}
 }
 function fit(m,q,y){
  if(!q.code)return
  const w=m.weights??=Array(M.units).fill(0)
  const delta=.48*(y-q.risk-mean(w,q.code))
  for(const j of q.code)w[j]=Math.max(-1,Math.min(1,w[j]+delta))
  m.learned++
 }
 function steer(a,v,level){
  if(!v||level<threshold||a.evade||a.relay||a.alarm||a.rest||a.meal>=0||a.victim||a.route||
    a.surfacing||a.contact?.ascent||a.hurt?.severity>=.1||a.warning?.peak>=.14||
    a.face?.near||a.rim||a.maneuver!=null||a.polyp||a.integration.sky.hazard||a.integration.next.asleep)return
  a.turn=-Math.tanh(4*v.side)
  a.dive=-Math.tanh(3*v.down)
  a.thrust=v.front>.64?-.85:1
  a.behavior='Dodging a silhouette'
  delete a.policy;delete a.choice;delete a.pursuit;delete a.orient
  return true
 }
 function active(p,c,a){
  return p.predation&&!c.hunter&&p.memory&&p.forecast&&p.reinforce&&p.evade!==false&&!a.integration.next.asleep
 }
 function plan(p,c,a,range){
  if(!active(p,c,a)||c.age%2)return
  const mode=p.shadows.mode,old=c.shadow.frame,views=scan(p,c,range)
  const prior=old?.age===c.age-2?old.views:[]
  const v=attend(views,prior)
  const frame={age:c.age,views}
  const s=a.shadow={frame,v}
  if(a.integration.sky.hazard)return
  if(!v&&c.age%delay)return
  const q=forecast(c,v)
  const value=B.modes[mode]?B.issue(c.shadow,q,a.integration.sun,mode):
   mode==='motion'?q.risk:mode==='shift'&&v?forecast(c,v,true).value:q.value
  s.q=q;s.level=value
  if(mode!=='watch'&&mode!=='observe'&&c.body.breath<.3&&c.body.distress<.12)s.dodge=!!steer(a,v,value)
 }
 function commit(p,c,a){
  if(c.hunter)return
  const m=c.shadow,s=a.shadow
  if(!p.memory){
   if(m.weights||m.frame||m.pending||m.issued)hatch(c)
   return
  }
  if(!active(p,c,a)){clearFrame(c);return}
  if(s)m.frame=s.frame
  if(s?.dodge&&!a.startled&&!a.withdraw)m.strokes++
  if(p.frozen){m.pending=null;return}
  const prev=m.pending
  if(prev){
   prev.hit||=a.integration.sky.hazard
   if(c.age-prev.age>=delay){
    const y=+prev.hit
    m.samples++;m.alerts+=y
    m.loss+=(prev.value-y)**2;m.base+=(prev.risk-y)**2
    if(prev.safety)B.settle(m,prev,y)
    fit(m,prev,y)
    m.last={...prev,y};m.pending=null
   }
  }
  if(c.age%delay===0&&s?.q){
   m.issued++
   if(s.v)m.seen++
   if((s.q.risk>=threshold)!==(s.q.value>=threshold))m.changed++
   m.pending={...s.q,v:s.v,age:c.age,hit:false}
  }
 }
 return {modes,delay,threshold,scale,hatch,clearFrame,enable,scan,motion,attend,features,forecast,fit,steer,plan,commit}
})()
if(typeof module!=='undefined')module.exports=Shadows
