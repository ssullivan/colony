'use strict'
const {create}=require('./passage-study.cjs'),T=require('./passage'),K=require('./kelp')
const J=require('./judgment'),U=require('./undertow'),D=require('./digestion'),P=require('./plumes')
const R=require('./regions')
const seeds=['bladderwrack','gravel','cockle','cuttlefish','limpet','sandbank','grotto','mullet','goby','pipette','marl','rill']
function setup(seed,mode='cautious'){
 const w=P.enable(D.enable(J.enable(U.enable(create(seed,true)))),mode)
 for(const p of w.basins)K.garden(p)
 return w
}
// Compare rankings at the same locations and on the same animals, before
// any new bite. Truth is available to this scoring script alone.
function probe(p,stats){
 const off={...p,plumes:{mode:'sense'}}
 for(const c of p.cells){
  if(c.hunter)continue
  const i=R.zone(c),change=p.t-p.regions[i].since<64
  const values=[0,1,2].map(k=>R.nutrition(p,i,k))
  const full=[0,1,2].map(k=>D.estimate(p,c,k))
  const base=[0,1,2].map(k=>D.estimate(off,c,k))
  const score=x=>x>0?1:x<0?0:.5
  for(let a=0;a<3;a++)for(let b=0;b<3;b++)if(values[a]>0&&values[b]<0){
   const good=score(full[a]-full[b]),prior=score(base[a]-base[b])
   stats.pairs++;stats.correct+=good;stats.base+=prior
   if(change&&p.regions[i].cycles){stats.fresh++;stats.after+=good;stats.before+=prior}
  }
 }
}
function run(seed,mode){
 const w=setup(seed,mode),stats={seed,mode,pairs:0,correct:0,base:0,fresh:0,after:0,before:0}
 for(let t=1;t<=3000;t++){
  T.advance(w)
  if(t%25===0)for(const p of w.basins)probe(p,stats)
 }
 const sum=f=>w.basins.reduce((a,p)=>a+f(p),0)
 return {...stats,alive:sum(p=>p.cells.length),hunters:sum(p=>p.cells.filter(c=>c.hunter).length),
  births:sum(p=>p.births-54),bites:sum(p=>p.digestion.bites),bad:sum(p=>p.digestion.aversive),
  buds:sum(p=>p.forest.garden.eaten),travelers:w.travelers}
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(Object.keys(P.modes).map(mode=>run(process.argv[2],mode))))
 else{
  const launch=require('node:util').promisify(require('node:child_process').execFile)
  Promise.all(seeds.map(async seed=>{
   const {stdout}=await launch(process.execPath,[__filename,seed])
   const rows=JSON.parse(stdout)
   console.error(seed,rows.map(r=>r.alive))
   return rows
  })).then(rows=>console.log(JSON.stringify(rows.flat(),null,2)))
 }
}
module.exports={setup,seeds,probe,run}
