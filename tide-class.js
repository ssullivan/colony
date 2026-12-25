'use strict'
const TideClass=(()=>{
 const [T,F,S,V]=typeof module==='undefined'?[WayfindingTrial,ForkTrial,TideSchool,Visibility]:
  ['wayfinding-trial','fork-trial','tide-school','visibility'].map(k=>require('./'+k))
 function student(data,mode){
  if(mode==='novice'||mode==='roam'||mode==='inspect')return V.initial()
  return S.train(mode==='slowSchool'?data.slowTraining:data.training)
 }
 function swim(pool,c,mode,data,config={}){
  const {side=-1,size=0,record=false,index=0,water='clearing'}=config
  const forms=F.layout(side,size),sequence=data.test[index][water]
  let forecast,blocked,waiting
  const course={forms,plane:301,classroom:true,
   survey(p,fish){
    if(!V.enabled(mode))return
    const m=fish.imagine
    m.visibility=structuredClone(config.student??student(data,mode))
    for(const r of sequence.warmup)V.commit(m,V.predict(m.visibility,r),null,false)
   },
   sight:t=>sequence.sight[t],
   after(a,t){
    if(t)return
    blocked=!!a.journey?.blocked
    waiting=!!a.look?.age
    forecast=mode==='level'?a.visibility?.pooled:a.visibility?.forecast
   }}
  const run=T.swim(pool,c,mode,{...config,course,limit:sequence.sight.length})
  return {...run,mode,forecast,waiting,firstBlocked:blocked,correct:run.entry===-side,...(record?{side,forms,sequence}:{})}
 }
 return {student,swim}
})()
if(typeof module!=='undefined')module.exports=TideClass
