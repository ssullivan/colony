'use strict'
const G=require('./grazing-trial'),T=require('./wayfinding-trial'),F=require('./fork-trial')
const assert=require('node:assert/strict'),fs=require('node:fs'),{paired}=require('./silver-report.cjs')
const transfer=process.argv.includes('--transfer'),file=transfer?'fork-transfer.json':'fork-study.json'
const modes=transfer?['solid','solidForget','solidSwap','solidNow','chart','chartGap','gap']:['chart','forget','swap','chartNow','chartGap','gap','plan']
const seeds=Array.from({length:12},(_,i)=>(transfer?'narrows-':'blind-fork-')+i)
function run(seed,index){
 let state=(9938891+index*391)>>>0
 const draw=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)

 const pool=G.pool(seed)
 const results=Object.fromEntries(modes.map(mode=>[mode,{entered:0,correct:0,arrivals:0,clean:0,contacts:0,ticks:0}]))
 for(const c of pool.cells){
  const practice=T.practice(pool,c)
  const angle=transfer ? .04+.24*draw() : .12
  const widths=transfer?[-6+5*draw(),1+5*draw()]:[-3,4]
  const shift=transfer?Math.floor(8*draw())-1:0
  for(const side of [-1,1])for(const heading of [-angle,angle])for(const size of widths){
   for(const mode of modes){
    const s=results[mode],r=F.swim(pool,c,mode,{practice,side,heading,size,shift,plane:transfer?301:307})
    s.entered+=+!!r.entry;s.correct+=+r.correct
    s.arrivals+=+r.arrived;s.clean+=+(r.arrived&&!r.bumps)
    s.contacts+=r.bumps;s.ticks+=r.ticks
   }
  }
 }
 return {seed,...results}
}
const rows=process.argv.includes('--run')?seeds.map(run):require('./'+file)
assert.deepEqual(rows.map(r=>r.seed),seeds)
for(const mode of modes){
 for(const r of rows){
  const s=r[mode]
  assert(s.entered<=64&&s.correct<=s.entered&&s.clean<=s.arrivals&&s.arrivals<=s.entered)
  assert(s.ticks<=64*115)
 }
 for(const k of ['correct','arrivals','clean','contacts','ticks','entered']){
  const a=rows.map(r=>r[mode][k])
  assert(a.every(v=>Number.isInteger(v)&&v>=0))
  console.log(mode,k,a.reduce((a,b)=>a+b,0),paired(rows.map(r=>r[modes[0]][k]),a))
 }
}
if(process.argv.includes('--run'))fs.writeFileSync(file,JSON.stringify(rows,null,1)+'\n')
