'use strict'
process.env.COLONY_WIDTH='1440'
const assert=require('node:assert/strict'),F=require('./frontier'),T=require('./passage'),K=require('./kelp'),web=require('./food-web')
const w=F.start('delta'),[reef,blue]=w.basins
const ids=w.basins.flatMap(p=>p.cells.map(c=>c.id))
assert.equal(ids.length,40)
assert.equal(new Set(ids).size,40)
assert.equal(F.count,512)
assert.equal(F.adjacent(31,0),0)
assert.equal(F.adjacent(0,3),480)
assert.equal(blue.basin.kind,5)
assert.equal(blue.ledges.walls.length,0)
assert.equal(blue.orchard.beds.length,0)
function cover(b){
 let covered=0,total=0
 for(let x=5;x<1440;x+=10)for(let y=5;y<720;y+=10)for(let z=5;z<180;z+=10){
  if(K.density(b,{x,y,z})>=.12)covered++
  total++
 }
 return covered/total
}
const openCover=cover(blue),reefCover=cover(reef)
console.log({openCover,reefCover})
assert(openCover>0&&openCover<reefCover/10)
assert(w.basins.every(b=>b.cells.every(c=>c.deep&&c.temporal.g.type===4&&c.plasticMind.unified)))
const balanced=()=>{for(const p of [...w.basins,...Object.values(w.ocean.rest)])assert(Math.abs(web.audit(p).error)<1e-5)}
const c=blue.cells[0],weights=c.fly,energy=c.e,age=c.age
const start=blue.basin.id,first=F.adjacent(start,0)
const records=c.places.records
c.nest.load=0
const shell=blue.nests.objects[0]
shell.held=c.id;shell.settled=false
function cross(p,dx,dy){
 c.x=dx>0?1439:1;c.y=dy>0?719:1;c.z=19
 const before=F.snapshot(w)
 c.x=dx>0?1:dx<0?1439:1;c.y=dy>0?1:dy<0?719:1
 const moves=w.ocean.moves
 F.exchange(w,before)
 assert.equal(w.ocean.moves,moves+1)
 const dst=w.basins.find(b=>b.cells.includes(c))
 assert(dst&&dst!==p)
 assert.equal(dst.nests.objects[c.nest.load],shell)
 assert.equal(c.fly,weights)
 assert.equal(c.e,energy);assert.equal(c.age,age)
 assert.equal(w.basins.filter(p=>p.liquid).length,3)
 balanced()
 return dst
}
const newPlace=cross(blue,1,0)
assert.equal(newPlace.basin.id,first)
assert.equal(newPlace.cells.length,1)
const marker=newPlace.nests.objects[0];marker.author=372
const back=cross(newPlace,-1,0)
assert.equal(back,blue)
assert.equal(c.places.records,records)
assert.equal(w.ocean.rest[first],newPlace)
assert(!newPlace.field&&!newPlace.liquid)
const again=cross(blue,1,0)
assert.equal(again.nests.objects[0].author,372)
assert.equal(w.ocean.visited[first].visits,2)
assert.equal(cross(cross(again,0,-1),0,1),again)
assert.equal(cross(cross(again,1,1),-1,-1),again)
cross(again,-1,0)
const pods=again.food.filter(o=>o.pod)
assert(pods.length)
const preview=F.discover(w,first,975)
assert.deepEqual(preview.food.filter(o=>o.pod),pods)
assert(preview.web.shoal.fish.length)
assert.equal(preview.nests.objects[0].author,372)
assert(preview.food.every(o=>o.expires>975))
assert(Math.abs(web.audit(preview).error)<1e-5)
const fresh=F.start('delta')
assert.deepEqual(F.discover(fresh,first,20).ledges.relief,preview.ledges.relief)
const scout=fresh.basins[1].cells[0]
Object.assign(scout,{x:1439.95,y:340,z:45,a:0})
scout.body.vx=4
T.advance(fresh)
assert.equal(scout.age,1)
assert(fresh.basins.some(b=>b.basin.id===first&&b.cells.includes(scout)))
assert(fresh.basins.every(b=>b.t===1))
const copy=structuredClone(fresh)
copy.focus=1
for(let i=0;i<18;i++){T.advance(fresh);T.advance(copy)}
assert.equal(JSON.stringify(copy.basins),JSON.stringify(fresh.basins))
assert.deepEqual(copy.ocean,fresh.ocean)
console.log('Open water, four edges, diagonal travel, dormancy, energy, carried shells, identity, one stroke and deterministic replay passed')
// Compare the optimized signal transport with a full grid on the same flow.
const C=require('./column'),a=structuredClone(reef),b=structuredClone(reef)
delete b.basin.id
for(let i=0;i<6*C.N;i+=211)a.field[i]=b.field[i]=.82
for(let t=0;t<4;t++){
 C.mix(a);C.mix(b)
 assert.deepEqual(a.field,b.field)
}
console.log('Sparse signal transport matches the full grid')
if(process.argv.includes('--chart')){
 const test=F.start('delta'),kinds=new Set()
 for(let id=0;id<F.count;id++){
  const p=F.discover(test,id,300)
  assert.equal(p.cells.length,0);assert.equal(p.reef86.beds.length,24)
  assert(Math.abs(web.audit(p).error)<1e-5)
  kinds.add(p.basin.kind)
 }
 assert.equal(kinds.size,8)
 console.log('All 512 addresses generated with balanced energy and all eight habitats')
}
