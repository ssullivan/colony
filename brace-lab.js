'use strict'
// A controlled exam for the two value estimates. A clean shelf holds
// seven separated pieces. Practice outcomes never enter the exam.
const BraceLab=(()=>{
 const Q=typeof module==='undefined'?Credit:require('./credit')
 const W=typeof module==='undefined'?CreditWeights:require('./credit-weights')
 const R=typeof module==='undefined'?Sequence:require('./sequence')
 let brain
 function shelf(seed){
  brain??=R.train()
  const state={},view=Array(81).fill(0),amounts=[]
  for(let j=0;j<7;j++){
   const slot=31+(j*5+seed)%7,shape=(j+seed)%2+1
   amounts.push(R.revisit(brain,state,view,slot,shape,false))
   view[slot]=shape
  }
  return amounts
 }
 function practice(seed,need,rounds,mode,delay=40){
  const amounts=shelf(seed),m=Q.hatch(W),episodes=[]
  if(mode==='explore')m.curiosity=Q.curiosity(seed)
  const alpha=mode==='fixed'?0:Q.rate
  let t=0
  for(let k=0;k<rounds;k++){
   const episode=[]
   for(const [j,amount] of amounts.entries()){
    t+=delay
    // In the guided arm the examiner assigns exactly one action, even
    // when it will fail. The learner only sees what its own action did.
    const forced=mode==='guided'&&k===0&&j===1
    const press=Q.decide(m,amount,t,j>0&&mode!=='myopic',W,alpha,forced?true:null)
    const held=press&&j+1>=need
    Q.observe(m,held,alpha)
    episode.push({...m.last,forced})
    if(held)break
   }
   episodes.push(episode)
  }
  return {m,episodes}
 }
 // A fresh animal gets only the learned readout weights. Its empty
 // history and a greedy test remove luck and pending updates.
 function exam(w){
  const m=Q.hatch(w),amounts=shelf(0),rows=[]
  for(const [i,amount] of amounts.entries()){
   Q.decide(m,amount,i,false,W,0)
   rows.push({...m.last})
  }
  return {rows,first:rows.findIndex(r=>r.press)+1}
 }
 return {practice,exam,shelf}
})()
if(typeof module!=='undefined')module.exports=BraceLab
