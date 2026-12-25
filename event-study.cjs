'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const G=require('./gyms'),E=require('./event-brain')
const modes=['test','erase','swap','remove']
const rows=[]
for(let seed=1;seed<=12;seed++){
 const s=G.create('memory',seed),bins=[0,0,0],scores={}
 for(let i=0;i<384;i++)bins[i>>7]+=+G.run(s,'train',false).hit
 const before=JSON.stringify(s)
 for(const k of modes){
  scores[k]=0
  for(let j=0;j<64;j++)scores[k]+=+G.run(s,k,false,10000+j).hit
 }
 assert(before===JSON.stringify(s));assert.equal(s.m.events.length,E.limit)
 rows.push({seed,bins,scores,loss:s.m.loss/s.m.n})
 console.log(seed,bins,scores)
}
if(process.argv.includes('--record'))fs.writeFileSync(__dirname+'/event-results.json',JSON.stringify(rows,null,2)+'\n')
else assert.deepEqual(rows,require('./event-results.json'))
