'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
process.env.COLONY_WIDTH='1440'
delete process.env.COLONY_CONES
const F=require('../../frontier'),P=require('../../pond'),E=require('../../retina')
const Trace=require('../../eye-trace'),S=require('./sparse.cjs'),fine=process.env.COLONY_GRAY==='8'
const p=F.start('eye-control').basins[0],c=p.cells[0],u=c.plasticMind.unified
const id=c.id,ref=structuredClone(p)
const light=new Uint8Array(fine?65536:32768).fill(255),max=fine?255:15
assert(E.graySums(light).every(s=>s===64*max))
const eyes=E.scan(p,c,144)
assert.equal(eyes.left.length,light.length)
E.install(new WebAssembly.Module(fs.readFileSync(require.resolve('../../optics.wasm'))),false)
assert.deepEqual(E.scan(p,c,144),eyes)
const a=P.decide(p,c)
assert.deepEqual(Trace.trace(u,a).map(r=>r.output),a.images)
const blank=P.decide(p,c,null,undefined,undefined,Array.from({length:24},(_,i)=>i))
assert(blank.images.every(v=>v===0))
assert.deepEqual(a.eyes,blank.eyes)
assert.deepEqual(p,ref)
const obs={deposits(){},decision(b,f,q){
 if(f.id===id){
  const redo=P.decide(b,f)
  assert.deepEqual(redo.eyes,q.eyes)
  assert.deepEqual(redo.neural113.motor,q.neural113.motor)
  assert.deepEqual(Trace.trace(u,q).map(r=>r.output),q.images)
 }
}}
P.step(p,null,obs);P.step(ref)
assert.deepEqual(p,ref,'diagnosis changed the world')
const ctrl=S.create(17)
const dark={grid:Array(1024).fill(0),detail:[]}
assert.equal(ctrl.expand(dark).wins.length,0)
const grid=Array.from({length:1024},(_,i)=>(i+1)/4096)
const detail=Float32Array.from({length:4096},(_,i)=>Math.sin(i)/132)
const inputs=grid.flatMap((v,j)=>[v,...detail.slice(j*4,j*4+4).map(x=>4*x)])
const sorted=[]
for(let i=0;i<S.cells;i++){
 const ids=ctrl.links.slice(i*12,(i+1)*12)
 assert.equal(new Set(Array.from(ids,Math.abs)).size,12)
 sorted.push([i,ids.reduce((s,v)=>s+Math.sign(v)*inputs[Math.abs(v)-1],0)])
}
const win=ctrl.expand({grid,detail}).wins
assert.equal(win.length,164)
assert.deepEqual(new Set(win),new Set(sorted.sort((a,b)=>b[1]-a[1]).slice(0,164).map(x=>x[0])))
const ex=S.install('both'),school=F.start('eye-training').basins[0]
const [one,two]=school.cells.map(f=>f.plasticMind.unified)
const readout=ex.states.get(one.visual),other=ex.states.get(two.visual)
const state=readout.w.slice(),sibling=other.w.slice()
const pair=E.encode(one.visual,{left:light,right:light},null,one.spatial)
const active=new Set(pair.fields[0].sparse.wins)
E.train(one.visual,pair.fields,pair.images,Array(24).fill(.1),one.spatial)
assert.notDeepEqual(state,readout.w)
assert(readout.gain.some(x=>x!==1))
for(let i=0;i<state.length;i++)if(state[i]!==readout.w[i])assert(active.has(Math.floor(i/12)))
assert.deepEqual(sibling,other.w)
ex.restore()
console.log(max+1,'shades, exact replay, stable world, sparse winners, private learning and Wasm passed')
