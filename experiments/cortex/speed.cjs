'use strict'
// Run from the repository root in an otherwise idle environment.
const {execFileSync}=require('node:child_process')
const fs=require('node:fs')
if(!process.argv[2]){
 const modes=['direct-12','hybrid-12','sparse-12','hybrid-24','hybrid-48','conv-12','attention-12'],out=[]
 for(let i=0;i<3;i++){
  for(const mode of modes)out.push(JSON.parse(execFileSync(process.execPath,[__filename,mode,String(i+1)])))
  modes.push(modes.shift())
 }
 console.log(JSON.stringify(out,null,2))
}else{
 const [mode,id]=process.argv.slice(2)
 process.env.COLONY_WIDTH='1440'
 process.env.COLONY_GRAY='8'
 ;[process.env.COLONY_CORTEX,process.env.COLONY_FEATURES]=mode.split('-')
 delete process.env.COLONY_CONES
 delete process.env.COLONY_SHAPES
 const E=require('../../retina'),F=require('../../frontier')
 E.install(new WebAssembly.Module(fs.readFileSync(require.resolve('../../optics.wasm'))),false)

 const w=F.start('eye-speed-'+id)
 const bytes=require('node:v8').serialize(w.basins[0].cells[0].plasticMind).length
 const encode=E.encode
 let encoderMs=0,steps=0
 E.encode=(...args)=>{
  const start=performance.now(),a=encode(...args)
  encoderMs+=performance.now()-start;steps++
  return a
 }
 for(let i=0;i<16;i++)F.advance(w)
 encoderMs=steps=0
 const start=performance.now()
 for(let t=0;t<32;t++)F.advance(w)
 console.log(JSON.stringify({mode,id,bytes,steps,ms:(performance.now()-start)/32,encode:encoderMs/steps}))
}
