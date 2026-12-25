'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const {seeds,modes,ticks}=require('./hunter-learning-study.cjs')
const {setup}=require('./fitness-study.cjs'),H=require('./hunter-learning'),R=require('./hunting-range')
const round=x=>+x.toFixed(6)
const sum=a=>a.reduce((x,y)=>x+y,0)
const mean=a=>sum(a)/a.length
function crossing(){
 const fish=setup('delta').basins.flatMap(p=>p.cells.filter(c=>c.hunter))
 const totals={},lessons={}
 for(const c of fish)for(const side of [1,-1]){
  const trained={}
  for(const k of ['learn','fixed','success','shuffled']){
   const trial=R.teach(c,side,3,k==='learn'?'absolute':k)
   trained[k]=trial.w
   if(k==='learn')for(const e of trial.events)lessons[e.outcome]=(lessons[e.outcome]||0)+1
  }
  assert.deepEqual(trained.fixed,H.blank())
  assert.deepEqual(trained.success,trained.fixed)
  // Fixed positive bias for leading, with zero aim correction.
  trained.lead=H.blank()
  trained.lead.value[2][0]=1
  trained.one=R.teach(c,side,1,'absolute').w
  trained.six=R.teach(c,side,6,'absolute').w
  trained.aim={aim:trained.learn.aim,value:trained.fixed.value}
  trained.value={value:trained.learn.value,aim:trained.fixed.aim}
  for(const distance of [26,29,32,35,38,41])for(const current of [.4,-.4])
   for(const sign of [1,-1])for(const speed of [1,2,4]){
    const course={distance,current,cross:speed*sign}
    const base=R.run(c,trained.fixed,course,'fixed',291)
    for(const [mode,weights] of Object.entries(trained)){
     const r=R.run(c,weights,course,'fixed',291)
     if(mode==='lead')assert.equal(r.kind,2)
     const a=totals[mode]??={n:0,hits:0,oppositeHits:0,turnChanges:0,leads:0,gap:0}
     a.n++;a.hits+=+r.hit;a.oppositeHits+=+(r.hit&&sign!==side)
     a.turnChanges+=+(r.samples[0].turn!==base.samples[0].turn)
     a.leads+=+(r.kind===2)
     a.gap+=r.gap
    }
   }
 }
 for(const a of Object.values(totals))a.gap=round(a.gap/a.n)
 return {bodies:fish.length,lessons,totals}
}
function report(rows){
 const arms={}
 for(const mode of modes){
  const group=rows.filter(r=>r.mode===mode)
  assert.equal(group.length,seeds.length)
  for(const [i,r] of group.entries()){
   assert.equal(r.seed,seeds[i]);assert.equal(r.width,2048);assert.equal(r.ticks,ticks)
   assert.equal(r.start,rows.find(x=>x.seed===r.seed).start)
   assert.equal(r.founders,3);assert.equal(r.prey,19)
   if(['fixed','off'].includes(mode))assert.equal(r.trained,0)
   if(mode==='learn')assert.equal(r.missed,r.aims)
  }
  const total=k=>sum(group.map(r=>r[k]))
  arms[mode]=Object.fromEntries(['launched','landed','defended','missed','lost','empty','trained','captures','defenses','alive','grazers','adult','hunterTicks'].map(k=>[k,total(k)]))
  arms[mode].energyPerTick=round(total('energy')/total('hunterTicks'))
 }
 const pairs={}
 for(const mode of modes.slice(1)){
  const bySeed=(seed,method)=>rows.find(x=>x.mode===method&&x.seed===seed)
  const contrasts=pairs[mode]={}
  for(const k of ['captures','alive','grazers','adult','energyPerTick']){
   const value=x=>k==='energyPerTick'?x.energy/x.hunterTicks:x[k]
   const d=seeds.map(seed=>value(bySeed(seed,'learn'))-value(bySeed(seed,mode)))
   const m=mean(d),half=2.364624*Math.sqrt(sum(d.map(x=>(x-m)**2))/(d.length*(d.length-1)))
   contrasts[k]=[m,m-half,m+half].map(round)
  }
 }
 return {crossing:crossing(),arms,pairs,rows}
}
const file=__dirname+'/hunter-learning-results.json'
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'))
const dir=process.argv[2]
const results=report(dir?seeds.flatMap((_,i)=>modes.map(k=>read(dir+'/'+i+'-'+k+'.json'))):read(file).rows)
if(dir)fs.writeFileSync(file,JSON.stringify(results,null,2)+'\n')
else assert.deepEqual(results,read(file))
console.log(results.crossing)
console.table(results.arms)
console.log('Learn minus fixed, paired mean and 95% limits',results.pairs.fixed)
