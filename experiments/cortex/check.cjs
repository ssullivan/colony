'use strict'
const assert=require('node:assert/strict')
if(!process.argv[2]){
 for(const mode of ['conv-12','attention-12','hybrid-12','hybrid-24','hybrid-48','sparse-12']){
  require('node:child_process').execFileSync(process.execPath,[__filename,mode],{stdio:'inherit'})
 }
 process.exit()
}
process.env.COLONY_WIDTH='1440'
delete process.env.COLONY_CONES
const [mode,width]=process.argv[2].split('-')
process.env.COLONY_CORTEX=mode;process.env.COLONY_FEATURES=width
const V=require('../../visual-cortex'),P=require('../../pond'),F=require('../../frontier'),T=require('../../eye-trace')
const p=F.start('unified-check').basins[0],c=p.cells[0],u=c.plasticMind.unified,net=u.spatial.cortex
assert.equal(net.mode,mode)
assert.equal(u.projections[0].length,32*(2*width+1))
const before=structuredClone(net)
for(let i=0;i<14;i++)P.step(p)
const a=P.decide(p,c),f=a.fields[0]
assert.equal(T.trace(u,a).length,+width*2)
assert.equal(net.steps,13)
assert.equal(net.predict.length,16*(a.neural113.motor.length+1+Number(width)))
assert.equal(c.temporal.memory.length,48)
assert.equal(a.neural113.scene.s.winners.length,104)
assert(Math.abs(f.vc.gain.reduce((s,x)=>s+x,0)-64)<1e-8)
assert(net.error>0)
const bypass=mode==='hybrid'||mode==='sparse'
const names=['first','second','read',...mode==='conv'?[]:['salience'],...bypass?['path']:[]]
for(const k of [...names,'predict',...net.sparse?['sparse']:[]]){
 assert.notDeepEqual(net[k],before[k],k)
 assert(net[k].every(Number.isFinite))
}
const snapshot=structuredClone(net)
const field={grid:Array.from({length:1024},(_,i)=>.002*(i%9+1)),detail:Array.from({length:4096},(_,i)=>.003*Math.sin(i))}
const direct=Array.from({length:12},(_,i)=>bypass?.04*i:0)
const ds=Array.from({length:+width},(_,i)=>Math.cos(i*.47))
const loss=()=>V.forward(net,field,direct).reduce((s,v,i)=>s+v*ds[i],0)
loss()
const g=V.gradients(net)
V.backprop(net,field,ds,g)
for(const name of names){
 const k=g[name].reduce((b,v,i)=>Math.abs(v)>Math.abs(g[name][b])?i:b,0)
 const old=net[name][k],h=1e-5
 net[name][k]=old+h;const hi=loss()
 net[name][k]=old-h;const lo=loss()
 net[name][k]=old
 assert(Math.abs(g[name][k])>1e-9&&Math.abs((hi-lo)/(2*h)-g[name][k])<1e-6,name)
}
assert.deepEqual(net,snapshot)
const restored=structuredClone(p)
assert.deepEqual(P.decide(restored,restored.cells[0]).images,a.images)
P.step(restored);P.step(p)
assert.deepEqual(restored.cells[0].plasticMind.unified.spatial.cortex,net)
c.due=p.t+1
P.step(p)
const child=p.cells.find(x=>x.parent===c.id).plasticMind.unified.spatial.cortex
assert(child.mode===mode&&child.steps===0&&!child.predict.some(Boolean))
assert.notEqual(net.read,child.read)
if(net.sparse)assert.notEqual(net.sparse,child.sparse)
console.log(mode,width,'gradients, learning, inheritance and replay passed')
