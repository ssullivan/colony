'use strict'
process.env.COLONY_WIDTH='1440'
const assert=require('node:assert/strict')
const F=require('./frontier'),P=require('./pond'),E=require('./retina'),Mind=require('./plastic-mind')
const w=F.start('eyes-open-01'),p=w.basins[0],c=structuredClone(p.cells[0])
Object.assign(c,{x:720,y:360,z:40,a:0,pitch:0,roll:0,age:180})
c.hydro.skin.contrast=.9
const m=c.plasticMind,u=m.unified
const food={x:752,y:360,z:40,kind:0,payload:8}
const tank={...p,sea:null,column:null,forest:null,ledges:{ocean:true,walls:[]},cells:[c],web:null,nests:null,food:[food]}
const scan=(objects=[food],opts={})=>E.scan({...tank,food:objects,...opts},c,144)
const fine=process.env.COLONY_GRAY!=='4',size=fine?65536:32768
const count=bits=>bits.reduce((n,b)=>n+(fine?b:(b>>4)+(b&15)),0)
const mid=scan()
for(const bits of [mid.left,mid.right]){
 assert.equal(bits.byteLength,size)
 assert(count(bits)>50)
}
assert.notDeepEqual(mid.left,mid.right)
assert.deepEqual(mid,scan([{...food,payload:-12,expires:0}]))
assert.deepEqual(scan([]),scan([{...food,x:690}]))
const five=Array.from({length:5},(_,i)=>({...food,y:344+i*8}))
assert.notDeepEqual(scan(five),scan(five.slice(0,4)))
assert.deepEqual(scan(five),scan([...five].reverse()))
// Solid geometry occludes at pixel level. A wall hides the object even
// when it remains inside the nominal sight radius.
const cover={ledges:{ocean:true,walls:[{boxes:[[730,732,330,390,0,80]]}]}}
assert.deepEqual(scan([food],cover),scan([],cover))
const sliver={ledges:{ocean:true,walls:[{boxes:[[730,731,354,359,0,80]]}]}}
const bare=scan([],sliver),partial=scan([food],sliver)
assert.deepEqual(partial.left,bare.left)
assert.notDeepEqual(partial.right,bare.right)
c.roll=.75;assert.notDeepEqual(mid,scan())
c.roll=0;c.pitch=.2;assert.notDeepEqual(mid,scan());c.pitch=0
c.hydro.skin.contrast=0;assert(count(scan().left)<count(mid.left));c.hydro.skin.contrast=.9
u.focus=[8,32]
const near=scan()
assert(count(near.left)<count(mid.left))
assert.deepEqual(near.right,mid.right)
u.focus=[32,128]
assert.deepEqual(scan().left,mid.left);assert.notDeepEqual(scan().right,mid.right)
u.focus=[32,32]
assert.deepEqual(scan(),mid)
const enc=E.encode(u.visual,mid,null,u.spatial)
assert.equal(enc.images.length,24)
assert(u.spatial)
const mirror=E.encode(u.visual,{left:mid.right,right:mid.left},null,u.spatial)
assert.deepEqual(enc.images.map((v,i)=>enc.images[i^1]),mirror.images)
// Exercise both pixel positions in a byte, including the bottom right pixel.
const white=new Uint8Array(size).fill(255),black=new Uint8Array(size)
assert(E.encode(u.visual,{left:white,right:black}).fields[0].every(x=>x>0))
for(const index of [0,7,8,255,256,65535]){
 const bits=black.slice()
 if(fine)bits[index]=255
 else bits[index>>1]=15<<((1-index%2)*4)
 const {images,fields}=E.encode(u.visual,{left:bits,right:black})
 assert.equal(fields[0].findIndex(Boolean),(index>>11)*32+((index&255)>>3))
 assert(images.some(Boolean)&&images.every((v,i)=>i%2===0||v===0))
}
// Use the real policy on an isolated swimmer. Changing only the unobserved
// payoff cannot affect the two exposures or the resulting command.
const pool={...tank,column:p.column}
m.genes.effectors.fill(0);m.genes.effectors[135]=1
u.lens.fill(0);u.lens[16]=-4;u.lens[33]=4
const before=JSON.stringify(m)
const a=P.decide(pool,c)
assert.equal(JSON.stringify(m),before)
assert.deepEqual(a,P.decide(pool,c))
assert.deepEqual(a.neural113,P.decide({...pool,food:[{...food,payload:-8}]},c).neural113)
assert.deepEqual(a.images,E.encode(u.visual,a.eyes,null,u.spatial).images)
assert.deepEqual(a.images.slice(0,6),a.neural113.raw.slice(0,6))
assert.notDeepEqual(a.neural113.motor,P.decide({...pool,food:[]},c).neural113.motor)
assert(a.neural113.lens.target[0]<9&&a.neural113.lens.target[1]>127)
assert.deepEqual(a.eyes.focus,[32,32])
Mind.commit(pool,c,a)
assert(u.focus[0]<32&&u.focus[1]>32)
assert.deepEqual(P.decide(pool,c).eyes.focus,u.focus)
assert.deepEqual(a.eyes.focus,[32,32])
const pop=p.cells.slice()
for(let i=0;i<24;i++)P.step(p)
assert(pop.some(f=>f.plasticMind.unified.lensLessons>0))
assert(pop.some(f=>f.plasticMind.unified.spatial.blend.some((v,i)=>v!==f.plasticMind.genes.blend[i])))
for(const key of ['lens','visual']){
 const changed=pop.filter(f=>f.plasticMind.unified[key].some((v,i)=>v!==f.plasticMind.genes[key][i]))
 assert(changed.length>0,key)
 console.log('Changed private',key,'weights in',changed.length,'of',pop.length)
}
console.log('Packed stereo, occlusion, independent focus, private updates and steering passed')
