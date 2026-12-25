'use strict'
// A page or a Node process runs one geometry. Keep historical assays at 960.
const TankWidth=typeof module==='undefined'?
 (new URLSearchParams(location.search).get('width')==='960'?960:1440):
 (process.env.COLONY_WIDTH==='1440'?1440:960)
if(typeof module!=='undefined')module.exports=TankWidth
