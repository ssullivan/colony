'use strict'
// Alternate which engine goes first. Means and medians are cumulative.
if(!process.argv[2])throw Error('Pass the path to an unpacked a97dbfb tree')
delete process.env.COLONY_CONES
delete process.env.COLONY_SHAPES
process.env.COLONY_WIDTH='1440'
const path=require('node:path'),fs=require('node:fs')
const engines=[process.argv[2],__dirname].map(dir=>{
 const load=f=>require(path.resolve(dir,f))
 const F=load('frontier'),R=load('rivals'),I=load('intercept'),P=load('patient'),E=load('retina')
 E.install(new WebAssembly.Module(fs.readFileSync(path.resolve(dir,'optics.wasm'))),false)
 return {make:seed=>R.shared(I.enable(P.enable(F.start(seed),'learn','learn'),108)),advance:F.advance}
})
const vals=[[],[]]
for(const seed of ['unified-open-01','unified-open-02','unified-open-03']){
 const w=engines.map(e=>e.make(seed))
 for(let t=0;t<48;t++)for(const i of t%2?[0,1]:[1,0]){
  const start=performance.now()
  engines[i].advance(w[i])
  if(t>=16)vals[i].push(performance.now()-start)
 }
 console.log(seed,vals.map(x=>x.reduce((a,b)=>a+b,0)/x.length),vals.map(x=>x.slice().sort((a,b)=>a-b)[x.length/2]))
}
