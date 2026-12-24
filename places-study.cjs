'use strict'
const P=require('./pond'),L=require('./language'),I=require('./integrated'),S=require('./social')
const Body=require('./body'),B=require('./sea'),E=require('./expectations'),N=require('./places')
const seeds=['delta','shelf','kelp','tide','coral','inlet','shoal','mangrove','seagrass','atoll','brine','lagoon']
const wrap=(d,w)=>d>w/2?d-w:d< -w/2?d+w:d
const sample=()=>({n:0,anchored:0,error:0,blind:0,better:0,worse:0})
// Ground truth and the uncorrected copy live only here, outside the pond.
function observe(p,before,shadows,probes){
 for(const c of p.cells){
  const start=before.get(c)
  if(!start)continue
  const u=Math.cos(c.a),v=Math.sin(c.a),b=c.body
  const a=c.a-start.a
  for(const r of c.places.records){
   if(r.at===p.t)shadows.set(r,{...start,records:[{front:0,side:0,uncertainty:0,anchors:[]}]})
   const s=shadows.get(r)
   N.integrate(s,Math.atan2(Math.sin(a),Math.cos(a)),b.vx*u+b.vy*v,b.vy*u-b.vx*v)
   const row=probes[p.t-r.at+1]
   if(!row)continue
   const x=wrap(s.x-c.x,960),y=wrap(s.y-c.y,720)
   const error=m=>Math.hypot(x*u+y*v-m.front,y*u-x*v-m.side)
   const actual=error(r),blind=error(s.records[0])
   row.n++;row.anchored+=+(r.anchors.length>0)
   row.error+=actual;row.blind+=blind
   if(actual+.01<blind)row.better++
   if(blind+.01<actual)row.worse++
  }
 }
}
function run(seed,mode){
 const p=P.pond(seed,true,'deep','column',true,true)
 P.setPredation(p,true)
 N.enable(E.enable(Body.enable(B.enable(S.enable(I.enable(L.enable(p)))))),mode)
 const shadows=new WeakMap(),probes={120:sample(),360:sample()}
 let changed=0,exposed=0,distress=0,after=0
 while(p.cells.length&&p.t<6000){
  const before=mode==='landmarks'?new Map(p.cells.map(c=>[c,{x:c.x,y:c.y,a:c.a}])):null
  P.step(p)
  if(before)observe(p,before,shadows,probes)
  after+=p.cells.length
  for(const c of p.cells){
   if(c.body.distress>.35)distress++
   if(!before||p.t%10)continue
   const a=P.decide(p,c)
   if(!a.route||a.integration.next.asleep)continue
   exposed++
   const other=P.decide({...p,navigation:{...p.navigation,mode:'none'}},c)
   if(['turn','thrust','dive'].some(k=>Math.abs(a[k]-other[k])>=.01))changed++
  }
 }
 return {seed,...p.navigation,ticks:p.t,alive:p.cells.length,hunters:p.cells.filter(c=>c.hunter).length,
  births:p.births-54,kills:p.hunts,after,distress,...(mode==='landmarks'?{probes,changed,exposed}:{})}
}
if(process.argv[2]){
 console.log(JSON.stringify(['landmarks','motion','none'].map(mode=>run(process.argv[2],mode))))
}else{
 const launch=require('node:util').promisify(require('node:child_process').execFile)
 Promise.all(seeds.map(async seed=>{
  const result=await launch(process.execPath,[__filename,seed])
  const runs=JSON.parse(result.stdout)
  console.error(seed,runs.map(r=>r.alive))
  return runs
 })).then(rows=>console.log(JSON.stringify(rows.flat(),null,2)))
}
