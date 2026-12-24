'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const {modes,seeds}=require('./nest-study.cjs'),{paired}=require('./silver-report.cjs')
const {bout}=require('./nest-practice')
const N=require('./nests')
function controls(){
 const results={}
 for(const mode of modes){
  const scores=results[mode]=[]
  for(const need of [2,3,4]){
   const totals=[0,0,0]
   for(let i=0;i<32;i++){
    const a=i*2.39996
    const lesson=bout(need,mode,1,0,a,false)
    assert(lesson.secure)
    for(const [k,v] of [.6,1,1.45].entries()){
     const test=bout(need,mode,v,lesson.bias,a+.4,false)
     totals[k]+=+(test.first===need)
     assert(test.secure)
    }
   }
   scores.push(totals)
  }
 }
 // A matched pair starts and ends at identical times. Only the
 // intermediate placement differs. Test the decision without feedback.
 for(const mode of modes){
  const prior=bout(3,mode).bias
  const decide=times=>{
   const m=N.mind()
   m.inhibit=prior
   for(const t of times)N.pulse(m,mode,t)
   return N.brace(m,N.pulse(m,mode,100))
  }
  assert.equal(decide([10])!==decide([10,51]),mode==='pulse')
 }
 for(const series of results.pulse)assert.deepEqual(series,[32,32,32])
 console.log('Exact first braces per 32 orientations at slow, ordinary and fast speeds',results)
 return results
}
const sum=a=>a.reduce((n,x)=>n+x,0)
function report(){
 const dir=process.argv[2]
 const data=dir?Object.fromEntries(modes.map((mode,j)=>[mode,seeds.map((_,i)=>
  JSON.parse(fs.readFileSync(dir+'/'+i+'-'+j+'.json')))])):require('./nest-results.json')
 const measure=(mode,key)=>data[mode].map(r=>r[key]??sum(r.basins.map(b=>b[key])))
 const keys=['builders','repeat','lifts','placed','skips','attempts','finished','spills','carried','alive','adults']
 for(const mode of modes){
  const rows=data[mode]
  assert.equal(rows.length,12)
  for(const [i,r] of rows.entries()){
   assert.equal(r.seed,seeds[i])
   assert.equal(r.mode,mode)
   assert(r.error.length===3&&r.error.every(e=>e>=0&&e<1e-5))
   assert(r.repeat<=r.builders&&r.alive<=93&&r.basins.length===3)
   for(const [j,b] of r.basins.entries()){
    assert.equal(b.mode,mode)
    assert.equal(b.need,data.pulse[i].basins[j].need)
    assert.equal(b.sites,data.pulse[i].basins[j].sites)
    assert.equal(b.placed,b.attempts+b.skips)
    assert.equal(b.lifts,b.drops+b.carried)
    assert(b.finished<=b.attempts&&b.placed+b.spills<=b.drops)
   }
  }
  console.log(mode,Object.fromEntries(keys.map(k=>[k,sum(measure(mode,k))])),Math.max(...rows.flatMap(r=>r.error)))
  if(mode!=='pulse')for(const key of ['attempts','finished','alive','adults'])console.log('pulse minus '+mode,key,paired(measure('pulse',key),measure(mode,key)))
 }
 controls()
 if(dir)fs.writeFileSync('nest-results.json',JSON.stringify(data)+'\n')
}
if(require.main===module)report()
module.exports={controls}
