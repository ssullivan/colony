'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const avg=xs=>xs.reduce((a,b)=>a+b,0)/xs.length
const round=n=>+n.toFixed(4)
const sum=(xs,f)=>xs.reduce((n,x)=>n+f(x),0)
function paired(xs){
 const x=avg(xs),t=xs.length===24?2.069:2.365
 const err=t*Math.sqrt(avg(xs.map(a=>(a-x)**2))/(xs.length-1))
 return [x,x-err,x+err].map(round).join(' ')+' · '+xs.filter(v=>v>0).length+' positive'
}
function summary(data){
 assert.equal(data.length,24)
 for(const {seed,changed,stable,original} of data){
  const {safe,harm,n,blocked,open}=changed.learn
  assert(original.includes(safe)&&!original.includes(harm),seed)
  for(const a of [...Object.values(changed),...Object.values(stable)]){
   assert.deepEqual([a.safe,a.harm,a.n,a.blocked,a.open],[safe,harm,n,blocked,open])
   assert(a.steps.every(r=>r.alive<=n&&r.release<=blocked&&r.avoid<=open))
  }
 }
 console.log('grazers, blocked, open',...['n','blocked','open'].map(k=>sum(data,s=>s.changed.learn[k])))
 function value(g,key,i){
  const r=g.steps[i]
  if(key==='release')return r.release/g.blocked
  if(key==='avoid')return r.avoid/g.open
  if(key==='net')return 10*(r.visits-2*r.stings)/g.n
  return r[key]/g.n
 }
 for(const water of ['changed','stable']){
  console.log(water)
  const modes=Object.keys(data[0][water])
  for(const key of ['release','avoid','net','stings','visits','energy','young','alive','seen','direct']){
   const rows=modes.map(m=>data.map(r=>value(r[water][m],key,2)))
   assert(rows.flat().every(Number.isFinite))
   console.log(key,rows.map(xs=>round(avg(xs))).join(' '))
   if(['seen','direct'].includes(key))continue
   for(const [a,b] of [[1,0],[2,1],[2,0],[3,2]])if(rows[a])console.log(' ',modes[a],'-',modes[b],paired(rows[a].map((x,i)=>x-rows[b][i])))
  }
 }
}
function audit(data){
 const records=data.flatMap(r=>r.decisions)
 const totals={}
 for(const k of ['seen','ambiguous','recoils','falseAlarms','misses','eligible','probes'])totals[k]=sum(data,r=>r[k])
 const kept=totals.seen-totals.ambiguous
 const q=records.filter(x=>x.live===x.kind)
 const avoid=records.filter(x=>x.undo===x.kind)
 assert.equal(q.length+avoid.length,records.length)
 console.log('Witness audit',totals,{kept,quiet:kept-totals.recoils,changes:records.length,
  approaches:q.length,safe:q.filter(x=>!x.danger).length,refusals:avoid.length,dangerous:avoid.filter(x=>x.danger).length,
  newRule:records.filter(x=>x.harmful!==x.danger).length})
}
if(fs.existsSync(__dirname+'/turnover-results.json'))summary(require('./turnover-results.json'))
if(fs.existsSync(__dirname+'/witness-results.json'))audit(require('./witness-results.json'))
