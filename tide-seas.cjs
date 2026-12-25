'use strict'
const {run}=require('./shell-seas.cjs'),{paired}=require('./silver-report.cjs')
const V=require('./visibility'),School=require('./tide-school'),W=require('./wayfinding')
const assert=require('node:assert/strict'),fs=require('node:fs')
const seeds=Array.from({length:12},(_,i)=>'sandbar-'+i)
const blank=()=>({scored:0,clearings:0,trendError:0,levelError:0})
const block=()=>({school:blank(),novice:blank(),slow:blank()})
// Counterfactual forecasts on exactly the graduate's observations. The
// two other students cannot steer, read the future or affect the world.
function trial(i){
 const twins=new WeakMap(),epochs=[block(),block()]
 const finish=W.finish
 W.finish=function(p,c,a){
  if(!c.hunter&&!c.gen){
   let group=twins.get(c)
   if(!group){
    group={school:{visibility:structuredClone(c.imagine.visibility)},novice:{},
     slow:{visibility:School.lesson(32+128*c.g[1],c.diving[5],true)}}
    twins.set(c,group)
   }
   for(const [k,m] of Object.entries(group)){
    if(m.pool!==p){V.commit(m,null);m.pool=p}
    const view=a.visibility&&V.predict(m.visibility,a.range)
    if(k==='school'&&view)assert.equal(view.forecast,a.visibility.forecast)
    V.commit(m,view,epochs[+(p.t>160)][k],p.frozen)
   }
  }
  finish(p,c,a)
 }
 try{
  const r=run(seeds[i],'tracks','school','fork')
  return {seed:r.seed,epochs,...Object.fromEntries(Object.entries(r).filter(([k])=>k.startsWith('route_')))}
 }finally{W.finish=finish}
}
const dir=process.argv[2]
if(dir==='--one')console.log(JSON.stringify(trial(+process.argv[3])))
else{
 const rows=dir?seeds.map((_,i)=>JSON.parse(fs.readFileSync(dir+'/'+i+'.json'))):require('./tide-seas.json')
 assert.deepEqual(rows.map(r=>r.seed),seeds)
 for(const row of rows){
  assert.equal(row.route_students,93)
  for(const b of row.epochs)for(const s of Object.values(b)){
   assert.equal(s.scored,b.school.scored);assert.equal(s.clearings,b.school.clearings)
   assert(s.scored>0&&s.scored>=s.clearings)
   for(const n of Object.values(s))assert(Number.isInteger(n)&&n>=0&&n<=s.scored*10000)
  }
 }
 if(dir)fs.writeFileSync('tide-seas.json',JSON.stringify(rows,null,1)+'\n')
 const sum=x=>x.reduce((s,v)=>s+v,0)
 for(const t of [0,1]){
  const data=rows.map(r=>r.epochs[t])
  const scores=(k,key='trendError')=>data.map(b=>b[k][key]/b[k].scored/10000)
  console.log(t,'forecasts',sum(data.map(b=>b.school.scored)),'longer views',sum(data.map(b=>b.school.clearings)))
  console.log('always murky',sum(data.map(b=>b.school.clearings/b.school.scored))/12)
  for(const k of ['school','novice','slow','level']){
   const s=k==='level'?scores('school','levelError'):scores(k)
   console.log(k,sum(s)/12,paired(scores('school'),s))
  }
 }
 for(const k of ['looks','blocked','starts','completed','interrupted','improved','skips'])
  console.log(k,sum(rows.map(r=>r['route_'+k])))
}
