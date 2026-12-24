'use strict'
// Replay exactly the learned, single-taste policy. An observer records a
// second, noisy sample on a copy only where a one-level change could
// switch the decision. Score nutritional outcomes after both choices.
const assert=require('node:assert/strict'),M=require('./tasting')
const {seeds,run}=require('./tasting-study.cjs')
const take=seeds.slice(0,6)
function probe(seed){
 const {contact}=M
 const bins=Array.from({length:5},()=>({n:0,harm:0,spit:0,harmSpit:0}))
 const s={seed,bins,n:0,again:0,changed:0,saved:0,lost:0,single:0,double:0,reflex:0}
 M.contact=(p,c,a)=>{
  const f=p.food[a.meal]
  contact(p,c,a)
  if(c.gen!==0||!M.ordinary(f)||a.sample==null&&a.meal>=0)return
  const {b,spit,prior,hunger,score,threshold,reflex}=c.mouth.log[0]
  const d=i=>M.decide(prior,hunger,c.mouth.bins,i)
  const again=(b>0&&d(b-1).spit!==spit)||(b<4&&d(b+1).spit!==spit)
  let reject=spit
  if(again){
   s.again++
   // Replicate the receptor on a disposable mouth with the next
   // noise draw. Do not advance the actual fish or change its log.
   const clone={e:c.e,age:c.age,body:c.body,mouth:{state:c.mouth.state,bins:c.mouth.bins,log:[],recent:[]}}
   contact({...p,tasting:{...p.tasting},food:[{kind:f.kind,film:f.film,site:0}]},clone,{meal:0,mouthPrior:prior})
   reject=(clone.mouth.log[0].score+score)/2<threshold
  }
  // Only the observer has access to this endpoint.
  const v=f.payload
  assert(Number.isFinite(v))
  const row=bins[b]
  row.n++;row.harm+=+(v<0);row.spit+=+spit;row.harmSpit+=+(spit&&v<0)
  s.n++
  if(spit!==reject){
   s.changed++
   if(reject===(v<0))s.saved++
   else s.lost++
  }
  s.single+=(spit?0:v)-M.fee
  s.reflex+=(reflex?0:v)-M.fee
  s.double+=(reject?0:v)-M.fee*(again?2:1)
 }
 try{s.replay=run(seed,'learn')}finally{M.contact=contact}
 assert.equal(s.replay.samples,s.n)
 return s
}
if(process.argv[2])console.log(JSON.stringify(probe(process.argv[2])))
else{
 const launch=require('node:util').promisify(require('node:child_process').execFile)
 const rows=[]
 let next=0
 async function worker(){
  while(next<take.length){
   const i=next++
   rows[i]=JSON.parse((await launch(process.execPath,[__filename,take[i]])).stdout)
   console.error(take[i],rows[i].n,rows[i].again,rows[i].changed)
  }
 }
 Promise.all([worker(),worker()]).then(()=>console.log(JSON.stringify(rows)))
}
