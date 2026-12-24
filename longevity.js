'use strict'

// The browser and the report use the same gates. Founders all enter at
// tick zero. With only administrative censoring at the end, the first
// death that leaves at most half the cohort alive gives the KM median.
const Longevity=(()=>{
 const n=24,end=3000
 const seeds=Array.from({length:n},(_,i)=>'longwater-'+i)
 const sum=(xs,f=x=>x)=>xs.reduce((v,x)=>v+f(x),0)
 const mean=(xs,f)=>sum(xs,f)/xs.length
 const alive=(row,t)=>sum(row.fish,f=>+(f.death==null||f.death>t))
 // Observer-only live counters. Count after migration and capture so
 // changing basins never counts as a loss or duplicates an adult child.
 function begin(w){
  if(w.lifetimes||w.basins.some(p=>p.t!==0))return
  const ids={}
  for(const p of w.basins)for(const c of p.cells)if(!c.hunter)ids[c.id]=true
  const n=Object.keys(ids).length
  w.lifetimes={ids,n,alive:n,median:null,adultYoung:0}
 }
 function census(w){
  const m=w.lifetimes
  let count=0
  for(const p of w.basins)for(const c of p.cells){
   if(m.ids[c.id])count++
   if(c.age===180&&m.ids[c.parent])m.adultYoung++
  }
  m.alive=count
  if(m.n&&count*2<=m.n&&m.median==null)m.median=w.basins[0].t
 }
 function summarize(r){
  const deaths=r.fish.map(f=>f.death??Infinity).sort((a,b)=>a-b)
  const middle=deaths[Math.ceil(deaths.length/2)-1]
  const exact=Math.min(end,middle)
  return {median:Math.ceil(exact/10)*10,exact,censored:+!Number.isFinite(middle),
   through:mean(r.fish,f=>f.death??end),alive900:alive(r,900)/93,alive1800:alive(r,1800)/93,alive3000:alive(r,end)/93,
   meals:mean(r.fish,f=>f.meals),grazers:mean(r.pop.slice(3),p=>p[0]),hunters:mean(r.pop.slice(3),p=>p[1]),
   lastGrazers:r.pop.at(-1)[0],lastHunters:r.pop.at(-1)[1],present:+(r.pop.at(-1)[1]>0),
   births:r.births,adultYoung:r.adultYoung/93,peakGen:r.peakGen,starved:r.starved,hunted:r.hunted}
 }
 function validate(data){
  const count=x=>Number.isSafeInteger(x)&&x>=0
  if(data.length!==n*2)throw Error('Expected 24 pairs')
  for(const seed of seeds){
   const ids=[]
   for(const mode of ['standard','long']){
    const r=data.find(x=>x.seed===seed&&x.mode===mode)
    if(!r||r.end!==end||r.fish.length!==93||r.pop.length!==10||
      r.pop.some(p=>p.length!==2||!p.every(count))||
      ![r.births,r.hunted,r.starved,r.peakGen,r.adultYoung].every(count)||
      r.adultYoung!==sum(r.fish,f=>f.adultYoung)||
      r.fish.some(f=>![f.id,f.meals,f.adultYoung].every(count)||
       f.death!==null&&(!count(f.death)||f.death===0||f.death>end)))throw Error('Incomplete '+seed+' '+mode)
    const keys=r.fish.map(f=>f.id).sort((a,b)=>a-b)
    if(new Set(keys).size!==93)throw Error('Duplicate founder in '+seed)
    ids.push(keys.join(','))
   }
   if(ids[0]!==ids[1])throw Error('Unmatched founders in '+seed)
  }
 }
 function assess(data){
  validate(data)
  const rows=seeds.map(seed=>{
   const get=mode=>summarize(data.find(x=>x.seed===seed&&x.mode===mode))
   return {seed,standard:get('standard'),long:get('long')}
  })
  const average=k=>Object.fromEntries(Object.keys(rows[0][k]).map(m=>[m,mean(rows,r=>r[k][m])]))
  const standard=average('standard'),long=average('long')
  const life=long.median/standard.median,grazers=long.grazers/standard.grazers,hunters=sum(rows,r=>r.long.present)
  const gates=[life>=1.5,grazers>=.8&&grazers<=1.2,hunters>=22]
  return {rows,standard,long,life,grazers,hunters,gates,passed:gates.every(Boolean)}
 }
 return {seeds,end,mean,alive,summarize,assess,begin,census}
})()
if(typeof module!=='undefined')module.exports=Longevity
