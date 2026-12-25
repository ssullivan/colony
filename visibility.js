'use strict'
// A private forecast on ordinary awake strokes. Compare the current
// visibility class alone with the same class plus its four-stroke change.
const Visibility=(()=>{
 const brain=()=>typeof module==='undefined'?FieldBrain:require('./field-brain')
 const horizon=16,enabled=m=>['school','novice','level','slowSchool','field','fieldFixed'].includes(m)
 const initial=()=>({past:[],yes:Array(12).fill(0),total:Array(12).fill(0),since:17})
 function predict(s,range,signals){
  const bin=Math.min(16,Math.floor(range/4))
  const prev=s?.past.at(-4)?.bin??bin
  const level=bin<6?0:bin<9?1:2
  const trend=Math.sign(bin-prev)
  const key=4+level*3+trend
  const mean=i=>((s?.yes[i]??0)+1)/((s?.total[i]??0)+2)
  const q={bin,level,key,trend,pooled:mean(level),forecast:mean(key)}
  if(signals){
   const f=brain()
   q.field=f.predict(f.input(bin,...signals),s)
   q.forecast=q.field.forecast
  }
  return q
 }
 function commit(m,observation,sys,frozen){
  if(!observation){
   if(m.visibility){m.visibility.past.length=0;m.visibility.since=horizon+1}
   return
  }
  const s=m.visibility??=initial()
  s.since=observation.bin>=16?0:Math.min(horizon+1,s.since+1)
  if(s.past.length===horizon){
   const old=s.past.shift()
   if(old.bin<=12){
    const hit=+(s.since<horizon)
    sys.scored++;sys.clearings+=hit
    sys.trendError+=Math.round(10000*(hit-old.forecast)**2)
    sys.levelError+=Math.round(10000*(hit-old.pooled)**2)
    if(!frozen&&old.field)brain().learn(s,old.field,hit)
    if(!frozen)for(const i of [old.level,old.key]){
     s.total[i]++;s.yes[i]+=hit
    }
   }
  }
  s.past.push(observation)
 }
 return {enabled,predict,commit,horizon,initial}
})()
if(typeof module!=='undefined')module.exports=Visibility
