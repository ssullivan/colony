'use strict'
const T=require('./passage'),{habitat}=require('./reach.cjs'),Pain=require('./pain')
const W=require('./warning'),G=require('./pursuit')
const seeds=Array.from({length:12},(_,i)=>'approach-'+i)
const modes=['off','learn','fixed']
function run(seed,mode){
 const w=W.enable(G.enable(Pain.enable(habitat(seed)),'blend'),mode)
 const live=new Map(w.basins.flatMap(p=>p.cells.map(c=>[c,{x:c.x,y:c.y,z:c.z,hits:0}])))
 const r={seed,mode,n:live.size,alive:0,ticks:0,travel:0,still:0,hits:0,rapid:0,late:0,
  hurt:0,lessons:0,students:0,turns:0,early:0,quiet:0,afterGap:0}
 for(let t=1;t<=600;t++){
  T.advance(w)
  const next=new Set(w.basins.flatMap(b=>b.cells))
  for(const [c,m] of live){
   r.ticks++
   const d=Math.hypot(c.x-m.x,c.y-m.y,c.z-m.z)
   if(d<12)r.travel+=d
   r.still+=+(d<.2)
   m.x=c.x;m.y=c.y;m.z=c.z
   const hits=c.pain.hits-m.hits
   const {early,lessons,turns}=c.warning
   r.turns+=turns-(m.turns||0)
   r.early+=early-(m.early||0)
   r.lessons+=lessons-(m.lessons||0)
   if(lessons&&!m.lessons)r.students++
   if(early>m.early&&t-m.last>32)r.afterGap++
   m.turns=turns;m.early=early;m.lessons=lessons
   r.hurt+=Math.max(...c.pain.levels.slice(0,6))
   if(hits){
    r.hits+=hits
    if(!m.hits)r.quiet++
    if(t-m.last<=8)r.rapid++
    if(t-m.last>32)r.late++
    m.last=t;m.hits+=hits
   }
   if(!next.has(c))live.delete(c)
  }
 }
 r.alive=live.size
 return r
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(...process.argv.slice(2))))
 else{
  const exec=require('node:util').promisify(require('node:child_process').execFile)
  const jobs=seeds.flatMap(seed=>modes.map(m=>[seed,m])),results=[]
  let n=0
  async function worker(){
   while(n<jobs.length){
    const i=n++,r=results[i]=JSON.parse((await exec(process.execPath,[__filename,...jobs[i]])).stdout)
    console.error(r.seed,r.mode,r.hits,r.rapid,r.late,r.alive,r.students,r.afterGap)
   }
  }
  Promise.all(Array.from({length:6},worker)).then(()=>console.log(JSON.stringify(results)))
 }
}
module.exports={modes,seeds,run}
