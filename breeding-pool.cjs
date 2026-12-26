'use strict'
// Serial-passage assay. Real Colony controllers and inheritance, reduced
// bodies and a seasonal crop. This is separate from the open-water test.
const M=require('./plastic-mind'),assert=require('node:assert/strict')
const [mode,run='0',limit='200']=process.argv.slice(2)
assert(['world','imagine','motivation','scrambled','noReward'].includes(mode))
assert(Number.isInteger(+limit)&&+limit>0)
const seed=115000+Number(run),cap=6,season=240,width=104,depth=32
const p={life100:{mode,seed},memory:true,forecast:true,reinforce:true,signals:true,t:0}
const wrap=x=>x-width*Math.round(x/width)
const fix=x=>(x+width)%width
const drift=step=>.32*Math.sin(step*.035)
let school=Array(cap).fill(null),depthReached=0,eggs=0,reinforcements=0,decisions=0,changes=0
const history=[]
for(let gen=0;gen<+limit&&school.length;gen++){
 let s=(seed^Math.imul(gen+1,0x9e3779b1))>>>0
 const random=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)
 const food=Array.from({length:120},()=>[width*random(),width*random(),depth*random()])
 const fish=school.map((parent,i)=>{
  const c={id:1+gen*cap+i,age:0,e:1,x:width*random(),y:width*random(),z:depth*random(),a:random()*6.28,
   yaw:0,pitch:0,roll:0,body:{breath:0,distress:0},gut:{full:0,nausea:0},hydro:{skin:{}},emit:[0,0,0]}
  M.hatch(p,c,parent)
  return c
 })
 let bites=0,late=0
 for(let t=0;t<season;t++){
  p.t++
  const phase=random(),offset=Math.floor(phase*fish.length)
  for(let i=0;i<fish.length;i++){
   const c=fish[(i+offset)%fish.length]
   if(c.e<=0)continue
   const u=Math.cos(c.a),v=Math.sin(c.a)
   let d=32**2,k=-1,x=0,y=0,z=0
   for(let j=0;j<food.length;j++){
    const f=food[j],dx=wrap(f[0]-c.x),dy=wrap(f[1]-c.y),dz=f[2]-c.z
    const ds=dx*dx+dy*dy+dz*dz
    if(ds<d){k=j;d=ds;x=dx;y=dy;z=dz}
   }
   d=Math.sqrt(d)
   const inputs=Array(12).fill(0),odor=[0,0,0,0]
   for(const o of fish)if(o!==c&&o.e>0){
    const dx=wrap(o.x-c.x),dy=wrap(o.y-c.y)
    const w=Math.max(0,1-Math.hypot(dx,dy,o.z-c.z)/24)
    const j=u*dy-v*dx>0?3:4
    inputs[j]=Math.max(inputs[j],w)
    for(let h=0;h<3;h++)odor[h]+=w*o.emit[h]
   }
   c.nose={sense:odor}
   c.body.hunger=Math.max(0,1-c.e/2)
   c.body.pressure=2*c.z/(depth+c.z)
   c.hydro.skin.light=Math.exp(-c.z/depth)
   const a={inputs,retina113:k<0?[0,0,0,0]:[1-d/32,(u*y-v*x)/d,(u*x+v*y)/d,z/d],integration:{next:{asleep:false}}}
   M.act(p,c,a);M.commit(p,c,a)
   c.emit=a.emit
   if(d<5){
    food.splice(k,1);c.e+=.55;c.gut.full=1;bites++
    if(t>=160)late++
   }
   c.gut.full*=.9
   c.yaw=.44*c.yaw+.13*a.turn;c.a+=c.yaw
   c.pitch+=.23*(a.pitch*.78-c.pitch)
   c.roll+=.16*(a.bank-c.roll)
   const speed=2.8*a.thrust,flat=speed*Math.cos(c.pitch)
   c.x=fix(c.x+flat*Math.cos(c.a)+drift(t))
   c.y=fix(c.y+flat*Math.sin(c.a)+.25)
   c.z=Math.min(depth,Math.max(0,c.z+speed*Math.sin(c.pitch)+.45*a.dive))
   c.e-=.0015+.001*a.thrust**2+.0001*Math.abs(c.roll)+.0001*a.emit.reduce((n,x)=>n+x,0)
   c.age++
  }
 }
 const young=[]
 for(const c of fish){
  const d=c.plasticMind.future
  reinforcements+=d?.reinforcements||0;decisions+=d?.decisions||0;changes+=d?.changes||0
  assert(Number.isFinite(c.e))
  // One unit of remaining energy builds one newborn. Cull excess
  // juveniles uniformly. No ranking or forced replacement at extinction.
  for(let n=1;n<=c.e;n++)young.push(c)
 }
 eggs+=young.length
 history.push([fish.length,bites,late,young.length])
 school=[]
 while(young.length&&school.length<cap)school.push(young.splice(Math.floor(random()*young.length),1)[0])
 if(school.length)depthReached++
 if((gen+1)%25===0)console.error({mode,run,gen:gen+1,eggs})
}
// Sample the first surviving juvenile in the already randomized clutch.
if(process.env.SAVE_MOTOR&&school.length){
 const child={id:1+depthReached*cap}
 M.hatch(p,child,school[0])
 const {motor,fins,branches}=child.plasticMind.genes
 const data={mode,seed,depthReached,motor,fins,branches}
 require('node:fs').writeFileSync(process.env.SAVE_MOTOR,JSON.stringify(data))
}
console.log(JSON.stringify({mode,seed,season,cap,depthReached,eggs,decisions,changes,reinforcements,history}))
