'use strict'
process.env.COLONY_WIDTH='1440'
process.env.COLONY_CONES='1'
const assert=require('node:assert/strict')
const F=require('./frontier'),P=require('./pond'),E=require('./retina'),S=require('./spectral')
const Web=require('./food-web')
const w=F.start('prism-01'),p=w.basins[0],c=structuredClone(p.cells[0])
Object.assign(c,{x:720,y:360,z:40,a:0,pitch:0,roll:0,age:180})
c.hydro.skin.contrast=.9
const m=c.plasticMind,u=m.unified
const food={x:752,y:360,z:40,kind:0,payload:8}
const tank={...p,sea:null,column:null,forest:null,ledges:{ocean:true,walls:[]},cells:[c],web:null,nests:null,food:[food]}
const scan=(objects=[food],opts={})=>E.scan({...tank,food:objects,...opts},c,144)
const count=bits=>bits.reduce((n,b)=>n+b.toString(2).split('1').length-1,0)
const channel=peak=>({peak,width:30,gain:1})
const blue=channel(455),green=channel(535),red=channel(625)
const parent=[[red,blue],[green]]
assert.deepEqual(S.inherit(901,parent),S.inherit(901,parent))
const offspring=Array.from({length:256},(_,i)=>S.inherit(i,parent))
assert(offspring.every(g=>g.every(row=>row.length>=1&&row.length<=4)))
assert(offspring.some(g=>g[0].length!==parent[0].length))
assert(offspring.some(g=>g[0][0].peak!==red.peak))
assert(S.fee(parent)>S.fee([[blue],[green]]))
assert(S.filter(blue,[[1,1,1]],.5,0).transmission[60]>S.filter(red,[[1,1,1]],.5,0).transmission[60])
assert(S.filter({...blue,gain:1.5},[[1,1,1]],.05,0).transmission[60]>S.filter(blue,[[1,1,1]],.05,0).transmission[60])
const original=structuredClone(m.genes.cones)
m.genes.cones=[[red,green,blue],[blue,red]]
const mid=scan()
assert.equal(mid.left.length,3*8192)
assert.equal(mid.right.length,2*8192)
assert.deepEqual(mid,scan([{...food,payload:-10,expires:0}]))
assert.deepEqual(mid,scan())
const bands=planes=>Array.from({length:planes.length/8192},(_,i)=>planes.subarray(i*8192,(i+1)*8192))
const lit=bands(mid.left).map(count)
assert(lit[1]>lit[0]&&lit[1]>lit[2],JSON.stringify(lit))
const a=E.encode(u.visual,mid)
assert.equal(a.images.length,24)
const changed=structuredClone(mid)
changed.left.fill(0,8192,16384)
const b=E.encode(u.visual,changed)
for(let i=0;i<24;i++){
 if(i%6===2)assert.notEqual(a.images[i],b.images[i])
 else assert.equal(a.images[i],b.images[i])
}
const copy=u.visual.slice()
E.train(copy,a.fields,a.images,Array(24).fill(0).map((_,i)=>+(i===2)))
assert(copy.some((v,i)=>v!==u.visual[i]))
assert(copy.every((v,i)=>i>=1024&&i<2048||v===u.visual[i]))
assert.deepEqual(m.genes.visual,u.visual)
assert(m.genes.cones[0].every(cone=>Object.keys(cone).length===3))
m.genes.cones=original
for(let t=0;t<16;t++)P.step(p)
const active=p.cells.filter(f=>f.plasticMind.unified.visual.some((v,i)=>v!==f.plasticMind.genes.visual[i]))
assert(active.length>0)
assert(Math.abs(Web.audit(p).error)<1e-5)
console.log('Founder counts',w.basins.flatMap(q=>q.cells).reduce((a,f)=>{for(const eye of f.plasticMind.genes.cones)a[eye.length-1]++;return a},[0,0,0,0]))
console.log('625, 535 and 455 nm planes (lit pixels)',lit,'live encoders updated',active.length,'of',p.cells.length)
console.log('Color optics, heredity, raw planes, independent channel learning, payoff isolation and energy passed.')
