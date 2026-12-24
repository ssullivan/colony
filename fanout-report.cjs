'use strict'
const data=require('./fanout-results.json'),assert=require('node:assert/strict')
for(const mode of ['watch','full']){
 const rows=data.filter(r=>r.mode===mode)
 assert.equal(rows.length,6)
 const sum=f=>rows.reduce((n,r)=>n+f(r),0)
 console.log(mode,'all meals',sum(r=>r.count),'credit',sum(r=>r.credit),'nonzero adjustments',sum(r=>r.signals),'alive',sum(r=>r.alive))
 for(const key of ['all','cold','prior']){
  const n=sum(r=>r[key].n)
  const error=k=>sum(r=>r[key][k])/n
  console.log(key,n,'harm',sum(r=>r[key].harm),'original sparse adjusted',...['base','sparse','combined'].map(k=>error(k).toFixed(5)),'better in',rows.filter(r=>r[key].combined<r[key].base).length)
  assert.equal(sum(r=>r.cold.n+r.prior.n),sum(r=>r.all.n))
 }
}
