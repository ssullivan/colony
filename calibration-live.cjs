'use strict'
const T=require('./temporal'),D=require('./dreaming')
const runs=[]
const seeds=['dune','moss','fjord','alder','rain','cliff']
for(const seed of seeds)for(const mode of ['original','calibrated','travel','planner']){
 const p=T.create(seed,true,'dream')
 if(mode==='travel')for(const c of p.cells)c.mind.plan=true
 else if(mode!=='original')D.calibrate(p,mode==='planner')
 while(p.cells.length&&p.t<14400)T.step(p)
 const r={seed,mode,ticks:p.t,alive:p.cells.length,births:p.serial-36}
 runs.push(r)
 console.error(seed,mode,r.alive,r.births)
}
console.log(JSON.stringify(runs,null,2))
