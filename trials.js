'use strict'

// Paired trials replay identical targets for each copy of the same brain.
// Training trajectories and evaluation trajectories use disjoint bearings.
const Trials=(()=>{
 const api=typeof module==='undefined'?{decide,move,remember,cognition,plastic}:{
  ...require('./pond.js'),plastic:require('./plasticity.js'),cognition:require('./cognition.js')
 }
 const modes=[
  ['Inherited',{}],['Attention',{attention:true}],['Reward',{reinforce:true}],
  ['Forecast',{forecast:true}],['Combined',{attention:true,forecast:true,reinforce:true}]
 ]
 function run(brain,mode,{training=6,count=12,clutter=1,flow=0,moving=false,trace=false,tracking=true,deep=null,lesion=null}={}){
  const scene={food:[],cells:[],tracking,...mode}
  const c={brain,deep,lesion,g:moving?[.28,.6,.25]:[.5,.5,.5],e:59}
  let hits=0,ticks=0
  const paths=[]
  for(let i=-training;i<count;i++){
   Object.assign(c,{x:480,y:360,a:0,track:null,gated:null,pending:null,memory:[0,0,0,0,0]})
   scene.food=[]
   const phase=i<0?(i+.125)/6:(i+.5)/count
   for(let j=0;j<clutter;j++){
    const a=2*Math.PI*phase+j*2.4
    const range=(i<0?53:56)+9*j
    scene.food.push({x:c.x+range*Math.cos(a),y:c.y+range*Math.sin(a),a,range})
   }
   const path=trace&&i>=0?{points:[],targets:scene.food,orbit:[],hit:false}:null
   for(let t=0;t<60;t++){
    scene.t=(i+training)*60+t
    scene.training=i<0
    if(moving){
     for(const f of scene.food){
      const angle=f.a+(i%2===0?1:-1)*.028*t
      f.x=480+f.range*Math.cos(angle)
      f.y=360+f.range*Math.sin(angle)
     }
    }
    if(path&&moving)path.orbit.push([scene.food[0].x,scene.food[0].y])
    const {x,y,a}=c
    const action=api.decide(scene,c)
    if(path)path.points.push([x,y])
    if(i>=0)ticks++
    if(action.meal>=0){
     if(i<0&&deep){
      api.plastic.finish(c,action)
     }
     if(i>=0)hits++
     if(path)path.hit=true
     break
    }
    api.remember(c,action)
    api.move(c,action)
    c.y+=flow
    if(i<0&&(mode.forecast||mode.reinforce)){
     api.cognition.learn(scene,c,action,x,y,a,960,720)
     if(deep){
      action.gain=-.2
      api.plastic.feedback(scene,c,action,t===59)
     }
    }
    else if(mode.forecast)api.cognition.advanceTrack(c,action,c.x-x,c.y-y)
   }
   if(path)paths.push(path)
  }
  return {hits,ticks,paths,updates:c.experience?.updates||0}
 }
 return {run,modes}
})()
if(typeof module!=='undefined')module.exports=Trials
