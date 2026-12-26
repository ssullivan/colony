'use strict'
// Run against an unpacked reference checkout, in this exact Node runtime.
// Each pair alternates run order and takes a structured-clone trip midway.
process.env.COLONY_WIDTH='1440'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {isDeepStrictEqual:same}=require('node:util')
const ref=process.argv[2],ticks=+(process.argv[3]||64)
if(!ref)throw Error('Pass a path to an unpacked reference tree')
function engine(dir,fast){
 const load=file=>require(path.resolve(dir,file))
 const F=load('frontier'),R=load('rivals'),I=load('intercept'),P=load('patient'),E=load('retina')
 if(fast&&!process.env.COLONY_CONES)E.install(new WebAssembly.Module(fs.readFileSync('optics.wasm')),false)
 return {make:seed=>R.shared(I.enable(P.enable(F.start(seed),'learn','learn'),108)),advance:F.advance}
}
const variants=[engine(ref,false),engine('.',true)]
function compare(a,b,where){
 for(const key of ['id','left','right','focus','command','motor','branch','images']){
  if(!same(a[key],b[key]))throw Error(where+' fish '+a.id+' differs in '+key)
 }
}
assert.throws(()=>compare({id:1,left:Uint8Array.of(1)},{id:1,left:Uint8Array.of(0)},'control'),/differs in left/)
for(const seed of (process.argv.slice(4).length?process.argv.slice(4):['unified-open-01','unified-open-02','unified-open-03'])){
 const worlds=variants.map(v=>v.make(seed)),ms=[[],[]],cpu=[[],[]]
 let decisions=0
 for(let tick=1;tick<=ticks;tick++){
  const stream=[[],[]]
  for(let j=0;j<2;j++){
   const k=(j+tick)%2,usage=process.cpuUsage(),start=performance.now()
   variants[k].advance(worlds[k],(_,c,a)=>{
    const q=a.neural113
    stream[k].push({id:c.id,...a.eyes,command:q.lens.target,motor:q.motor,branch:q.alternatives?.chosen,images:a.images})
   })
   if(tick>16){
    ms[k].push(performance.now()-start)
    const time=process.cpuUsage(usage)
    cpu[k].push((time.user+time.system)/1000)
   }
  }
  const where=seed+' tick '+tick
  assert.equal(stream[0].length,stream[1].length,where)
  stream[0].forEach((a,i)=>compare(a,stream[1][i],where))
  decisions+=stream[0].length
  if(tick===Math.floor(ticks/2)||tick===ticks){
   for(const key of Object.keys(worlds[0]))assert(same(worlds[0][key],worlds[1][key]),where+' world.'+key)
   if(tick<ticks)for(let k=0;k<2;k++)worlds[k]=structuredClone(worlds[k])
  }
 }
 assert(decisions>0)
 console.log({seed,ticks,decisions,cpuMs:cpu.map(v=>v.reduce((a,b)=>a+b,0)/v.length),meanMs:ms.map(v=>v.reduce((a,b)=>a+b,0)/v.length)})
}
