'use strict'
// Split encounters at gaps of at least twenty strokes without an eligible
// touch. Ask whether anything learned before that gap still helps.
const {dataset}=require('./release-study.cjs'),R=require('./release-touch')
const {paired}=require('./silver-report.cjs'),assert=require('node:assert/strict'),fs=require('node:fs')
const modes=['fixed','personal','recent','donor']
function run({seed,events}){
 const fish=new Map(),groups={}
 for(const k of ['new','ongoing','returning','matched'])groups[k]={n:0,...Object.fromEntries(modes.map(m=>[m,[0,0]]))}
 for(const {id,t,x,cmd,y} of events){
  const m=fish.get(id)??{n:0}
  const gap=m.n&&t-m.t>=20
  if(gap)delete m.recent
  const current=R.compare(x,cmd,m.delta)
  const views={fixed:R.compare(x,cmd),personal:current,recent:R.compare(x,cmd,m.recent)}
  // A donor has completed the same number of lessons, all strictly earlier.
  // Prefer the latest available donor. Never give an outcome from this stroke.
  let donor
  if(m.n)for(const d of fish.values())if(m!==d&&d.n===m.n&&d.t<t&&(!donor||d.t>donor.t))donor=d
  if(donor)views.donor=R.compare(x,cmd,donor.delta)
  for(const key of [!m.n?'new':gap?'returning':'ongoing',...(donor?['matched']:[])]){
   const row=groups[key]
   row.n++
   for(const mode of modes){
    if(mode==='donor'&&key!=='matched')continue
    const v=views[mode]
    for(let i=0;i<8;i++)row[mode][0]+=(v.views[i].pressure-y[i][0])**2/8
    row[mode][1]+=y[v.pick][0]
   }
  }
  m.delta=R.learn(m.delta,current.views[0],y[0][0])
  m.recent=R.learn(m.recent,views.recent.views[0],y[0][0])
  m.t=t;m.n++;fish.set(id,m)
 }
 for(const [key,g] of Object.entries(groups))if(key!=='matched')delete g.donor
 return {seed,...groups}
}
const rows=dataset().test.map(run)
for(const key of ['new','ongoing','returning','matched']){
 const batch=rows.map(r=>r[key])
 const rate=(mode,k)=>batch.map(r=>r[mode][k]/r.n)
 assert(batch.every(r=>r.n>0))
 console.log(key,batch.reduce((s,r)=>s+r.n,0))
 for(const mode of key==='matched'?['donor']:['fixed','recent']){
  console.log('private minus',mode,...[0,1].map(k=>paired(rate('personal',k),rate(mode,k))))
 }
}
if(process.argv.includes('--write'))fs.writeFileSync('release-memory.json',JSON.stringify(rows,null,1)+'\n')
else assert.deepEqual(rows,require('./release-memory.json'))
