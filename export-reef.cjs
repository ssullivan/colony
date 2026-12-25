'use strict'
// Read one saved sea as JSON on stdin, or generate a fresh training layout.
const W=require('./tank-width'),H=require('./habitat')
const saved=process.argv[2]==='--stdin'
const w=saved?JSON.parse(require('node:fs').readFileSync(0,'utf8')):
 require('./expanse-check.cjs').start('long',true,process.argv[2]||'delta',true)
if(!w.basins?.every(p=>p.ledges?.relief&&p.sea))throw Error('Expected a Combined sea with relief')
const width=w.basins[0].sea.oxygen.length/(12*6)*60
if(!saved&&width!==W)throw Error('Bad width')
console.log(JSON.stringify({width,height:720,depth:180,rocks:H.rocks,basins:w.basins.map(p=>({
 name:p.basin.name,forms:p.ledges.relief.forms,arches:p.ledges.walls.map(b=>[b.x,b.y,b.z]),
 springs:(p.basin.springs||[]).map(b=>[b.x,b.y])
}))}))
