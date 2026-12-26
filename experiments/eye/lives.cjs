'use strict'
// Node only. Run each experiment in its own process. No site code imports this file.
process.env.COLONY_WIDTH='1440'
delete process.env.COLONY_CONES
delete process.env.COLONY_SHAPES
const assert=require('node:assert/strict'),fs=require('node:fs')
const E=require('../../retina'),U=require('../../unified'),F=require('../../frontier'),P=require('../../pond')
const [seed,mode,ticks='320']=process.argv.slice(2)
assert(['normal','rotate','frozen','shuffle','both','sparse'].includes(mode))
E.install(new WebAssembly.Module(fs.readFileSync(require.resolve('../../optics.wasm'))),false)
const expansion=['both','sparse'].includes(mode)?require('./sparse.cjs').install(mode):null
const p=F.start('eye-practice-'+seed).basins[0],founders=p.cells.slice()
const zero=()=>Array(24).fill(0)
const gradient=zero(),delta=zero(),saturation=zero()
let updates=0,decisions=0,towards=0,looks=0
const train=E.train,commit=U.commit
E.train=(w,fields,images,g,spatial)=>{
 updates++
 const before=spatial.blend.slice()
 if(mode!=='frozen')train(w,fields,images,g,spatial)
 for(let i=0;i<24;i++){
  gradient[i]+=Math.abs(g[i])
  saturation[i]+=+(Math.abs(images[i])>.98)
 }
 for(let i=0;i<48;i++)delta[i>>2]+=Math.abs(before[i]-spatial.blend[i])
}
// Change only the four visual outcomes at commit. The rotated target is
// the same two pairs for every 16 consecutive predictions, then advances.
U.commit=(m,q,...args)=>{
 const {sources,observation}=q.scene
 if(mode==='rotate'||mode==='shuffle'){
  let k=Math.floor(m.unified.lessons/16)%6
  if(mode==='shuffle'){
   let x=(m.seed+Math.imul(m.unified.lessons,0x9e3779b9))>>>0
   x=Math.imul(x^(x>>>16),0x45d9f3b)
   k=((x^(x>>>16))>>>0)%6
  }
  observation.splice(0,4,...sources[0].slice(4*k,4*k+4))
 }
 return commit(m,q,...args)
}
const checkpoints={},firstMeal=new Set()
function drift(c){
 const m=c.plasticMind
 return m.unified.spatial.blend.reduce((s,v,i)=>s+Math.abs(v-m.genes.blend[i]),0)
}
const observer={deposits(){},decision(p,c,a){
 decisions++
 const n=c.plasticMind.unified.lessons
 if([0,64,128,256].includes(n))(checkpoints[n]??=[]).push(drift(c))
 if(!firstMeal.has(c)&&c.gut.packets.some(b=>b.steps===1)){
  firstMeal.add(c);(checkpoints.meal??=[]).push(drift(c))
 }
 // A proximity score, never an input. Compare one-step distance to the
 // same nearest ordinary particle, ignoring motion of the particle.
 let best=60*60,point
 for(const f of p.food){
  const d=(f.x-c.x)**2+(f.y-c.y)**2+(f.z-c.z)**2
  if(d<best){best=d;point=f}
 }
 if(point){
  looks++
  cpoints.push([c,point.x,point.y,point.z,best])
 }
}}
const cpoints=[]
for(let i=0;i<+ticks;i++){
 cpoints.length=0
 P.step(p,null,observer)
 for(const [c,x,y,z,d] of cpoints)towards+=+((x-c.x)**2+(y-c.y)**2+(z-c.z)**2<d)
}
const alive=founders.filter(c=>p.cells.includes(c))
assert(updates>0&&gradient.every(Number.isFinite))
console.log(JSON.stringify({seed,mode,ticks:+ticks,founders:founders.length,alive:alive.length,energy:alive.reduce((s,c)=>s+c.e,0),
 bites:p.digestion.bites,harmful:p.digestion.aversive,meals:p.digestion.meals,looks,towards,decisions,updates,
 expansion:expansion?.stats,gradient,saturation,delta:delta.slice(0,12),checkpoints}))
