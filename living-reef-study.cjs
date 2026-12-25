'use strict'
// One closed Sunlit Reef per run. These interventions never ship to the pond.
const {setup}=require('./fitness-study.cjs')
const R=require('./living-reef'),A=require('./experiments/live-sparse/memory')
const P=require('./pond'),U=require('./pursuit'),D=require('./digestion')
const assert=require('node:assert/strict'),W=require('./tank-width')
const arms=['original','simple','wide','shuffle','guide','falseGuide']
const seeds=Array.from({length:18},(_,i)=>'reef-season-'+(i+1))
const end=900
const wrap=(v,w)=>v-w*Math.round(v/w)
// Privileged forager knows anchored particle positions and current values.
// Its negative control sees identical locations and reversed values.
// Both use the same body, reflexes, collisions and ordinary swallowing.
function guide(p,c,a,reverse){
 if(c.hunter||a.meal>=0||a.rest||a.alarm||a.surfacing||a.integration.sky.hazard||
    a.integration.next.asleep||c.body.breath>.3||c.body.distress>.12||c.gut.full>=1)return
 const food=p.food.filter(f=>f.bed86!=null)
 let best=0,aim
 for(const [i,f] of food.entries()){
  const x=wrap(f.x-c.x,W),y=wrap(f.y-c.y,720),down=f.z-c.z
  const range=Math.hypot(x,y,down)
  const value=(reverse?food[food.length-1-i]:f).payload
  const score=value-.14*range
  if(score<=best)continue
  best=score;aim={range,down,bearing:wrap(Math.atan2(y,x)-c.a,Math.PI*2)}
 }
 if(!aim)return
 const cmd=U.motor(aim,c.yawRate,c.body.change)
 a.pursuit={...aim,...cmd,priorTurn:a.turn,priorThrust:a.thrust,priorDive:a.dive}
 Object.assign(a,cmd)
 delete a.choice;delete a.policy
 return true
}
function run(seed,arm,ticks=end){
 assert(arms.includes(arm))
 const w=R.enable(setup(seed)),p=w.basins[0]
 const start=require('node:crypto').createHash('sha256').update(JSON.stringify(p)).digest('hex')
 const founders=p.cells.filter(c=>!c.hunter),ids=new Set(founders.map(c=>c.id))
 const out={seed,arm,start,ticks,n:ids.size,alive:0,adults:0,bites:0,harmful:0,netFood:0,adjusted:0,
  born:0,changedWires:0,connections:0,avoided:0,early:0,late:0}
 const simple=arm==='simple'?A.create([]):null
 const {connect,observe}=A,{plan}=U,{swallow}=D
 if(['wide','simple','shuffle'].includes(arm)){
  A.enable(w)
  if(simple)A.observe=simple.observe
  A.connect=(pool,c,nerves)=>{
   let v
   if(simple){
    const m=simple.inspect(c)
    if(!m||m.tick!==pool.t-1)return
    v=A.labels.map((_,k)=>(k<4?m.body:m.call)?Math.min(1-m.bias[k],Math.max(-m.bias[k],m.offset[k])):0)
   }else v=A.signal(pool,c)
   if(!v)return
   if(v.some(Boolean))out.adjusted++
   if(arm==='wide')return connect(pool,c,nerves)
   // Break the link between each prediction and its destination without
   // modifying what this fish learns. Rotate once per eight-stroke block.
   const shift=arm==='shuffle'?1+((Math.imul(c.id,7919)+Math.floor(c.age/8))>>>0)%6:0
   for(let i=0;i<24;i++)nerves[i]+=c.fly.gains[i]*v[(i+shift)%v.length]
  }
 }
 if(arm==='guide'||arm==='falseGuide')U.plan=(pool,c,a)=>{
  if(guide(pool,c,a,arm==='falseGuide'))out.adjusted++
 }
 D.swallow=(pool,c,a,k,gain)=>{
  if(ids.has(c.id)){
   out.bites++;out.harmful+=+(gain<0);out.netFood+=gain
   if(pool.t<=300)out.early+=gain
   if(pool.t>ticks-300)out.late+=gain
  }
  swallow(pool,c,a,k,gain)
 }
 const known=new Map(p.cells.map(c=>[c.id,c.fly.model.wires]))
 try{
  for(let i=1;i<=ticks;i++){
   P.step(p)
   for(const c of p.cells){
    if(ids.has(c.parent)&&c.age===180)out.adults++
    if(known.has(c.id))continue
    const parent=known.get(c.parent),child=c.fly.model.wires
    known.set(c.id,child)
    if(!ids.has(c.parent))continue
    out.born++
    for(let j=0;j<child.length;j++)out.changedWires+=+(child[j]!==parent[j])
    out.connections+=child.length
   }
  }
 }finally{Object.assign(A,{connect,observe});U.plan=plan;D.swallow=swallow}
 out.alive=p.cells.filter(c=>ids.has(c.id)).length
 out.avoided=p.race.blocks
 out.captures=p.race.kills.reduce((x,y)=>x+y)
 out.pain=founders.reduce((s,c)=>s+c.pain.exposure,0)
 const {watch,strikes,kills,meals,deliveries}=p.reef86
 return {...out,watch,strikes,kills,meals,deliveries}
}
if(require.main===module){
 const [i,arm]=process.argv.slice(2),seed=seeds[Number(i)-1]
 assert(seed)
 console.log(JSON.stringify(run(seed,arm)))
}
module.exports={run,seeds,arms,end}
