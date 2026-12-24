'use strict'
const {pond,step}=require('./pond')
const {run}=require('./reversal')
const days=+(process.argv[2]||20)
for(const seed of ['delta','moss','opal']){
 const p=pond(seed,true,'mixed','changing',true,true)
 for(let t=0;t<days*100&&p.cells.length;t++)step(p)
 const descendants=p.cells.filter(c=>c.gen>0)
 const totals=[0,0,0,0]
 let n=0
 for(const c of descendants){
  const origin=p.origins[c.root]
  for(const mirror of [false,true]){
   const scores=[run(c,{mirror}),run(origin,{mirror}),run({...c,rule:origin.rule},{mirror}),run(c,{mirror,forget:true})]
   scores.forEach((s,i)=>totals[i]+=s.after)
   n+=16
  }
 }
 console.log(seed,descendants.length,n,totals,totals.map(k=>n?Math.round(k*1000/n)/10:'—'))
}
