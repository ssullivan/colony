const {create,advance}=require('./ecosystems')
const {profiles}=require('./changing')
const [seed='delta',days=12,count=1,cost=1,variants=1,adapt=0]=process.argv.slice(2)
for(let r=0;r<count;r++)for(const name of Object.keys(profiles)){
 const p=create(seed,name,+cost,r,!!+variants,!!+adapt)
 const result=advance(p,100*days)
 console.log(p.seed,name,p.t/100,...result.map(g=>[g.n,g.births,g.founders,Math.round(g.intake*100/g.ticks)].join('/')))
}
