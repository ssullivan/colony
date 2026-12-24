'use strict'

// Two trials with the same colors, contact order and final nourishment.
// Only the timing of the Honey meal differs. The probe offers a new color.
const PatienceTrial=(()=>{
 const N=typeof module==='undefined'?Anemones:require('./anemones')
 const D=typeof module==='undefined'?Dialect:require('./dialect')
 const S=typeof module==='undefined'?Patience:require('./patience')
 const T=typeof module==='undefined'?LookTrial:require('./mirror-trial')
 const {action}=typeof module==='undefined'?InquiryTrial:require('./inquiry-trial')
 const moveFish=typeof module==='undefined'?move:require('./pond').move
 function place(p,kind){
  p.anemones.beds=[{x:60,y:70,z:52,kind,shut:0}]
 }
 function train(source,fish,rival){
  const p=T.train(source,fish,0),[c,d]=p.cells,w={basins:[p]}
  D.enable(w,'local');S.enable(w,'test')
  d.x=c.x
  const s=p.anemones
  s.sting=[0,3]
  place(p,1)
  // A standardized light touch. A rival gets first access in one tank.
  const first=action()
  N.plan(p,c,first);N.contact(p,c,first)
  c.age++;p.t++
  for(let i=1;i<=38;i++){
   if(rival&&i===S.delay)N.contact(p,d,action())
   if(rival&&i===38)place(p,1)
   N.contact(p,c,action())
   c.age++;p.t++
  }
  // Both have since eaten Honey and both encounter a stinging Violet.
  place(p,3)
  N.contact(p,c,action());c.age++;p.t++
  T.reset(c)
  c.body.vx=c.body.vy=c.body.change=0
  place(p,0)
  return p
 }
 function probe(p,hunger,gene,harm,mode){
  const [c]=p.cells,s=p.anemones,start=c.e
  c.body.hunger=hunger;c.anemone.fin.patience=gene
  s.fins.patience=mode
  s.sting=harm?[0,3]:[2,3]
  const a=action()
  N.plan(p,c,a)
  const prediction=a.feeding
  moveFish(c,a,p);N.contact(p,c,a)
  const hurt=Math.max(...c.pain.levels.slice(0,6))
  c.age++;p.t++
  // End on pain or a full contact. After a quiet test, let the controller
  // hover until the colony reopens. The rival is absent in both probes.
  const first=c.e-start
  let elapsed=0
  if(prediction.tap&&!hurt)for(let i=1;i<=S.span;i++){
   const b=action()
   N.plan(p,c,b);moveFish(c,b,p);N.contact(p,c,b)
   c.age++;p.t++;elapsed++
   if(c.e-start!==first)break
  }
  return {...prediction,hurt,first,elapsed,energy:c.e-start}
 }
 function compare(source,fish,{hunger=.3,gene=.7,swap=false,harm=false,mode='learn'}={}){
  const tanks=[false,true].map(r=>train(source,fish,r))
  if(swap){
   const [a,b]=tanks.map(p=>p.cells[0].anemone.context.patience)
   for(const k of ['won','lost']){
    const value=a[k];a[k]=b[k];b[k]=value
   }
  }
  return tanks.map(p=>probe(p,hunger,gene,harm,mode))
 }
 return {train,probe,compare}
})()
if(typeof module!=='undefined')module.exports=PatienceTrial
