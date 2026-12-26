'use strict'
process.env.COLONY_SHAPES='1'
process.env.COLONY_WIDTH='1440'
const assert=require('node:assert/strict')
const F=require('./frontier'),E=require('./retina'),L=require('./food-looks'),Web=require('./food-web')
const w=F.start('looks-test'),p=w.basins[0]
assert.equal(L.food.length,10)
assert.equal(L.junk.length,5)
assert.equal(L.list.filter(k=>k.held).length,6)
assert([...L.food,...L.junk].every(i=>!L.list[i].held))
function check(p){
 assert(p.looks)
 for(const f of p.food){
  if(f.pod||f.bud!=null||f.orchard!=null||f.mineral)assert(f.look==null)
  else assert(L.food.includes(f.look)&&[f.scale,f.a,f.pitch,f.roll].every(Number.isFinite))
 }
 assert(Math.abs(Web.audit(p).error)<1e-5)
}
for(const b of w.basins)check(b)
for(let i=0;i<12;i++)F.advance(w)
for(const b of w.basins)check(b)
const c=structuredClone(p.cells[0])
Object.assign(c,{x:720,y:360,z:40,a:0,pitch:0,roll:0,age:180})
c.hydro.skin.contrast=.9
const tank={...p,sea:null,column:null,forest:null,ledges:{ocean:true,walls:[]},cells:[c],web:null,nests:null}
const scans=new Set()
for(const look of L.food){
 const f={x:740,y:360,z:40,look,kind:1,a:0,scale:1,roll:0,pitch:Math.PI/2}
 const actual=E.scan({...tank,food:[f]},c,100)
 assert.deepEqual(actual,E.scan({...tank,food:[{...f,payload:-17,kind:0}]},c,100))
 assert(actual.left.some(Boolean))
 scans.add(Buffer.from(actual.left).toString('base64'))
}
assert.equal(scans.size,10)
console.log('Only eligible looks spawned, energy balanced, 10 camera images distinct, hidden payoffs invisible')
