'use strict'
const assert=require('node:assert/strict')
const M=require('./markings'),N=require('./anemones'),B=require('./thickets')
const H=require('./habitat'),R=require('./turnover'),S=require('./social'),T=require('./tide-trial')
const Trial=require('./markings-trial'),{create}=require('./personal-study.cjs'),P=require('./passage')
const w=create('delta'),p=w.basins[0],c=p.cells.find(x=>x.id===32)
const initial=JSON.stringify(w),genes=S.traits(c)
const pair=(...args)=>Trial.compare(p,c,...args)
const [a,b]=pair(2)
assert(!a.visit&&b.visit&&a.personal>b.personal)
assert.equal(a.checks,4)
for(const [i,r] of pair(2,'faces',true).entries()){
 const v=i?a:b
 assert.equal(r.risk,v.risk)
 assert.equal(r.visit,v.visit)
}
for(const [x,y] of [pair(0),pair(2,'pooled'),pair(2,'record'),pair(2,'faces',false,true)])assert.equal(x.risk,y.risk)
assert.equal(pair(2,'faces',false,true)[0].checks,0)
assert.equal(pair(2,'record')[0].gain,1)
assert(JSON.stringify(w)===initial)
const q=Trial.train(p,c,1),ctx=q.cells[0].anemone.context
assert.equal(ctx.sources.pool.hits,1)
assert.equal(ctx.sources.pool.n,2)
for(const r of ctx.sources.ratings)assert.deepEqual(Object.keys(r),['mark','n','hits','at'])
const saved=JSON.stringify(ctx)
q.frozen=true
T.present({copies:[q],log:[]},2,true)
T.present({copies:[q],log:[]},0,false)
assert.equal(JSON.stringify(ctx),saved)
const test={}
const watch=(mark,t)=>M.watch(test,'faces',mark,0,true,t,genes)
watch(0,7);M.check(test,0,.9,7)
watch(0,8);M.check(test,0,.9,189)
const m=test.sources
assert.equal(m.pool.n,0)
watch(1,190);watch(2,191);M.check(test,1,.9,192);M.check(test,0,.9,371)
assert.equal(m.pool.n,1);assert.equal(m.ratings[0].mark,2)
assert.equal(M.opinion(m,2,371,genes.half).personal,.875)
assert.equal(M.opinion(m,2,371+genes.half*100,genes.half).personal,.75)
const expected=M.opinion(m,2,372,genes.half).personal
assert(watch(2,372)>1)
M.check(test,0,0,373)
assert.equal(m.matched,1)
assert.equal(m.loss,expected**2)
for(let i=0;i<9;i++){watch(i,380+i*2);M.check(test,0,0,381+i*2)}
assert.deepEqual(m.ratings.map(r=>r.mark),[8,7,6,5,4,3,2,1])
for(const g of [0,.3,1])for(const t of [0,.5,.75,1])assert(M.weight(t,g)>=0&&M.weight(t,g)<=1.4)
for(let id=0;id<5000;id++){
 const mark=M.pattern(id)
 assert(mark>=0&&mark<1024)
 assert.equal(Array.from({length:5},(_,i)=>M.pigment(mark,i)<<(2*i)).reduce((s,x)=>s+x),mark)
}
N.enable(w,'faces');R.cycle(w)
p.anemones.beds[0].shut=91
const before=w.basins.map(b=>b.state)
B.plant(w)
assert.deepEqual(before,w.basins.map(b=>b.state))
assert(p.anemones.beds.some(o=>o.kind===0&&o.shut===91))
for(const b of w.basins){
 const {hubs,beds}=b.anemones
 assert.deepEqual(hubs,B.layout(b).hubs)
 assert.equal(hubs.length,12)
 for(let i=0;i<12;i++)for(let k=0;k<4;k++)assert.equal(beds.filter(o=>o.hub===i&&o.kind===k).length,5)
 for(const o of beds){
  assert(H.clear({...o,z:o.z+9},10)&&!H.ledges.resolve(b.ledges,o,10))
  const h=hubs[o.hub],dx=o.x-h.x,dy=o.y-h.y
  assert(!H.blocked(h,dx,dy,dx*dx+dy*dy,o.z-h.z,b.ledges))
 }
}
const planted=JSON.stringify(w)
B.plant(w)
assert(JSON.stringify(w)===planted)
for(let i=0;i<60;i++)P.advance(w)
assert(w.basins.some(b=>b.cells.some(c=>c.anemone.context.sources?.seen)))
const loaded=JSON.parse(JSON.stringify(w))
for(let i=0;i<15;i++){P.advance(w);P.advance(loaded)}
assert(JSON.stringify(w)===JSON.stringify(loaded))
console.log('Recognition, training controls, credit window, retention, freeze, bounded private ratings, layout and replay passed')
