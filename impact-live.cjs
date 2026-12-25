'use strict'
const {run}=require('./shell-seas.cjs'),{seeds}=require('./impact-record.cjs'),H=require('./hydro')
const {paired}=require('./silver-report.cjs'),fs=require('node:fs'),assert=require('node:assert/strict')
const modes=['fieldFixed','impact','impactBrake']
function trial(i){
 const seed=seeds[12+i%12],mode=modes[Math.floor(i/12)],move=H.move
 const q={seed,mode,pain:0,contacts:0,counts:[0,0,0,0,0,0],completed:0,interrupted:0}
 H.move=function(p,c,...args){
  const prior=c.pain.hits,bumps=c.rim.bumps
  move(p,c,...args)
  if(!c.hunter){
   q.pain+=+(c.pain.hits>prior)
   q.contacts+=c.rim.bumps-bumps
  }
 }
 try{
  const r=run(seed,'tracks',mode,'fork',(w,t)=>{
   if(t===600&&mode!=='fieldFixed')for(const {impact:s} of w.basins){
    s.counts.forEach((n,i)=>q.counts[i]+=n)
    q.completed+=s.completed;q.interrupted+=s.interrupted
   }
  })
  return {...q,alive:r.alive,meals:r.route_meals,bumps:r.route_bumps}
 }finally{H.move=move}
}
const dir=process.argv[2]
if(dir==='--one')console.log(JSON.stringify(trial(+process.argv[3])))
else{
 const rows=dir?Array.from({length:36},(_,i)=>JSON.parse(fs.readFileSync(dir+'/'+i+'.json'))):require('./impact-live.json')
 const data=require('./impact-study.cjs').dataset().test
 for(const [i,r] of rows.entries()){
  assert.equal(r.mode,modes[Math.floor(i/12)])
  assert.equal(r.seed,seeds[12+i%12])
  assert(r.completed+r.interrupted<=r.counts.slice(1).reduce((a,b)=>a+b))
  if(i<12)for(const k of ['bumps','alive','meals'])assert.equal(r[k],data[i][k])
 }
 for(const key of ['pain','contacts','alive','meals','bumps','completed','interrupted',...Array.from({length:6},(_,i)=>i)]){
  const groups=modes.map(mode=>rows.filter(r=>r.mode===mode).map(r=>r.counts[key]??r[key]))
  console.log(key,...groups.map(g=>g.reduce((a,b)=>a+b)),paired(groups[1],groups[0]),paired(groups[1],groups[2]))
 }
 if(dir)fs.writeFileSync('impact-live.json',JSON.stringify(rows,null,1)+'\n')
}
