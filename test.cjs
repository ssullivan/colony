const assert=require('node:assert/strict')
const {pond,step}=require('./pond.js')
function run(p,ticks){
 for(let i=0;i<ticks;i++)step(p)
 return p
}
const a=run(pond('delta'),500)
const restored=JSON.parse(JSON.stringify(a))
assert.equal(JSON.stringify(run(restored,500)),JSON.stringify(run(a,500)))
assert.equal(JSON.stringify(a),JSON.stringify(run(pond('delta'),1000)))
const barren=pond('barren')
barren.supply=0
assert.equal(run(barren,5000).cells.length,0)
for(const seed of ['delta','reed','fern','lake','sand']){
 const p=run(pond(seed),20000)
 assert(p.cells.length>0)
 assert(p.births>54)
 assert(p.history.length<=151)
 for(const c of p.cells){
  assert(c.g.every(x=>x>=0&&x<=1))
  assert(c.x>=0&&c.x<960&&c.y>=0&&c.y<720)
 }
 console.log(seed,p.cells.length,'swimmers after 200 days')
}
