'use strict'
// Rerun each naturally eligible decision from the same pre-stroke world.
// Override just the first skip on the wait branch. All reflexes remain live.
const {run}=require('./shell-seas.cjs'),W=require('./wayfinding'),S=require('./scout'),P=require('./passage')
const assert=require('node:assert/strict'),fs=require('node:fs')
const worlds=require('./field-live.json').filter(r=>r.opportunities)
function trial(r){
 const plan=W.plan,finish=W.finish,advance=P.advance,items=[]
 let t=0
 P.advance=w=>{t++;advance(w)}
 W.finish=(p,c,a)=>{
  if(a.journey&&a.look?.skip)items.push({t,id:c.id,probability:a.visibility.forecast,fixed:a.visibility.field.base})
  finish(p,c,a)
 }
 try{
  run(r.seed,'tracks','field','fork')
  assert.equal(items.length,r.opportunities)
  W.finish=finish
  function copy(source,item,force){
   const w=structuredClone(source)
   const find=()=>w.basins.flatMap(b=>b.cells).find(c=>c.id===item.id)
   const animal=find(),bumps=animal.rim.bumps
   let start=false,ended=false,looked=0,improved=false,peak=0
   W.plan=(p,c,a,...args)=>{
    plan(p,c,a,...args)
    if(force&&c===animal&&!start&&a.look?.skip){
     const q=S.decide(c.imagine.scout,a.route,a.surface,a.range,a.journey,W.body(c).yaw,'inspect')
     assert.equal(q.age,1)
     a.look=q;a.turn=q.turn;a.thrust=q.thrust
    }
   }
   W.finish=(p,c,a)=>{
    if(c===animal){
     if(!start){
      assert(a.journey&&a.visibility.forecast===item.probability)
      assert(force?a.look.age===1:a.look.skip)
      start=true
     }else peak=Math.max(peak,Math.min(80,4*Math.floor(a.range/4)))
     if(a.journey&&a.look?.turn!=null)looked++
     if(a.journey&&a.look?.end){ended=true;improved=a.look.improved}
    }
    finish(p,c,a)
   }
   try{
    for(let i=0;i<=16;i++)advance(w)
    assert(start)
    return {looked,ended,improved,peak,bumps:animal.rim.bumps-bumps,alive:!!find()}
   }finally{W.plan=plan;W.finish=finish}
  }
  t=0
  P.advance=w=>{
   t++
   for(const item of items)if(item.t===t){
    item.go=copy(w,item,false);item.wait=copy(w,item,true)
   }
   advance(w)
  }
  run(r.seed,'tracks','field','fork')
  return {seed:r.seed,items}
 }finally{W.plan=plan;W.finish=finish;P.advance=advance}
}
const dir=process.argv[2]
if(dir==='--one')console.log(JSON.stringify(trial(worlds[+process.argv[3]])))
else{
 const rows=dir?worlds.map((_,i)=>JSON.parse(fs.readFileSync(dir+'/wait'+i+'.json'))):require('./field-wait.json')
 assert.deepEqual(rows.map(r=>r.seed),worlds.map(r=>r.seed))
 const items=rows.flatMap(r=>r.items)
 assert.equal(items.length,9)
 for(const a of items){
  assert(!a.go.looked&&a.wait.looked>0&&a.wait.looked<=16)
  assert(a.probability<.25&&a.fixed<.25)
 }
 for(const k of ['go','wait'])for(const j of ['bumps','improved','ended','alive','looked','clear']){
  console.log(k,j,items.reduce((s,r)=>s+(j==='clear'?+(r[k].peak>=64):+r[k][j]),0))
 }
 if(dir)fs.writeFileSync('field-wait.json',JSON.stringify(rows,null,1)+'\n')
}
