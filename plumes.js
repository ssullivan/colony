'use strict'

// Three metabolites from the current plankton community and a slower
// background compound from detritus. Only water transport reads the
// community. The animal gets four sluggish, saturating receptor signals.
const Plumes=(()=>{
 const livingReef=typeof module==='undefined'?LivingReef:require('./living-reef')
 const grounds=typeof module==='undefined'?(typeof Grounds==='undefined'?null:Grounds):require('./grounds')
 const sea=typeof module==='undefined'?Sea:require('./sea')
 const reef=typeof module==='undefined'?Habitat:require('./habitat')
 const regions=typeof module==='undefined'?Regions:require('./regions')
 const modes={cautious:'Familiar scents',recall:'Scent memory',quiet:'Memory only',sense:'Receptors only',blind:'Blocked receptors'}
 const colors=['#74f3bd','#ffc076','#ae9aff','#7bc9ff']
 const profiles=[[1,.06,.13],[.08,1,.12],[.23,.17,.22],[.12,.16,1]]
 const blank=()=>[0,0,0,0]
 const grid=()=>blank().map(()=>Array(sea.N).fill(0))
 function source(p,i){
  const o=sea.cells[i],zone=regions.zone(o),b=p.sea
  const community=profiles[p.regions[zone].state]
  const production=Math.min(1,.035+1.6*b.algae[i]+.48*b.debris[i])
  const background=[.07,.4,.89][regions.sites[zone][5]]
  return [production*community[0],production*community[1],production*community[2],
   Math.min(1,background*(.38+1.2*b.debris[i]))]
 }
 function tick(p){
  if((p.t-p.plumes.since)%sea.interval)return
  const field=p.plumes.field,out=grid()
  for(let i=0;i<sea.N;i++){
   const o=sea.cells[i]
   if(o.solid)continue
   const [l,r,t,h,u,d]=o.edges,flow=p.liquid?reef.fluid(p,o):reef.water(p,o,o.z)
   const x=p.currents?(flow.x+(p.liquid?0:o.u))*sea.interval/60:0
   const y=p.currents?(flow.y+(p.liquid?0:o.v))*sea.interval/60:0
   const z=p.liquid?flow.z*sea.interval/30:0
   const rate=p.liquid?Math.min(1,.6/(Math.abs(x)+Math.abs(y)+Math.abs(z)||1)):1
   const fresh=source(p,i)
   for(let k=0;k<4;k++){
    const a=field[k],q=a[i]
    const mixed=q+.035*(a[l]+a[r]+a[t]+a[h]-4*q)+.022*(a[u]+a[d]-2*q)
     +rate*(Math.abs(x)*(a[x>0?l:r]-q)+Math.abs(y)*(a[y>0?t:h]-q)+Math.abs(z)*(a[z>0?u:d]-q))
    out[k][i]=mixed+(k===3?.065:.18)*(fresh[k]-mixed)
   }
  }
  p.plumes.field=out
 }
 function hatch(p,c,parent){
  let state=(p.plumes.seed^Math.imul(c.id,0xee903317))>>>0
  const draw=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
  const mutate=(v,a,b)=>v==null?a+(b-a)*draw():Math.max(a,Math.min(b,v+.12*(b-a)*(draw()-draw())))
  const prior=parent?.nose
  const wires=Array.from({length:24},(_,i)=>{
   const old=prior?.wires[i]
   return old?[draw()<.04?Math.floor(draw()*4):old[0],mutate(old[1],-1,1)]:[i%4,.46*(draw()-.5)]
  })
  c.nose={wires,rise:mutate(prior?.rise,.1,.32),width:mutate(prior?.width,.17,.32),level:blank(),sense:blank()}
  c.palate.odor=weights()
 }
 function enable(w,mode='cautious'){
  for(const p of w.basins){
   if(p.plumes)continue
   if(!p.digestion||!modes[mode])throw Error('Scent memory needs digestion and a valid receptor mode')
   const field=grid()
   p.plumes={since:p.t,seed:(p.state^0x6f3261bd)>>>0,field,mode}
   for(let i=0;i<sea.N;i++)if(!sea.cells[i].solid){
    const local=source(p,i)
    for(let k=0;k<4;k++)field[k][i]=local[k]
   }
   for(const c of p.cells)hatch(p,c)
  }
  return w
 }
 // Interpolate across cell boundaries and both horizontal seams. Skip
 // rock samples rather than letting the seabed smell like fresh water.
 function sample(p,o){
  const x=o.x/60-.5,y=o.y/60-.5,z=Math.max(0,Math.min(sea.Z-1,o.z/30-.5))
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z)
  const field=p.plumes.field,out=blank()
  let sum=0
  for(let b=0;b<8;b++){
   const dx=b&1,dy=b>>1&1,dz=b>>2
   const w=(dx?x-i:1-x+i)*(dy?y-j:1-y+j)*(dz?z-k:1-z+k)
   if(!w)continue
   const q=(i+dx+sea.X)%sea.X+sea.X*((j+dy+sea.Y)%sea.Y)+sea.S*(k+dz)
   if(sea.cells[q].solid)continue
   sum+=w
   for(let a=0;a<4;a++)out[a]+=w*field[a][q]
  }
  return sum?out.map(v=>v/sum):field.map(a=>a[sea.index(o)])
 }
 // False color for the observer. Use the same palette for the slice
 // sampler and the two aquarium renderers.
 function tint([a,b,c,d]){
  const f=1/(.16+a+b+c+d)
  return [(.26*a+b+.68*c+.16*d)*f,(a+.58*b+.27*c+.47*d)*f,(.63*a+.11*b+c+d)*f]
 }
 function inhale(n,water){
  for(let k=0;k<4;k++){
   const v=water[k]/(.12+water[k])
   n.level[k]+=(v>n.level[k]?n.rise:n.rise*.47)*(v-n.level[k])
   n.sense[k]=Math.round(32*n.level[k])/32
  }
 }
 function breathe(p,c){
  if(p.plumes.mode==='blind')return
  const water=sample(p,c)
  if(p.reef86)livingReef.perfume(p,c,water)
  if(p.grounds)grounds.perfume(p,c,water)
  inhale(c.nose,water)
 }
 function project(c,nerves){
  const n=c.nose
  for(let i=0;i<n.wires.length;i++){
   const [k,g]=n.wires[i]
   nerves[i]+=n.sense[k]*g
  }
 }
 // Competitive radial basis layer. Each unit has four input weights
 // and separate evidence and signed reward outputs for each kind.
 const weights=()=>({input:[],strength:[],value:[]})
 function distance(a,b){
  let d=0
  for(let k=0;k<4;k++)d+=(a[k]-b[k])**2
  return d
 }
 function learn(m,r,share,signal){
  if(!r.scent||share<.025||r.kind>=3)return
  const {input,strength,value}=m.odor
  let winner=-1,best=Infinity,least=Infinity,weak=-1
  for(let i=0;i<input.length;i++){
   const d=distance(input[i],r.scent)
   if(d<best){best=d;winner=i}
   let mass=0
   for(let k=0;k<3;k++){
    value[i][k]*=.935
    mass+=(strength[i][k]*=.935)
   }
   if(mass<least){least=mass;weak=i}
  }
  if(best>.025){
   winner=input.length<8?input.length:weak
   input[winner]=r.scent.slice()
   strength[winner]=[0,0,0];value[winner]=[0,0,0]
  }
  const center=input[winner]
  for(let k=0;k<4;k++)center[k]+=.25*share*(r.scent[k]-center[k])
  strength[winner][r.kind]+=share
  value[winner][r.kind]+=share*signal
 }
 const paired=p=>p.plumes?.mode==='recall'||p.plumes?.mode==='cautious'||p.plumes?.mode==='quiet'
 function recall(c,kind,prior,sense=c.nose.sense,cautious=false){
  if(kind>=3)return prior
  let evidence=0,value=0,closest=Infinity
  const n=c.nose,{input,strength,value:out}=c.palate.odor
  for(let i=0;i<input.length;i++){
   if(strength[i][kind]<.001)continue
   const d=distance(input[i],sense)
   closest=Math.min(closest,d)
   const a=Math.exp(-d/(2*n.width*n.width))
   evidence+=a*strength[i][kind];value+=a*out[i][kind]
  }
  // Novelty gate based on receptor distance alone. Fall back to the
  // pressure-conditioned estimate outside the inherited tuning range.
  if(cautious&&closest>(1.6*n.width)**2)return prior
  return evidence?(.38*prior+value)/(.38+evidence):prior
 }
 return {weights,enable,modes,colors,tint,hatch,tick,source,sample,inhale,breathe,project,learn,paired,recall}
})()
if(typeof module!=='undefined')module.exports=Plumes
