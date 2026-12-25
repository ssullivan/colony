'use strict'
// Only the external school's practice layouts. No teacher, grading
// feedback, sealed seeds or external weights enter a Colony decision.
const path=require('node:path'),root=process.argv[2],seed=process.argv[3]
if(!root||!/^reef-0[0-5]$/.test(seed))throw Error('Supply a school copy and a practice seed from reef-00 to reef-05')
const load=name=>require(path.resolve(root,name+'.js'))
const K=load('tasks'),{enter}=load('fish'),T=load('tank')
const cells=T.EDITION==='v83'?T.at('place-cells'):null
let control,uses
T.hooks.peek=(p,c,a)=>{if(a.detour)uses++}
if(cells){
 const learn=cells.learn
 cells.learn=(p,c,a)=>{
  learn(p,c,a)
  if(control==='open'){
   const w=c.places.cells.w
   for(let i=0;i<w.link.length;i++)for(const j in w.link[i])if(w.link[i][j]<0)cells.join(w,i,+j)
  }
 }
}
const out=[]
for(const name of ['blocked','blocked3']){
 const task=K[name]
 control=null
 const study=task.study(seed,'adaptive+solid')
 for(control of cells?['normal','open','erased']:['v82']){
  const trials=control==='erased'?study.map(t=>({...t,p:T.copy(t.p)})):study
  if(control==='erased')for(const trial of trials)delete trial.p.cells[0].places.cells
  uses=0
  const {first,found,contact}=task.test(trials,()=>enter('colony',{}))
  const n=trials.length
  out.push({seed,name,control,n,right:Math.round(first.right*n),wrong:Math.round(first.wrong*n),
   arrived:Math.round(found*n),contact,uses})
 }
}
console.log(JSON.stringify(out))
