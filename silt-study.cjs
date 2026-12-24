'use strict'
const {create,seeds}=require('./imagination-study.cjs'),T=require('./passage'),S=require('./silt')
function run(seed,mode){
 const w=S.enable(create(seed,'full'),mode)
 let ticks=0,distress=0
 for(let i=0;i<3000;i++){
  T.advance(w)
  for(const p of w.basins)for(const c of p.cells){
   ticks++
   distress+=+(c.body.distress>.12)
  }
 }
 const sum=f=>w.basins.reduce((n,p)=>n+f(p),0)
 const alive=sum(p=>p.cells.length),births=sum(p=>p.births-54)
 const row={seed,mode,ticks,distress,alive,births,deaths:108+births-alive,hunters:sum(p=>p.cells.filter(c=>c.hunter).length)}
 for(const k of ['attempts','kelp','offered','preferred','lifted','settled','exposed','eaten','shared','restored'])row[k]=sum(p=>p.silt[k])
 for(const {silt:b} of w.basins){
  const mass=b.sand.reduce((n,v)=>n+v,0)+b.clouds.reduce((n,o)=>n+o.mass,0)
  if(Math.abs(mass-b.sand.length)>1e-8||b.eaten>b.exposed||b.shared>b.eaten)throw Error('Broken transfer')
 }
 return row
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(Object.keys(S.names).map(mode=>run(process.argv[2],mode))))
 else{
  const launch=require('node:util').promisify(require('node:child_process').execFile)
  Promise.all(seeds.map(async seed=>{
   const rows=JSON.parse((await launch(process.execPath,[__filename,seed])).stdout)
   console.error(seed,rows.map(r=>r.alive))
   return rows
  })).then(rows=>console.log(JSON.stringify(rows.flat(),null,2)))
 }
}
module.exports={run}
