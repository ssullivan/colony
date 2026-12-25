'use strict'
const {read,seeds}=require('./field-record.cjs'),{paired}=require('./silver-report.cjs')
const assert=require('node:assert/strict'),fs=require('node:fs'),zlib=require('node:zlib')
const V=require('./visibility'),B=require('./field-brain'),params=require('./field-weights')
const models=['fixed','adaptive','reset','erased','current','school','rate','murk']
const rate=params.clearings/params.samples
const blank=()=>({n:0,hits:0,loss:0,positive:0,negative:0,alerts:0,detected:0})
function add(s,p,y){
 assert(p>=0&&p<=1)
 s.n++;s.hits+=y;s.loss+=(p-y)**2
 if(y)s.positive+=p
 else s.negative+=p
 if(p>=.25){s.alerts++;s.detected+=y}
}
function score(sea){
 const totals=Object.fromEntries(models.map(k=>[k,blank()]))
 const students=new Map()
 for(const {id,at,rows} of sea.traces){
  const m=students.get(id)??{}
  assert(!m.end||m.end<at)
  m.end=at+rows.length-1
  students.set(id,m)
  V.commit(m,null)
  const stats={scored:0,clearings:0,trendError:0,levelError:0}
  for(let i=0;i<rows.length;i++){
   const [bin,l,c,d,school]=rows[i]
   const view=V.predict(m.visibility,bin*4,[l,c,d])
   if(bin<=12&&i+16<rows.length){
    const input=B.input(bin,l,c,d)
    const out={adaptive:view.forecast,fixed:view.field.base,
     reset:B.predict(input).base,erased:B.predict(input,{past:[],personal:m.visibility?.personal}).forecast,
     current:B.current(input),school:school/10000,rate,murk:0}
    const hit=+rows.slice(i+1,i+17).some(v=>v[0]===16)
    for(const k of models)add(totals[k],out[k],hit)
   }
   V.commit(m,view,stats,false)
  }
 }
 return {seed:sea.seed,...totals}
}
function examples(seas){
 // Illustrative replays include positive and negative outcomes. Do not
 // select these episodes for training or use them to compute aggregate scores.
 const out=[]
 for(const [i,sea] of seas.entries()){
  const want=i%2===0
  let best=null
  for(const {id,at,rows} of sea.traces){
   if(rows.length<86)continue
   const m={},stats={scored:0,clearings:0,trendError:0,levelError:0}
   for(let t=0;t<Math.min(220,rows.length-16);t++){
    const [b,l,c,d]=rows[t],v=V.predict(m.visibility,4*b,[l,c,d])
    V.commit(m,v,stats,false)
    if(t<38||b>12)continue
    if(i<2&&rows.slice(t-16,t).some(r=>r[0]===16))continue
    const clear=rows.slice(t+1,t+17).some(r=>r[0]===16)
    if(clear!==want)continue
    const value=i%4<2?v.field.base:1-v.field.base
    if(!best||value>best.value)best={value,seed:sea.seed,id,at,t,rows:rows.slice(0,t+17).map(r=>r.slice(0,4))}
   }
  }
  assert(best)
  delete best.value;out.push(best)
 }
 return out
}
function archive(dir){
 const seas=seeds.map((_,i)=>read(dir,i))
 const raw={version:79,columns:['sight4','light64','contrast64','pressure64','v78probability10000'],
  training:seas.slice(0,12),test:seas.slice(12)}
 fs.writeFileSync('field-v79.json.gz',zlib.gzipSync(JSON.stringify(raw),{level:9}))
 return raw
}
function report(rows){
 assert.deepEqual(rows.map(r=>r.seed),seeds.slice(12))
 const scores=k=>rows.map(r=>r[k].loss/r[k].n)
 for(const k of models){
  const sums=blank()
  for(const r of rows){
   const s=r[k]
   assert.equal(s.n,r.adaptive.n);assert.equal(s.hits,r.adaptive.hits)
   assert(s.n>s.hits&&s.hits>0&&s.detected<=s.alerts&&s.detected<=s.hits)
   for(const key in sums)sums[key]+=s[key]
  }
  const s=sums
  console.log(k,'Brier',scores(k).reduce((a,b)=>a+b)/12,'paired',paired(scores('fixed'),scores(k)),
   'p(clear)',s.positive/s.hits,'p(murk)',s.negative/(s.n-s.hits),'alerts',s.alerts,'correct',s.detected,'hits',s.hits,'n',s.n)
 }
}
if(require.main===module){
 const dir=process.argv[2]
 if(dir){
  const data=dir==='--replay'?JSON.parse(zlib.gunzipSync(fs.readFileSync('field-v79.json.gz'))):archive(dir)
  const rows=data.test.map(score)
  report(rows)
  const cases=examples(data.test)
  if(dir==='--replay'){
   assert.deepEqual(rows,require('./field-study.json'));assert.deepEqual(cases,require('./field-examples'))
  }else{
   fs.writeFileSync('field-study.json',JSON.stringify(rows,null,1)+'\n')
   fs.writeFileSync('field-examples.js',"'use strict'\nconst FieldExamples="+JSON.stringify(cases)+"\nif(typeof module!=='undefined')module.exports=FieldExamples\n")
  }
 }else report(require('./field-study.json'))
}
