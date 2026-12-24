'use strict'

// A grazer experiences two kinds of curl, then watches a stranger.
// Only private body memories survive the reset between presentations.
const LookTrial=(()=>{
 const I=typeof module==='undefined'?Mirror:require('./mirror')
 const T=typeof module==='undefined'?TideTrial:require('./tide-trial')
 const R=typeof module==='undefined'?Turnover:require('./turnover')
 const N=typeof module==='undefined'?Anemones:require('./anemones')
 const L=typeof module==='undefined'?Lateral:require('./lateral')
 const P=typeof module==='undefined'?Pain:require('./pain')
 const action=()=>({integration:{next:{asleep:false},sky:{}},range:95,turn:0,dive:0,thrust:.5})
 function reset(c){
  c.a=0;c.anemone.bend=0
  for(const k of ['acute','sore','levels'])c.pain[k].fill(0)
  const m=c.lateral
  m.next=0;m.kick=0;m.skin=0;m.pulse=null;m.last=null
  for(const f of m.filters)f.strength=0
 }
 function frame(p){
  const actions=new Map()
  for(const c of p.cells){
   const a=action()
   P.tick(c)
   const sense=L.read(p,c,Array(24).fill(0))
   P.reflex(a,P.sense(p,c))
   L.reflex(p,c,a,sense)
   L.commit(p,c,a)
   c.age++
   actions.set(c,a)
  }
  L.finish(p,actions)
  R.finish(p,actions,N)
 }
 function train(source,fish,repeats){
  const p=T.tank(source,fish,'faces'),[c,d]=p.cells
  for(const o of p.cells){N.hatch(o);o.age=1}
  c.x=50;d.x=87
  p.seed=source.seed;p.pursuit=true;p.social=true
  p.anemones.beds=[]
  const w={basins:[p]}
  L.enable(w);I.enable(w,'motion')
  if(fish.lateral)c.lateral.genes=fish.lateral.genes.slice()
  p.cells=[c]
  for(let i=0;i<repeats;i++)for(const hurt of [false,true]){
   reset(c)
   L.deliver(p,{x:53,y:70,z:52},5,1)
   if(hurt)P.pulse(c,0,.95)
   p.t++;frame(p);p.t++;frame(p)
  }
  p.cells.push(d)
  for(const o of p.cells)reset(o)
  return p
 }
 function test(tank,mode,hurt=false,hidden=false,mask=false){
  const p=structuredClone(tank),[c,d]=p.cells,s=p.anemones
  s.mirror=mode
  s.sting=hurt?[0,2]:[0,1]
  s.beds=[{x:90,y:70,z:52,kind:2,shut:0}]
  p.t++
  N.contact(p,d,action())
  const actions=new Map([[c,action()],[d,action()]])
  L.finish(p,actions)
  R.finish(p,actions,N)
  if(mask)c.lateral.pulse=null
  p.t++;frame(p)
  const first=d.anemone.bend
  if(hidden)c.a=Math.PI
  p.t++;frame(p)
  c.a=0
  const last=c.anemone.context.mirror.last
  return {mode,first,second:d.anemone.bend,...last.scores[mode],ripple:last.ripple,
   held:last.held,...T.probe(p,2)}
 }
 function compare(source,fish,n,hurt=false,hidden=false,mask=false,swap=false){
  const p=train(source,fish,n)
  const m=p.cells[0].anemone.context.mirror
  if(swap&&m)m.bins=m.bins.slice(2).concat(m.bins.slice(0,2))
  return Object.keys(I.modes).map(mode=>test(p,mode,hurt,hidden,mask))
 }
 return {train,test,compare,reset,frame,action}
})()
if(typeof module!=='undefined')module.exports=LookTrial
