'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {labels,seeds,ticks}=require('./record.cjs')
const {policies,clip,model}=require('./model.cjs')
const zeros=()=>labels.map(()=>0)
const borrow=.25
function replay(fish,kind,scores){
 const learner=model(kind,fish.wires),queue=[],predictions=[]
 // Deliberately give the new learner a one-tick margin. Its correction
 // never sees any labels settling at or after the prediction tick.
 for(const f of fish.frames){
  for(let i=0;i<queue.length;){
   const {code,e}=queue[i]
   if(e.end>=f.t){i++;continue}
   e.y.forEach((v,j)=>learner.update(code,e.head+j,v-e.base[j]))
   queue.splice(i,1)
  }
  const code=learner.code(f)
  for(const e of f.events){
   const adjusted=e.base.map((b,j)=>clip(b+learner.read(code,e.head+j)))
   // Only the 24-tick danger-after-call output borrows from another
   // output. Both heads keep training independently on their own labels.
   const shared=e.head===4?clip(e.base[1]+(1-borrow)*learner.read(code,5)+borrow*learner.read(code,0)):null
   const shrunk=e.head===4?clip(e.base[1]+(1-borrow)*learner.read(code,5)):null
   if(!scores)predictions.push({t:f.t,adjusted,shared,shrunk})
   if(!e.y)continue
   if(scores){
    e.y.forEach((v,j)=>{scores.loss[e.head+j]+=(v-adjusted[j])**2})
    if(e.head===4){
     scores.borrowed+=(e.y[1]-shared)**2
     scores.shrunk+=(e.y[1]-shrunk)**2
    }
   }
   queue.push({code,e})
  }
 }
 return predictions
}
function summarize(data){
 const {seed,rows}=data
 assert.equal(rows.length,93)
 assert.equal(data.ticks,ticks)
 const result={seed,frames:0,issued:[0,0],n:zeros(),sum:zeros(),arms:{}}
 for(const f of rows.flatMap(r=>r.frames)){
  result.frames++
  for(const e of f.events){
   result.issued[+!!e.head]++
   if(e.y){
    assert.equal(e.end-f.t,e.head===0?8:24)
    assert.equal(e.y.length,e.base.length)
    e.y.forEach((v,j)=>{
     const k=j+e.head
     assert(Number.isFinite(v)&&v>=0&&v<=1)
     assert(Number.isFinite(e.base[j])&&e.base[j]>=0&&e.base[j]<=1)
     result.n[k]++;result.sum[k]+=v
    })
   }
  }
 }
 for(const policy of policies){
  const score=result.arms[policy]={loss:zeros(),borrowed:0,shrunk:0}
  for(const fish of rows)replay(fish,policy,score)
  assert(score.loss.every(Number.isFinite)&&Number.isFinite(score.borrowed)&&Number.isFinite(score.shrunk))
 }
 return result
}
if(require.main===module){
 const dir=process.argv[2]
 if(!dir)throw Error('Supply the directory created by record.cjs')
 const data=seeds.map(seed=>{
  const row=summarize(JSON.parse(fs.readFileSync(path.join(dir,seed+'.json'),'utf8')))
  assert.equal(row.seed,seed)
  console.error(row.seed,row.n.join(' '))
  return row
 })
 console.log(JSON.stringify(data,null,1))
}
module.exports={summarize,replay}
