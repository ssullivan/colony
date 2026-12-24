'use strict'

const T=require('./temporal'),S=require('./skepticism'),D=require('./dreaming')
const seeds=require('./skeptic-trial').seeds
const worlds=['seasons','shift','steady'],runs=[]
const modes=['adaptive','redraw','evolving']
function run(seed,world,mode){
 const p=S.equip(D.calibrate(T.create(seed,true,'dream',2,world),true),mode)
 let livingTicks=0,alarms=0
 while(p.cells.length&&p.t<14400){
  livingTicks+=p.cells.length
  T.step(p)
  for(const c of p.cells)if(c.mind.reason.last===c.age)alarms++
 }
 return {seed,world,mode,ticks:p.t,living:p.cells.length,births:p.serial-36,livingTicks,alarms,
  maxGeneration:Math.max(0,...p.cells.map(c=>c.gen)),
  founders:p.founderTraits??null,final:S.mean(p.cells)}
}
if(process.argv[2]){
 const world=process.argv[2]
 if(!worlds.includes(world))throw Error('Unknown habitat')
 for(const seed of seeds)for(const mode of modes){
  const r=run(seed,world,mode)
  runs.push(r)
  console.error(seed,world,mode,r.living,r.births)
 }
 console.log(JSON.stringify(runs))
}else{
 // The three independent world schedules can run concurrently.
 const {execFile}=require('node:child_process')
 const launch=require('node:util').promisify(execFile)
 Promise.all(worlds.map(world=>launch(process.execPath,[__filename,world]))).then(files=>{
  console.log(JSON.stringify(files.flatMap(f=>JSON.parse(f.stdout)),null,2))
 })
}
