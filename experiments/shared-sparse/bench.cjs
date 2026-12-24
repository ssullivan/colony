'use strict'
const fs=require('node:fs'),path=require('node:path')
const {model}=require('./model.cjs')
const {seeds,labels}=require('./record.cjs')
const {rows}=JSON.parse(fs.readFileSync(path.join(process.argv[2],seeds[0]+'.json'),'utf8'))
const frames=rows.flatMap(r=>r.frames).slice(0,512)
const arms=['rich512','rich2048','fixed26']
const times=arms.map(()=>[])
let total=0
const models=arms.map(a=>model(a,rows[0].wires))
// Equal traces and wiring within the first bank. Touch all learned
// outputs once, then rotate order and read all heads in each sample.
for(const m of models){
 const code=m.code(frames[0])
 for(let i=0;i<labels.length;i++)m.update(code,i,.25)
}
const count=4*frames.length
for(let round=0;round<12;round++)for(let j=0;j<arms.length;j++){
 const i=(j+round)%arms.length,m=models[i]
 const start=process.cpuUsage()
 for(let loop=0;loop<4;loop++)for(const f of frames){
  const code=m.code(f)
  for(let k=0;k<labels.length;k++)total+=m.read(code,k)
 }
 const d=process.cpuUsage(start)
 if(round>=3)times[i].push((d.user+d.system)/count)
}
if(!Number.isFinite(total)||total===0)throw Error('Invalid timing')
console.error(process.version,process.platform,process.arch,require('node:os').cpus()[0].model,'observed',total)
const result=arms.map((arm,i)=>{
 const units=arm==='rich512'?512:2048,winners=arm==='rich2048'?104:26
 // Packed storage for one signed index per byte and seven Float64
 // outputs. Excludes container objects, scratch arrays and copies.
 return {arm,units,winners,bytes:units*(6+8*labels.length),us:+times[i].sort((a,b)=>a-b)[4].toFixed(2)}
})
console.log(JSON.stringify(result,null,1))
