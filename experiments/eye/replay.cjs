'use strict'
// Re-read the same fixed challenge exposures after private learning.
// Each Node process advances one isolated school without labels or tutoring.
process.env.COLONY_WIDTH='1440'
delete process.env.COLONY_CONES
delete process.env.COLONY_SHAPES
const fs=require('node:fs'),assert=require('node:assert/strict')
const [id,mode,dir]=process.argv.slice(2),path=dir+'/'+id
const F=require('../../frontier'),E=require('../../retina'),P=require('../../pond')
E.install(new WebAssembly.Module(fs.readFileSync(require.resolve('../../optics.wasm'))),false)
if(mode!=='normal')require('./sparse.cjs').install(mode)
const p=F.start('eye-practice-'+id).basins[0],c=p.cells[0],u=c.plasticMind.unified
const raw=fs.readFileSync(path+'.eyes'),output=fs.openSync(path+'.'+mode,'w')
const size=raw.length/(960*2)
assert.equal(size,require('../../spectral').grayBits*8192,'Use the same COLONY_GRAY precision as the recording')
function record(){
 const values=new Float32Array(24*960)
 for(let i=0;i<960;i++){
  const k=i*2*size,eyes={left:raw.subarray(k,k+size),right:raw.subarray(k+size,k+2*size)}
  values.set(E.encode(u.visual,eyes,null,u.spatial).images,24*i)
 }
 fs.writeSync(output,Buffer.from(values.buffer))
}
record()
for(let t=0;t<257;t++)P.step(p)
assert.equal(u.lessons,256)
record()
fs.closeSync(output)
