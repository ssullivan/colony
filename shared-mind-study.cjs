'use strict'
// Replay exactly the same sensory stream into all variants. The observers
// cannot spend the live swimmer's energy or send a context token back.
process.env.COLONY_WIDTH='1440'
const F=require('./frontier'),R=require('./rivals'),I=require('./intercept'),P=require('./patient')
const T=require('./passage'),M=require('./shared-mind'),Personal=require('./personal')
const modes=['bus','workspace2','workspace4','workspace','workspace16','reflectOnce','reflect','reflectFrozen']
const trials=Number(process.argv[2]||24),ticks=Number(process.argv[3]||96)
const original=Personal.commit
function run(seed){
 const w=R.shared(I.enable(P.enable(F.start(seed,'loop','hunters'),'learn','learn'),108))
 const cohort=new Map()
 // Pair one founding hunter and one grazer in each initial region.
 for(const p of w.basins)for(const hunter of [true,false]){
  const c=p.cells.find(o=>!!o.hunter===hunter)
  cohort.set(c,modes.map(mode=>{
   const proxy=Object.create(c)
   M.hatch({life100:{...p.life100,mode}},proxy)
   return proxy
  }))
 }
 Personal.commit=(p,c,a)=>{
  original(p,c,a)
  const group=cohort.get(c)
  if(group)for(const proxy of group)M.commit(p,proxy,a)
 }
 try{for(let i=0;i<ticks;i++)T.advance(w)}finally{Personal.commit=original}
 const errors={},histogram=[0,0,0,0]
 for(const group of cohort.values())for(const {workspace:m} of group){
  const metrics=m.n?{[m.mode]:m.errors.Output}:m.errors
  for(const [name,s] of Object.entries(metrics)){
   if(!s)continue
   const pair=errors[name]??=[0,0]
   pair[0]+=s.sum;pair[1]+=s.n
  }
  if(m.mode==='reflect')m.histogram.forEach((n,i)=>histogram[i]+=n)
 }
 const n=errors.Bus[1]
 if(Object.values(errors).some(([sum,k])=>!Number.isFinite(sum)||k>n))throw Error('Invalid scores')
 for(const mode of modes.slice(1))if(errors[mode][1]!==n)throw Error('Unpaired forecasts')
 return {seed,histogram,errors}
}
const results=[]
for(let i=0;i<trials;i++){
 results.push(run('mind111-'+i))
 console.error('Completed',i+1,'of',trials)
}
console.log(JSON.stringify({ticks,results}))
