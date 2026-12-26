'use strict'
// One process per condition. Every alternative starts from the same families.
process.env.COLONY_WIDTH='1440'
delete process.env.COLONY_CONES
delete process.env.COLONY_GRAY
delete process.env.COLONY_SHAPES
const [name,first='1',last=first,kind='course']=process.argv.slice(2)
const [mode,width,control]=name.split('-')
process.env.COLONY_CORTEX=mode;process.env.COLONY_FEATURES=width
const fs=require('node:fs'),assert=require('node:assert/strict')
const P=require('../../pond'),F=require('../../frontier'),E=require('../../retina'),M=require('../../plastic-mind')
const I=require('../../integrated'),D=require('../../digestion'),V=require('../../visual-cortex')
assert(mode===V.mode&&+width===V.width)
E.install(new WebAssembly.Module(fs.readFileSync(require.resolve('../../optics.wasm'))),false)
const train=E.train,copy=structuredClone,dist=(c,f)=>Math.hypot(c.x-f.x,c.y-f.y,c.z-f.z)
if(control==='frozen')E.train=()=>{}
function course(p,id){
 const c=p.cells.find(f=>!f.hunter),m=c.plasticMind
 const scene={...p,cells:[c],web:null,nests:null,food:[],forest:null,liquid:null,
  ledges:{...p.ledges,relief:null,fringe:null,walls:[]},signals:false}
 function reset(f){
  Object.assign(f,{x:720,y:360,z:85,a:0,pitch:0,roll:0,yawRate:0,vz:0})
  Object.assign(f.body,{vx:0,vy:0})
 }
 let s=(id*982451653)>>>0
 const draw=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)
 const target=(angle,range,scale,depth)=>({x:720+range*Math.cos(angle),y:360+range*Math.sin(angle),z:85+depth,
  pitch:Math.PI/2,a:0,roll:0,look:0,kind:0,scale})
 const past=[]
 if(control==='shuffled')E.train=(w,fields,images,grad,spatial,next,motor)=>{
  // Draw only from this fish's past. Shuffle the supplementary next-view target.
  if(past.length)train(w,fields,images,grad,spatial,past[(scene.t*37%101)%past.length],motor)
  else train(w,fields,images,grad,spatial,next,motor)
  past.push(next.map(f=>({grid:f.grid})))
  if(past.length>32)past.shift()
 }
 function stroke(b,f,lesson){
  b.t++
  D.tick(b,f)
  const a=P.decide(b,f)
  M.commit(b,f,a)
  if(!I.commit(b,f,a))P.remember(f,a)
  if(lesson)D.swallow(b,f,a,0,12)
  P.move(f,a,b)
  return a
 }
 // Four identical passive feeding lessons. The sensation arrives through
 // ordinary delayed digestion. No teacher ever supplies a motor command.
 for(let t=0;t<352;t++){
  if(t%22===0){
   reset(c)
   scene.food=[target((draw()-.5)*.9,19+draw()*14,.8+.4*draw(),draw()*5-2.5)]
   c.hydro.skin.contrast=.16+.65*draw()
  }
  stroke(scene,c,t%88===0)
 }
 assert.equal(scene.digestion.meals,4)
 const trainedPast=past.slice()
 const net=m.unified.spatial.cortex
 const r={opportunities:0,approach:0,wrong:0,near:0,tracked:0,covered:0,contacts:0,angle:0,
  lessons:m.unified.lessons,visual:net?.steps||0,loss:net?.error||0}
 if(control==='muted'){
  // Silence the readout on every probe stroke, including after relearning.
  net.sparse.fill(0)
  E.train=(w,fields,images,grad,spatial,next,motor)=>{
   train(w,fields,images,grad,spatial,next,motor)
   spatial.cortex.sparse.fill(0)
  }
 }
 for(let i=0;i<12;i++){
  const angle=.28+.33*draw(),range=23+draw()*8,scale=.68+draw()*.64,depth=draw()*4-2
  for(const side of [-1,1]){
   const f=copy(c)
   past.splice(0,past.length,...trainedPast)
   reset(f)
   f.plasticMind.unified.focus=[32,32]
   f.hydro.skin.contrast=i%2?.12:.68
   const food=target(side*angle,range,scale,depth)
   const shell={...target(-side*angle,range,scale,depth),held:null,size:scale}
   const b={...scene,cells:[f],food:[food,shell],integrated:{...scene.integrated},hydro:{...scene.hydro},
    ledges:{...scene.ledges},digestion:{...scene.digestion}}
   // Score visibility by removing the target in a second exposure.
   const eyes=P.decide(b,f).eyes,absent=P.decide({...b,food:[shell]},f).eyes
   const visible=['left','right'].some(k=>!Buffer.from(eyes[k]).equals(Buffer.from(absent[k])))
   if(!visible)continue
   r.opportunities++
   const initial=dist(f,food)
   let result=0
   for(let t=0;t<18;t++){
    // Hide both objects for four strokes in half the probes.
    b.food=i%4>=2&&t>=4&&t<8?[]:[food,shell]
    const a=stroke(b,f,false)
    if(!result&&(i%4<2||t>=8)){
     if(dist(f,food)<=initial-5&&dist(f,food)<dist(f,shell))result=1
     if(dist(f,shell)<=initial-5&&dist(f,shell)<dist(f,food))result=-1
    }
    if(a.meal===0){r.contacts++;break}
   }
   r.approach+=+(result===1);r.wrong+=+(result===-1)
   if(i%4>=2){r.covered++;r.tracked+=+(result===1)}
   r.near+=+(dist(f,food)<=16)
   const delta=f.a-Math.atan2(food.y-f.y,food.x-f.x)
   r.angle+=Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))*180/Math.PI
  }
 }
 return r
}
function ocean(p){
 const family=p.cells.slice(),seen=new Set(),adult=new Set()
 for(let t=0;t<480;t++){
  P.step(p)
  for(const c of p.cells)if(!family.includes(c)){
   seen.add(c.id)
   if(c.age>=(p.nursery?.ripe??270))adult.add(c.id)
  }
 }
 return {founders:family.length,alive:family.filter(c=>p.cells.includes(c)).length,
  born:seen.size,mature:adult.size,bites:p.digestion.bites,harmful:p.digestion.aversive,meals:p.digestion.meals}
}
for(let id=+first;id<=+last;id++){
 const p=F.start('cortex-'+kind+'-'+id).basins[0]
 const metrics=kind==='ocean'?ocean(p):course(p,id)
 assert(Object.values(metrics).every(Number.isFinite))
 console.log(JSON.stringify({kind,id,name,...metrics}))
}
