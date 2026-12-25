'use strict'
// Export a basin's geometry and initial driving field for PyTorch.
// Use COLONY_WIDTH=1440 for the wide world.
const E=require('./expanse-check.cjs'),L=require('./liquid'),H=require('./hydro')
const seed=process.argv[2]||'sound',index=Number(process.argv[3]||0)
const p=E.start('long',true,seed,'fork','tracks').basins[index]
if(!p)throw Error('Basin must be 0–4')
L.enable({basins:[p]})
const g=L.grid(p),ambient=L.forcing(p,g,H.ambient).map(q=>Array.from(q))
const result={seed,index,shape:[3,L.Z,L.Y,L.X],mask:g.mask.map(q=>Array.from(q)),ambient}
if(process.argv.includes('--test')){
 const pos=Array.from({length:180},(_,i)=>[(i*173)%(30*L.X)-20,(i*79)%720,(i*37)%181])
 Object.assign(result,{pos,frames:[]})
 for(let t=0;t<6;t++){
  const source={x:101+4*t,y:215,z:39,a:.17*t,pitch:.05*t,stroke:t}
  if(t)L.kick(p,source,{thrust:.8,dive:-.24})
  const kicks=p.liquid.kicks.slice()
  if(t)L.solve(p)
  const samples=pos.map(([x,y,z])=>Object.values(L.sample(p,{x,y,z})))
  result.frames.push({kicks,samples,div:p.liquid.residual.after})
 }
}
process.stdout.write(JSON.stringify(result))
