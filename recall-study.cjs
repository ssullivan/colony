'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const T=require('./grazing-trial'),R=require('./recall-trial'),{paired}=require('./silver-report.cjs')
const seeds=Array.from({length:12},(_,j)=>'turn-school-'+j)
const modes=['own','swap','reflex','erase','stale','spin','gone']
function run(seed){
 const p=T.pool(seed),rows=[]
 for(const c of p.cells){
  const cruise=T.cruise(p,c).memory
  for(const turn of [-1,1])for(const surge of [-.32,0,.32])for(const side of [-1,1]){
   const group=modes.map(mode=>{
    const q=R.swim(p,c,cruise,mode,{turn,surge,side,taken:mode==='gone'})
    return [q.release,q.correct,q.seen,q.bite,q.lost,q.rejected,q.error==null?null:+q.error.toFixed(3),+q.blind]
   })
   rows.push(group)
  }
 }
 return {seed,rows}
}
const build=process.argv.includes('--run')
const data=build?seeds.map(run):require('./recall-study.json')
assert.deepEqual(data.map(r=>r.seed),seeds)
for(const {rows} of data){
 assert.equal(rows.length,96)
 for(const group of rows){
  assert.equal(group.length,modes.length)
  for(const row of group){
   assert(row[0]>0&&row[0]===group[0][0]&&row[7]===1)
   assert(row[3]+row[4]<=1)
  }
  assert.equal(group[6][3]+group[6][4],0)
  assert.equal(group[6][1],group[0][1])
 }
}
const sum=xs=>xs.reduce((a,b)=>a+b,0)
const count=(j,measure)=>data.map(s=>sum(s.rows.map(g=>+measure(g[j]))))
const scores=q=>[q[1],+(q[2]!=null),q[3],q[4],+(q[5]!=null)]
for(const [i,mode] of modes.entries()){
 const totals=scores(data[0].rows[0][0]).map((_,k)=>sum(count(i,q=>scores(q)[k])))
 const err=data.flatMap(s=>s.rows.map(g=>g[i][6])).filter(v=>v!=null)
 const gap=k=>paired(count(0,q=>q[k]),count(i,q=>q[k])).map(x=>+(100*x/96).toFixed(2))
 console.log(mode,totals,'mean error',err.length?(sum(err)/err.length).toFixed(2):'-','n',err.length,'turn gap',gap(1),'meal gap',gap(3))
}
if(build)fs.writeFileSync('recall-study.json',JSON.stringify(data)+'\n')
