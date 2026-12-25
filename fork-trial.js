'use strict'
// The fish sees only a short-lived survey and its subsequent close views.
// The exit sign, scenery and scoring plane stay in this observer.
const ForkTrial=(()=>{
 const [T,W,M]=typeof module==='undefined'?[WayfindingTrial,Wayfinding,ReefMap]:
  [require('./wayfinding-trial'),require('./wayfinding'),require('./reef-map')]
 const terrain=typeof module==='undefined'?Relief:require('./relief')
 const layout=(side,size)=>terrain.fork(333,350,side,size)
 function swim(pool,c,mode='solid',config={}){
  const {side=-1,size=0,delay=6,range=28,record=false}=config
  const scene=sign=>layout(sign,size).map(([x,y,...r])=>[x+(config.shift??0),y,...r])
  const forms=scene(side)
  function survey(p,fish){
   const view=W.sense(p,fish,80)
   let source=view
   if(mode==='swap'||mode==='solidSwap'){
    const other={...p,ledges:{...p.ledges,relief:{forms:scene(-side)}}}
    source=W.sense(other,fish,80)
   }
   if(['chart','swap','chartGap','solid','solidSwap'].includes(mode)){
    let trace=M.merge([],source,80,fish.body.pressure)
    for(let k=0;k<delay;k++)trace=M.advance(trace,0,0,0)
    fish.imagine.reefMap=trace
   }
   return view
  }
  const course={forms,range,survey,plane:config.plane??301}
  const policy={swap:'chart',forget:'chart',solidSwap:'solid',solidForget:'solid'}[mode]??mode
  const run=T.swim(pool,c,policy,{...config,record,course})
  return {...run,correct:run.entry===-side,mode,...(record?{side,forms,range,delay}:{})}
 }
 return {layout,swim}
})()
if(typeof module!=='undefined')module.exports=ForkTrial
