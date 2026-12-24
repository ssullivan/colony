'use strict'
const C=require('./curiosity'),T=require('./passage'),{create}=require('./personal-study.cjs')
const assert=require('node:assert/strict')
const seeds=Array.from({length:8},(_,i)=>'firefly-'+i),ticks=600
function run(seed,mode){
 const w=C.enable(create(seed),mode)
 const all=()=>w.basins.flatMap(p=>p.cells)
 const founders=new Set(all().filter(c=>!c.hunter))
 const groups=C.rules.map(rule=>({rule,n:0,loss:[0,0,0,0,0],turns:0}))
 const {commit}=C
 C.commit=(p,c,a)=>{
  const m=c.curiosity,s=p.curiosity
  if(founders.has(c)){
   if(a.investigate)groups[s.order[a.investigate.kind]].turns++
   if(p.t%8===5&&!a.integration.next.asleep)for(const r of m.pending){
    if(!a.view.some(v=>v.kind===r.kind))continue
    const g=groups[s.order[r.kind]],y=s.beats[r.kind].down
    g.n++
    const values=[...r.votes,r.votes.reduce((s,v)=>s+v/3,0),r.value]
    values.forEach((v,i)=>g.loss[i]+=(y-v)**2)
   }
  }
  commit(p,c,a)
 }
 let born=0
 try{
  for(let i=0;i<ticks;i++)T.advance(w)
 }finally{C.commit=commit}
 for(const p of w.basins){
  const s=p.curiosity
  assert.equal(s.lessons+s.missed,s.trials)
  born+=p.births
 }
 const living=all().filter(c=>founders.has(c))
 return {seed,mode,ticks,groups,n:founders.size,alive:living.length,born:born-108,
  livingEnergy:living.reduce((n,c)=>n+c.e,0),gene:living.reduce((n,c)=>n+c.curiosity.gene,0)}
}
async function batch(jobs,file,workers=6){
 const exec=require('node:util').promisify(require('node:child_process').execFile)
 let cursor=0
 const rows=[]
 async function worker(){
  while(cursor<jobs.length){
   const i=cursor++,args=jobs[i]
   rows[i]=JSON.parse((await exec(process.execPath,[file,...args])).stdout)
   console.error(i,...args)
  }
 }
 await Promise.all(Array.from({length:workers},worker))
 return rows
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(...process.argv.slice(2))))
 else batch(seeds.flatMap(s=>Object.keys(C.modes).map(m=>[s,m])),__filename).then(rows=>console.log(JSON.stringify(rows)))
}
module.exports={run,batch}
