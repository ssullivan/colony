'use strict'
// Conditioning and transfer. The donor digests meals in isolation. The
// recipient receives only its six learned estimates, never its palate.
const assert=require('node:assert/strict'),fs=require('node:fs')
const P=require('./pond'),I=require('./integrated'),D=require('./digestion')
const L=require('./pleasure'),C=require('./cognition'),{setup}=require('./longevity-study.cjs')
const {paired}=require('./silver-report.cjs')
const modes=['trained','swapped','erased','sated','satedBlank']
function condition(p,original){
 const c=structuredClone(original)
 c.body.hunger=.85
 for(let j=0;j<4;j++){
  const n=c.pleasure.meals
  D.swallow(p,c,{shear:{}},1,24)
  assert.equal(n,c.pleasure.meals)
  for(let t=0;t<160;t++){L.tick(p,c);D.tick(p,c)}
  assert.equal(c.pleasure.meals,n+1)
 }
 assert(c.pleasure.expected[1]>.3&&c.pleasure.expected[2]===0)
 return c.pleasure.expected
}
function swim(arena,original,weights,mode,side,extra){
 const c=structuredClone(original)
 const p={...arena,cells:[c],training:false,currents:false}
 const hungry=!mode.startsWith('sated')
 c.body.hunger=hungry?.85:.05
 c.e=118*(1-c.body.hunger)
 Object.assign(c,{x:100,y:100,a:0,z:32,vz:0})
 P.calibrate(c)
 if(mode!=='erased'&&mode!=='satedBlank')c.pleasure.expected=weights.slice()
 if(mode==='swapped'){
  c.pleasure.expected=weights.slice()
  c.pleasure.expected[2]=weights[1];c.pleasure.expected[1]=0
 }
 // Position and array order stay identical across all five arms.
 p.food=[-1,1].map(sign=>({x:124+(sign===side?extra:0),y:100+16*sign,z:32,kind:sign===side?1:2}))
 let attention=null,turn=null
 for(let t=0;t<30;t++){
  const a=P.decide(p,c)
  if(!t){
   if(a.targets.length<2)return null
   attention=a.targets.find(o=>o.y*side>0).weight
   turn=a.turn*side
  }
  if(a.meal>=0)return {attention,turn,contact:p.food[a.meal].kind===1?'amber':'pearl'}
  I.commit(p,c,a);P.remember(c,a)
  const {x,y,a:heading}=c
  P.move(c,a,p)
  C.learn(p,c,a,x,y,heading,960,720)
  p.t++;c.age++
 }
 return {attention,turn,contact:'neither'}
}
function run(i,extra){
 const seed='sweetwater-'+i,w=L.enable(setup(seed,'long')),p=w.basins[0]
 const trials=[]
 for(const c of p.cells.filter(c=>!c.hunter).slice(0,16)){
  const weights=condition(p,c)
  const pair=[-1,1].map(side=>Object.fromEntries(modes.map(k=>[k,swim(p,c,weights,k,side,extra)])))
  if(pair.some(row=>!row.erased))continue
  for(const [j,row] of pair.entries())trials.push({id:c.id,side:j?1:-1,...row})
 }
 return {seed,extra,trials}
}
function report(data){
 const sum=xs=>xs.reduce((a,b)=>a+b,0)
 const mean=xs=>sum(xs)/xs.length
 const all=data.flatMap(r=>r.trials)
 assert.equal(data.length,12)
 for(const [i,r] of data.entries()){
  assert.equal(r.seed,'sweetwater-'+i)
  assert(r.trials.length>0&&r.trials.length%2===0)
  for(const row of r.trials)for(const m of modes){
   assert(row[m].attention>=0&&row[m].attention<=1)
   assert(Number.isFinite(row[m].turn))
  }
 }
 console.log(all.length,'starts')
 for(const m of modes)console.log(m,{attention:mean(all.map(r=>r[m].attention)),turn:mean(all.map(r=>r[m].turn)),
  ...Object.fromEntries(['amber','pearl','neither'].map(k=>[k,all.filter(r=>r[m].contact===k).length]))})
 for(const [a,b] of [['trained','erased'],['trained','swapped'],['sated','satedBlank']]){
  const rate=m=>data.map(r=>mean(r.trials.map(o=>+(o[m].contact==='amber'))))
  console.log(a+' minus '+b,paired(rate(a),rate(b)))
 }
}
if(require.main===module){
 const rows=process.argv[2]==='--run'?[0,3].map(extra=>Array.from({length:12},(_,i)=>run(i,extra))):require('./pleasure-results.json')
 for(const results of rows){
  console.log('Extra horizontal distance',results[0].extra)
  report(results)
 }
 if(process.argv[2]==='--run')fs.writeFileSync('pleasure-results.json',JSON.stringify(rows)+'\n')
}
module.exports={condition,swim,run,report}
