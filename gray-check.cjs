'use strict'
process.env.COLONY_WIDTH='1440'
delete process.env.COLONY_CONES
const assert=require('node:assert/strict')
const E=require('./retina'),F=require('./frontier'),P=require('./pond')
const p=F.start('gray-orientation').basins[0]
const fine=process.env.COLONY_GRAY!=='4'
const make=()=>new Uint8Array(fine?65536:32768)
function set(bytes,x,y,v){
 const i=y*256+x
 if(fine)bytes[i]=v
 else bytes[i>>1]|=v<<((1-i%2)*4)
}
// Vertical and horizontal bars are identical under the old patch statistic.
const vertical=make(),horizontal=make()
for(let j=0;j<8;j++)for(let i=0;i<8;i++){
 set(vertical,120+i,128+j,i<3?11:0)
 set(horizontal,120+i,128+j,j<3?11:0)
}
assert.deepEqual(E.graySums(vertical),E.graySums(horizontal))
assert.equal(E.graySums(vertical)[527],264)
const left={left:vertical,right:make(),focus:[32,32]}
const right={...left,left:horizontal}
const ramp=make()
for(let i=0;i<(fine?256:16);i++)set(ramp,i,0,i)
set(ramp,255,255,15)
if(fine)assert.deepEqual([...ramp.slice(0,256)],Array.from({length:256},(_,i)=>i))
else assert.deepEqual([...ramp.slice(0,8)],[1,35,69,103,137,171,205,239])
assert.equal(E.graySums(ramp)[1023],15)
assert.throws(()=>E.graySums(new Uint8Array(8192)))
const original=E.scan
for(const hunter of [false,true]){
 const c=structuredClone(p.cells.find(f=>!!f.hunter===hunter)),m=c.plasticMind,u=m.unified
 const predict=eyes=>E.encode(u.visual,eyes,null,u.spatial)
 assert.deepEqual(E.encode(u.visual,left),E.encode(u.visual,right))
 const a=predict(left),b=predict(right)
 assert.deepEqual(a.fields[0].grid,b.fields[0].grid)
 assert.notDeepEqual(a.fields[0].detail,b.fields[0].detail)
 assert.notDeepEqual(a.images,b.images)
 assert(a.images.every((v,i)=>i%2===0||v===0))
 const flat=make().fill(0x77)
 assert(predict({...left,left:flat}).fields[0].detail.every(v=>Math.abs(v)<1e-7))
 // Check the local blend and spatial projection gradients against finite
 // differences at fixed features, with the same patch active in both eyes.
 const stereo={...left,right:horizontal},t=predict(stereo)
 const grad=t.images.map((_,i)=>i===0?.73:i===1?-.32:0)
 const loss=()=>predict(stereo).images.reduce((s,v,i)=>s+v*grad[i],0)
 const updated=structuredClone(u)
 E.train(updated.visual,t.fields,t.images,grad,updated.spatial)
 for(const [before,after,k] of [[u.visual,updated.visual,527],
   ...Array.from({length:4},(_,j)=>[u.spatial.blend,updated.spatial.blend,j])]){
  const old=before[k],step=1e-5
  before[k]=old+step;const hi=loss()
  before[k]=old-step;const lo=loss()
  before[k]=old
  assert(Math.abs((hi-lo)/(2*step)-(after[k]-old)/.012)<1e-7)
 }
 // Wake each copy in the test only. Substitute raw pixels, leaving every
 // other sensation and the two views' patch brightness unchanged.
 m.genes.effectors.fill(0);m.genes.effectors[135]=1
 const probe=eyes=>{
  try{E.scan=()=>eyes;return P.decide(p,c)}
  finally{E.scan=original}
 }
 const first=probe(left),second=probe(right)
 assert.notDeepEqual(first.neural113.motor,second.neural113.motor)
 u.spatial.blend.fill(0)
 assert.deepEqual(probe(left).neural113.motor,probe(right).neural113.motor)
 console.log(hunter?'Hunter':'Grazer','equal-brightness rotation reached steering and vanished when detail was silenced')
}
console.log('Grayscale packing, patch layout, filter gradients and steering passed')
