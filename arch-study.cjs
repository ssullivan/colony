'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const {setup}=require('./longevity-study.cjs')
const P=require('./pond'),M=require('./places'),L=require('./ledges'),B=require('./body'),C=require('./cognition')
const H=require('./hydro'),O=require('./optic'),I=require('./integrated'),K=require('./kelp')
const {paired}=require('./silver-report.cjs')
const seeds=Array.from({length:12},(_,i)=>'coral-hall-'+i)
const modes=['direct','trail','wrong','rimless']
const ticks=156
const xy=(c,w)=>[Math.round(10*(c.x-w.x))/10,Math.round(10*c.z)/10,Math.round(10*(c.y-w.y))/10]
function tank(seed){
 const w=O.enable(H.enable(require('./pleasure').enable(setup(seed,'long')),true),'split')
 const p=w.basins[0]
 p.navigation.trail=true
 p.currents=false;p.training=false;p.food=[];p.forest.beds=[]
 p.sea.oxygen.fill(1)
 return p
}
function lesson(arena,original,shallow,lateral=0){
 const c=structuredClone(original)
 const p={...arena,t:0,cells:[c],ledges:{...arena.ledges,walls:L.layout(shallow?'a':'b').slice(0,1)}}
 const wall=p.ledges.walls[0]
 Object.assign(c,{x:wall.x-104,y:wall.y+lateral,z:75,a:0,age:200,vz:0,e:40})
 c.diving[1]=.5;c.hydro.trim=c.z
 Object.assign(c.body,{pressure:B.pressure(c.z),hunger:.7})
 const path=[xy(c,wall)]
 // Guided demonstration. Only the teacher can see our apparatus.
 // Swim under power from the meal through the slit and level off.
 for(let i=0;i<330;i++){
  p.t++
  H.sense(p,c)
  const x=c.x-wall.x
  const heading=c.a
  const y=wall.y+lateral*(x< -35?.45:x<32?.45:1)
  const angle=x>=88?0:Math.atan2(y-c.y,24)
  const turn=Math.tanh((angle-c.a+Math.PI*2*(c.a>Math.PI))*1.8-c.yawRate)
  const a={thrust:x>=88?0:.72,turn,pitch:0,
   dive:Math.tanh(((x<45?wall.z:75)-c.z)/10-.7*c.vz),
   view:K.glimpse(p,c,100),pressure:c.body.pressure,breath:0,ache:0,intake:i?0:32}
  a.face=L.sense(p.ledges,c,100)
  if(a.face?.offset!=null)a.rim={...a.face,recall:false}
  P.move(c,a,p);C.learn(p,c,a,0,0,heading,960,720)
  M.update(p,c,a,heading);c.age++
  path.push(xy(c,wall))
  if(x>=88&&Math.abs(c.z-75)<.5&&c.body.vx<.1)break
 }
 // Pivot the swimmer and all its egocentric estimates together.
 M.integrate(c.places,Math.PI-c.a,0,0)
 c.yawRate=0
 c.a=Math.PI
 c.body.vx=c.body.vy=c.vz=0
 c.hydro.flow.fill(0)
 c.body.change=0
 c.body.hunger=.85
 p.t=Math.max(260,p.t)
 return {c,p,wall,path,lateral}
}
function swim(q,mode,donor){
 const c=structuredClone(q.c),wall=q.wall
 const p={...q.p,cells:[c],ledges:{...q.p.ledges},navigation:{...q.p.navigation},
  hydro:{...q.p.hydro},physiology:{...q.p.physiology},sea:{...q.p.sea,demand:q.p.sea.demand.slice()}}
 const r=c.places.records[0]
 if(mode==='direct')delete r.trail
 if(mode==='wrong')r.trail=structuredClone(donor.c.places.records[0].trail)
 if(mode==='rimless')c.rim.memory.fill(null)
 const path=[xy(c,wall)],bumps=c.rim.bumps
 let via=0,cross=0,arrive=0,closest=Infinity
 for(let i=1;i<=ticks;i++){
  p.t++;H.sense(p,c)
  const a=P.decide(p,c)
  if(a.backtrack)via++
  I.commit(p,c,a);P.remember(c,a)
  const {x,y,a:heading}=c
  P.move(c,a,p)
  C.learn(p,c,a,x,y,heading,960,720)
  M.update(p,c,a,heading)
  c.age++
  path.push(xy(c,wall))
  if(!cross&&x>=wall.x-20&&c.x<wall.x-20&&Math.abs(y-wall.y)<=76&&Math.abs(path.at(-2)[1]-wall.z)<=11)cross=i
  closest=Math.min(closest,Math.hypot(c.x-wall.x+104,c.y-wall.y-q.lateral,c.z-75))
  if(closest<=18){arrive=i;break}
 }
 return {via,cross,arrive,closest:Math.round(closest),bumps:c.rim.bumps-bumps,path}
}
function run(seed,count=4){
 const p=tank(seed),trials=[]
 for(const c of p.cells.filter(c=>!c.hunter).slice(0,count)){
  const lessons=[0,-94,94].flatMap(y=>[true,false].map(shallow=>lesson(p,c,shallow,y)))
  for(const q of lessons){
   const lateral=q.lateral,r=q.c.places.records[0]
   const donor=lessons.find(v=>v.lateral===-lateral&&v.wall.z!==q.wall.z)
   const row={id:c.id,gap:q.wall.z,lateral,learned:!!r?.trail,rim:q.c.rim.memory[0],trained:q.c.rim.bumps}
   if(trials.length<6)row.out=q.path
   for(const k of modes){
    row[k]=swim(q,k,donor)
    if(!row.out)delete row[k].path
   }
   trials.push(row)
  }
 }
 return {seed,trials}
}
module.exports={run,tank,lesson,swim}
function report(rows){
 assert.equal(rows.length,12)
 for(const [i,r] of rows.entries()){
  assert.equal(r.seed,seeds[i]);assert.equal(r.trials.length,24)
  for(const [j,t] of r.trials.entries()){
   assert.equal(t.gap,j%2?98:52)
   assert.equal(t.lateral,[0,-94,94][Math.floor(j%6/2)])
   assert.equal(t.direct.via,0)
   for(const m of modes){
    const a=t[m]
    assert(a.cross>=0&&a.cross<=ticks&&a.arrive>=0&&a.arrive<=ticks)
    if(j>=6)continue
    assert.equal(a.path.length,(a.arrive||ticks)+1)
    assert.deepEqual(a.path[0],t.out.at(-1))
    const [x,z,y]=a.path.at(-1)
    if(a.arrive)assert(Math.hypot(x+104,z-75,y-t.lateral)<=18.1)
    if(a.cross){
     const [u,d,v]=a.path[a.cross-1]
     assert(u>=-20&&Math.abs(d-t.gap)<=11&&Math.abs(v)<=76)
    }
   }
  }
 }
 for(const straight of [true,false]){
  const pick=r=>r.trials.filter(t=>(t.lateral===0)===straight)
  const all=rows.flatMap(pick)
  console.log(straight?'Straight':'Bend','recorded',all.filter(t=>t.learned).length,'of',all.length,'outbound hits',all.filter(t=>t.trained).length)
  for(const k of modes)console.log(k,...['cross','arrive','bumps'].map(f=>[f,all.reduce((s,r)=>s+(f==='bumps'?r[k][f]:+!!r[k][f]),0)]))
  for(const key of ['cross','arrive','bumps'])for(const k of ['direct','wrong','rimless']){
   const metric=m=>rows.map(r=>pick(r).reduce((s,t)=>s+(key==='bumps'?t[m][key]:+!!t[m][key]),0)/pick(r).length)
   console.log(key,'trail minus',k,paired(metric('trail'),metric(k)))
  }
 }
}
if(require.main===module){
 if(process.argv[2]==='--one')console.log(JSON.stringify(run(seeds[+process.argv[3]])))
 else{
  const dir=process.argv[2]
  const rows=dir?seeds.map((_,i)=>JSON.parse(fs.readFileSync(dir+'/'+i+'.json'))):require('./arch-data')
  report(rows)
  if(dir)fs.writeFileSync('arch-data.js',"const ArchData="+JSON.stringify(rows)+"\nif(typeof module!=='undefined')module.exports=ArchData\n")
 }
}
