'use strict'
// A generation means actual parent-to-child descent. An extinct basin
// ends the trial. Never replace dead fish, feed them or select by reward.
process.env.COLONY_WIDTH='1440'
const F=require('./frontier'),R=require('./rivals'),I=require('./intercept'),P=require('./patient')
const Pond=require('./pond'),web=require('./food-web'),assert=require('node:assert/strict')
const [mode,seed,limit='200']=process.argv.slice(2)
assert(['world','inherited','imagine','motivation','scrambled','noReward'].includes(mode)&&seed&&Number.isInteger(+limit)&&+limit>0)
const p=R.shared(I.enable(P.enable(F.start(seed,mode,'hunters'),'learn','learn'),108)).basins[0]
if(process.env.STARTER)require('./motor-starter.cjs').install(p,process.env.STARTER)
const founders=p.cells.length,all=new Set(p.cells)
const ticks=Number(process.env.TICKS||Infinity)
let meals=0
const count=(p,c,a)=>{if(a.swallowed)meals++}
let depth=0,adults=0,error=0,peak=founders
const at=[]
while(p.cells.length&&depth<+limit&&p.t<ticks){
 Pond.step(p,count)
 for(const c of p.cells){
  all.add(c)
  if(c.gen>depth){depth=c.gen;at.push(p.t)}
  if(c.gen&&c.age===p.nursery.ripe)adults++
 }
 peak=Math.max(peak,p.cells.length)
 error=Math.max(error,Math.abs(web.audit(p).error))
 assert(error<1e-5)
 if(p.t%5000===0)console.error({seed,mode,tick:p.t,depth,alive:p.cells.length})
}
const sum=key=>[...all].reduce((n,c)=>n+(c.plasticMind.future?.[key]||0),0)
console.log(JSON.stringify({mode,seed,...(process.env.STARTER?{starter:true}:{}),goal:+limit,meals,depth,at,ticks:p.t,founders,peak,born:all.size-founders,adults,
 alive:p.cells.length,decisions:sum('decisions'),changes:sum('changes'),reinforcements:sum('reinforcements'),error}))
