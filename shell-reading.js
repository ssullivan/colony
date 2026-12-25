'use strict'

// A staged lesson. The experimenter positions a carrier, the real mouth
// lifts and releases each shell, and the carrier leaves before inspection.
const ShellReading=(()=>{
 const web=typeof module==='undefined'
 const N=web?Nests:require('./nests'),S=web?Social:require('./social')
 const C=web?Communication:require('./communication'),L=web?Language:require('./language')
 const expectations=web?Expectations:require('./expectations')
 const motor=(web?Pursuit:require('./pursuit')).motor
 function plate(triangle,rotation=0){
  const writer={id:301,age:200,g:[0],a:0,z:61.75}
  const p={t:0,cells:[writer],forest:{beds:[{x:220,y:180,top:44}]}}
  N.enable({basins:[p]},'pulse')
  const s=p.nests
  s.objects.length=0
  const points=triangle?[[0,-10],[-9,5],[9,5]]:[[-11,0],[0,0],[11,0]]
  for(const [u,v] of points){
   const x=190+u*Math.cos(rotation)-v*Math.sin(rotation)
   const y=180+u*Math.sin(rotation)+v*Math.cos(rotation)
   writer.x=x-13*1.03-7;writer.y=y
   const i=s.objects.push({...N.lip(p,writer),held:null,bed:null,settled:true,vz:0})-1
   if(!N.load(p,writer,i))throw Error('The carrier missed a shell')
   writer.x+=7
   N.release(p,writer)
  }
  p.cells=[]
  for(let i=0;i<4;i++){p.t++;N.tick(p)}
  return s
 }
 function trial(model,{band=1,reverse=false,control='learn',rotation=0,side=1}={}){
  // Keep the reader's receptors and inherited rates. Only the isolated
  // social and motor circuits take part in this stationary assay.
  const c={id:model.id,a:0,x:190,y:180-side*36,z:62,yawRate:0,nest:N.mind(),
   voice:model.voice,body:{...model.body,change:0,breath:0,distress:0},gut:{full:0},
   temporal:{asleep:false,g:{social:model.temporal.g.social},mind:{social:S.empty()}}}
  const p={t:0,cells:[c],memory:true,reinforce:true,signals:true,pursuit:{mode:'blend'}}
  p.language={waves:[],listen:{sound:true,light:true}}
  p.social={mode:'individual',completed:0,repeat:0,predictionError:0,anonymousError:0}
  p.physiology=true
  expectations.enable(p)
  const genes=S.traits(c)
  const act=()=>({integration:{next:{asleep:false},sky:{hazard:false}},poor:false,meal:-1})
  function call(i){
   const listener={context:[]}
   p.language.waves=[{kind:band<3?'sound':'light',band:band%3,power:1,duration:4,
    id:7001+i+(model.id===7001||model.id===7002?2:0),x:c.x+18,y:c.y,z:c.z,t:p.t-1}]
   L.receive(p,c,Array(12).fill(0),listener)
   p.language.waves=[]
   return listener.contact
  }
  function step(a){S.finish(p,c,a);p.t++}
  function experience(a,sign){
   step(a)
   for(let t=1;t<=S.windowTicks;t++){
    const q=act()
    if(sign>0&&t===8)q.intake=16
    if(sign<0&&t<=6)q.integration.sky.hazard=true
    step(q)
   }
  }
  // Opposite call meanings, identical band. No shell is present yet.
  for(let n=0;n<4;n++)for(const i of [0,1])
   experience({...act(),contact:call(i)},i===+reverse?1:-1)
  const plates=[plate(false),plate(true)]
  const read=s=>{
   p.nests=s
   const a=act(),view=N.scan(p,c,95)
   if(view)C.readMark(p,c,a,view.state,genes)
   return a
  }
  // The kelp gate opens periodically. Show the layouts during a clear
  // interval. Pairing delivers no food, pain or predator exposure.
  for(let i=0;i<2;i++){
   p.t=Math.round((3+i)*2*Math.PI/.071)
   const a=read(plates[i])
   if(control!=='unpaired')a.contact=call(i)
   experience(a,0)
  }
  p.t=Math.round(5*2*Math.PI/.071)
  const m=c.temporal.mind.social
  if(control==='erased'&&m.w.words)m.w.words.band.fill(0,6)
  p.language.deaf=true
  const probes=plates.map((s,i)=>{
   if(rotation)s=plate(!!i,rotation)
   if(control==='missing')s.objects.pop()
   const a=read(s)
   C.orient(p,c,a,motor)
   return {mark:a.mark?.k,value:a.mark?.meaning??0,seek:a.wordGoal?.seek,turn:a.turn??0,
    points:s.objects.map(o=>[o.x-190,o.y-180])}
  })
  return probes
 }
 return {trial,plate}
})()
if(typeof module!=='undefined')module.exports=ShellReading
