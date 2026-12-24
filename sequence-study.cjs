'use strict'
const N=require('./nests'),R=require('./sequence'),assert=require('node:assert/strict')
const {run}=require('./nest-study.cjs')
const modes=['sequence','instant','map'],seeds=Array.from({length:12},(_,i)=>'tidal-stones-'+i)
function study(seed,mode){
 // Score after commitment. No measurement is written to the world.
 const commit=N.commit
 const score=()=>({trials:0,sequence:0,instant:0,map:0,changed:0})
 const overall=score(),returns=score()
 if(mode==='sequence')N.commit=function(p,c,a){
  if(!a.grip?.drop)return commit(p,c,a)
  const s=p.nests,m=c.nest,o=s.objects[m.load],lip=N.lip(p,c)
  const i=s.sites.findIndex(b=>b.until<=p.t&&Math.hypot(b.x-lip.x,b.y-lip.y,b.z-lip.z)<=N.radius)
  if(i<0)return commit(p,c,a)
  const b=s.sites[i],view=N.glimpse(p,c,b,a.range)
  const old=m.site===i?m.image:null,bias=m.inhibit
  commit(p,c,a)
  assert.equal(o.bed,i)
  const actual=s.objects.filter(x=>x.bed===i).length
  const amount=m.recall.amount,instant=R.revisit(s.sequence,{},view,N.pixel(b,o),o.stone?2:1,true)
  const map=1+view.filter((v,k)=>v??old?.[k]).length
  for(const r of old?[overall,returns]:[overall]){
   r.trials++
   r.sequence+=+(Math.round(amount)===actual)
   r.instant+=+(Math.round(instant)===actual)
   r.map+=+(map===actual)
   r.changed+=+((1-.72**amount>=bias)!==(1-.72**instant>=bias))
  }
 }
 try{
  const row=run(seed,mode,true,null,{materials:true})
  if(mode==='sequence'){
   row.overall=overall;row.returns=returns
   assert.equal(overall.trials,row.basins.reduce((n,b)=>n+b.placed,0))
  }
  return row
 }finally{N.commit=commit}
}
if(require.main===module){
 const [i,mode]=process.argv.slice(2)
 assert(seeds[i]&&modes.includes(mode))
 console.log(JSON.stringify(study(seeds[i],mode)))
}
module.exports={modes,seeds,study}
