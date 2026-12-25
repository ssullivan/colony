'use strict'
// Post-study diagnostic. How much forecasting survives a full window
// of murk? Compare with a table of recent clearing counts fitted only on
// training sequences, conditioned on the same current range bin.
const fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict')
const B=require('./field-brain'),{paired}=require('./silver-report.cjs')
const models=['fixed','frequency','murk','current']
function score(){
 const data=JSON.parse(zlib.gunzipSync(fs.readFileSync('field-v79.json.gz')))
 const table=new Map()
 function visit(sea,training){
  const row={seed:sea.seed}
  for(const k of ['all','dim'])row[k]={n:0,hits:0,alerts:0,correct:0,...Object.fromEntries(models.map(m=>[m,0]))}
  for(const {rows} of sea.traces){
   const state={past:[]}
   for(let i=0;i+16<rows.length;i++){
    const [bin,l,c,d]=rows[i],x=B.input(bin,l,c,d)
    if(!training)state.past[0]={field:B.predict(x,state)}
    if(bin>12)continue
    const prior=rows.slice(Math.max(0,i-16),i).filter(r=>r[0]===16).length
    const key=bin*5+Math.ceil(prior/4)
    const hit=+rows.slice(i+1,i+17).some(r=>r[0]===16)
    const s=table.get(key)??{n:0,hits:0}
    if(training){s.n++;s.hits+=hit;table.set(key,s);continue}
    const ps={fixed:state.past[0].field.base,frequency:(s.hits+1)/(s.n+2),current:B.current(x),murk:0}
    for(const r of i>=16&&!prior?[row.all,row.dim]:[row.all]){
     r.n++;r.hits+=hit
     if(ps.fixed>=.25){r.alerts++;r.correct+=hit}
     for(const k of models)r[k]+=(ps[k]-hit)**2
    }
   }
  }
  return row
 }
 for(const sea of data.training)visit(sea,true)
 return data.test.map(s=>visit(s,false))
}
const rows=process.argv.includes('--run')?score():require('./field-depth.json')
const original=require('./field-study.json')
rows.forEach((r,i)=>{
 assert.equal(r.seed,original[i].seed);assert.equal(r.all.n,original[i].fixed.n)
 assert(Math.abs(r.all.fixed-original[i].fixed.loss)<1e-7)
 assert(r.dim.n>0&&r.dim.n<=r.all.n&&r.dim.hits<=r.all.hits)
})
for(const key of ['all','dim']){
 const group=rows.map(r=>r[key]),loss=m=>group.map(r=>r[m]/r.n)
 for(const k of ['n','hits','alerts','correct'])console.log(key,k,group.reduce((s,r)=>s+r[k],0))
 for(const m of models)console.log(key,m,loss(m).reduce((s,v)=>s+v)/12,paired(loss('fixed'),loss(m)))
}
if(process.argv.includes('--run'))fs.writeFileSync('field-depth.json',JSON.stringify(rows,null,1)+'\n')
