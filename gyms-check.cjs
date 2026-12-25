'use strict'
const assert=require('node:assert/strict')
const G=require('./gyms'),W=require('./shell-writer')
for(const k of ['shell','calls','hunt']){
 const s=G.create(k),q=G.create(k)
 for(let i=0;i<30;i++){
  const a=G.run(s),b=G.run(q,'train',false)
  assert.deepEqual({...a,frames:null},b)
  assert.deepEqual(G.readouts(s),G.readouts(q))
  if(k==='shell'){
   const j=a.frames.findIndex(f=>f.reader)
   assert(j>0&&a.frames.slice(0,j).some(f=>!f.writer&&!f.reader))
   assert(a.frames.slice(j).every(f=>f.reader&&!f.writer))
   assert(s.p.nests.objects.every(o=>o.settled&&o.held==null))
   assert.equal(s.p.nests.drops,+(a.action!==5))
  }
 }
 const saved=structuredClone(s)
 for(const mode of ['erase','remove','swap','test'])G.run(s,mode)
 assert.deepEqual(s,saved)
 assert.deepEqual(G.run(s),G.run(JSON.parse(JSON.stringify(saved))))
}
const arms=['test','swap','remove','erase','naive']
const rows=[]
for(let seed=1;seed<=48;seed++){
 const s=G.create('shell',seed),bins=[0,0,0,0]
 for(let t=0;t<96;t++)bins[Math.floor(t/24)]+=+G.run(s,'train',false).hit
 const score={},response={},values=G.readouts(s).values
 const naive=structuredClone(s)
 naive.writer.temporal.mind.social.w.write=W.empty()
 for(const mode of arms){
  score[mode]=response[mode]=0
  for(let j=0;j<64;j++){
   const r=G.run(mode==='naive'?naive:s,mode,false,10000+j)
   score[mode]+=+r.hit
   response[mode]+=+(r.seek!=null)
  }
 }
 assert.equal(response.remove+response.erase,0)
 rows.push({seed,bins,score,response,values})
}
const sum=f=>rows.reduce((v,r)=>v+f(r),0)
console.log('Training',rows[0].bins.map((_,i)=>sum(r=>r.bins[i])))
for(const k of arms)console.log(k,sum(r=>r.score[k]),'of',rows.length*64,'responded',sum(r=>r.response[k]))
console.log('Row positive, triangle positive',...[1,-1].map(k=>sum(r=>+(k*r.values[0]>.12&&k*r.values[1]<-.12))))
if(process.argv.includes('--record'))require('node:fs').writeFileSync(__dirname+'/gyms-results.json','[\n'+rows.map(r=>' '+JSON.stringify(r)).join(',\n')+'\n]\n')
else assert.deepEqual(rows,require('./gyms-results.json'))
