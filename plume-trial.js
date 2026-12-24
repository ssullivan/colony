'use strict'

// Observer-only challenge. Keep algae, detritus and flow fixed in each
// copied basin while the dissolved compounds mix and respond to a bloom.
const PlumeTrial=(()=>{
 const P=typeof module==='undefined'?Plumes:require('./plumes')
 const D=typeof module==='undefined'?Digestion:require('./digestion')
 const B=typeof module==='undefined'?Body:require('./body')
 const R=typeof module==='undefined'?Regions:require('./regions')
 const times=[0,8,16,24,32,48,64,96,128]
 function tank(p,site,state,z){
  const q={...p,regions:structuredClone(p.regions),cells:[],plumes:null}
  q.regions[site].state=state
  P.enable({basins:[q]})
  const [,x,y]=R.sites[site]
  const sample=()=>P.sample(q,{x,y,z})
  const water=[sample()]
  const value=[1,2].map(kind=>R.nutrition(q,site,kind))
  q.regions[site].state=1-state
  for(let i=1;i<=128;i++){
   q.t++
   if(i%8===0){P.tick(q);water.push(sample())}
  }
  return {water,value}
 }
 function prepare(w,z=45,site=5){
  return {z,train:[0,1].map(s=>tank(w.basins[0],0,s,z)),
   test:[0,1].map(s=>tank(w.basins[1],site,s,z))}
 }
 function run(animal,env,first=0){
  const p={memory:true,reinforce:true,context:true,plumes:{mode:'recall'},
   digestion:{mode:'trace',bites:0,aversive:0,lag:0,meals:0,absorbed:0,tagged:0,overlap:0,matched:0,ambiguous:0}}
  const c=structuredClone({body:animal.body,gut:animal.gut,palate:animal.palate,nose:animal.nose,strategy:animal.strategy})
  Object.assign(c,{x:230,y:215,z:env.z,e:80})
  c.body.pressure=B.pressure(c.z)
  Object.assign(c.gut,{packets:[],full:0,nausea:0,relief:0})
  D.empty(c.palate)
  c.nose.level.fill(0);c.nose.sense.fill(0)
  // Two pairs per bloom. Counterbalance flavor order within each block.
  for(const state of [first,1-first]){
   const {water,value}=env.train[state]
   for(let t=0;t<352;t++){
    P.inhale(c.nose,water[0]);D.tick(p,c)
    if(t===32||t===58||t===192||t===218){
     const i=+(t===58||t===192)
     D.swallow(p,c,{shear:{choice:null}},1+i,value[i])
    }
   }
  }
  const plain={...p,plumes:{mode:'sense'}},guard={...p,plumes:{mode:'cautious'}}
  const difference=(q,o)=>D.estimate(q,o,1)-D.estimate(q,o,2)
  // Present both possible bloom changes to separate copies. Settle
  // receptors in the old water before the switch. No further meals.
  return env.test.map(({water},old)=>{
   const d=structuredClone(c)
   for(let t=0;t<48;t++)P.inhale(d.nose,water[0])
   const curve=[]
   for(let t=0;t<=128;t++){
    if(t){
     P.inhale(d.nose,water[Math.floor(t/8)])
     D.tick(p,d)
    }
    if(times.includes(t))curve.push({t,full:difference(p,d),guard:difference(guard,d),plain:difference(plain,d),sense:d.nose.sense.slice()})
   }
   const [a,b]=env.test[1-old].value
   return {old,better:a>b?1:2,curve}
  })
 }
 return {prepare,run,times}
})()
if(typeof module!=='undefined')module.exports=PlumeTrial
