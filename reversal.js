'use strict'

// Common garden. Reset body and motor state for every swim, carry only
// taste estimates across swims. The forecaster knows the standard body.
const Reversal=(()=>{
 const sim=typeof module==='undefined'?{decide,move,remember}:require('./pond.js')
 const diet=typeof module==='undefined'?Changing:require('./changing.js')
 const labels=['Current genome','Lineage founder','Founder rule','No taste memory']
 // Count swims through the second consecutive safe meal. A phase
 // ending without a pair is recorded explicitly as a failed recovery.
 function recoveries(rounds,period){
  const times=[]
  for(let start=period;start<rounds.length;start+=period){
   let time=null
   for(let j=1;j<period;j++){
    if(rounds[start+j].gain>0&&rounds[start+j-1].gain>0){
     time=j+1;break
    }
   }
   times.push(time)
  }
  return times
 }
 function run(subject,{period=8,mirror=false,forget=false,trace=false}={}){
  const c={id:1,brain:subject.brain,deep:subject.deep,rule:subject.rule,
   e:59,g:[.5,.5,.5],experience:{values:[],visits:[],motion:{speed:2.75,turn:.245,u:0,v:0,steps:6}}}
  const s={cells:[],regime:'diet',reinforce:true,attention:true,forecast:true,
   training:false,tracking:false,weather:{diet:true,light:1}}
  const rounds=[]
  let wins=0,net=0,after=0
  for(let i=0;i<24;i++){
   const phase=Math.floor(i/period)
   const good=1+(phase%2)
   s.weather.values=good===1?[22,38,-6]:[22,-6,38]
   // Swap colors independently of their value. Test copies see identical
   // bearings and never observe the phase or clock as an input.
   const left=1+Number((0x695a96>>i&1)!==Number(mirror))
   const angle=.61+.06*(i%4)
   const offset=.13*Math.sin(i*2.4)
   s.food=[left,3-left].map((kind,j)=>{
    const a=offset+(j?angle:-angle),r=47+((i+j*3)%5)
    return {kind,x:480+r*Math.cos(a),y:360+r*Math.sin(a)}
   })
   Object.assign(c,{x:480,y:360,a:0,gated:null,memory:[0,0,0,0,0]})
   if(forget)c.tastes=null
   const result={good,kind:0,gain:0,phase}
   if(trace)Object.assign(result,{points:[],food:s.food,prior:[1,2].map(kind=>diet.taste(c,{kind},i*60))})
   for(let j=0;j<60;j++){
    s.t=i*60+j
    const a=sim.decide(s,c)
    if(trace)result.points.push([c.x,c.y])
    if(a.meal>=0){
     const food=s.food[a.meal]
     result.kind=food.kind
     result.gain=diet.eat(s,c,food)
     net+=result.gain
     if(result.kind===good){
      wins++
      if(phase>0)after++
     }
     break
    }
    sim.remember(c,a)
    sim.move(c,a)
   }
   rounds.push(result)
  }
  return {rounds,wins,net,after,recovery:recoveries(rounds,period)}
 }
 function compare(subject,root,settings={}){
  const options={...settings,trace:true}
  return [run(subject,options),run(root,options),
   run({...subject,rule:root.rule},options),run(subject,{...options,forget:true})]
 }
 return {run,compare,labels,recoveries}
})()
if(typeof module!=='undefined')module.exports=Reversal
