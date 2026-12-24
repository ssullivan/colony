'use strict'
// Mean and t interval of paired differences, one independent row per sea.
const mean=xs=>xs.reduce((s,x)=>s+x,0)/xs.length
function summary(xs){
 const u=mean(xs),t=xs.length===24?2.069:2.365
 const err=t*Math.sqrt(mean(xs.map(x=>(x-u)**2))/(xs.length-1))
 return [u,u-err,u+err].map(x=>x.toFixed(4)).join(' ')+' · positive '+xs.filter(x=>x>0).length+'/'+xs.length
}
const trials=require('./curiosity-results.json')
const watch=trials.filter(r=>r.mode==='watch')
const rate=(r,key)=>key==='born'?r.born:key==='turns'?r.groups.reduce((s,g)=>s+g.turns,0)/r.n:
 key==='lessons'?r.groups.reduce((s,g)=>s+g.n,0)/r.n:r[key]/r.n
for(const mode of ['watch','progress','surprise']){
 const rows=trials.filter(r=>r.mode===mode)
 console.log(mode,rows[0].groups.map((_,i)=>rows.reduce((s,r)=>s+r.groups[i].turns,0)))
 for(const key of ['alive','livingEnergy','born','turns','lessons']){
  console.log(key,mean(rows.map(r=>rate(r,key))).toFixed(3),mode==='watch'?'':summary(rows.map((r,i)=>rate(r,key)-rate(watch[i],key))))
 }
}
for(const i of [0,1,2,-1]){
 const groups=watch.map(r=>r.groups.filter((g,j)=>i===-1||j===i))
 const n=g=>g.reduce((s,x)=>s+x.n,0)
 const losses=[0,1,2,3,4].map(k=>groups.map(g=>g.reduce((s,x)=>s+x.loss[k],0)/n(g)))
 console.log(i,groups.reduce((s,g)=>s+n(g),0),losses.map(x=>mean(x).toFixed(4)),summary(losses[4].map((x,j)=>x-losses[3][j])))
}
if(!require('node:fs').existsSync(__dirname+'/anemone-results.json'))process.exit()
const seas=require('./anemone-results.json'),sum=k=>seas.reduce((s,r)=>s+r[k],0)
console.log('grazers, visits, matched',sum('lived'),sum('visits'),sum('matched'))
const value=(r,k)=>(k==='direct'?10*(r.nectar-r.stings):r[k])/r.n
for(const key of ['memories','episodes','declines','nectar','stings','direct','net','reserve','offspring','alive']){
 console.log(key,Object.fromEntries(['own','local','foreign','erase'].map(a=>[a,mean(seas.map(s=>value(s[a],key))).toFixed(4)])))
 for(const [a,b] of [['own','erase'],['local','foreign'],['local','erase']])console.log(a,b,summary(seas.map(r=>value(r[a],key)-value(r[b],key))))
}
