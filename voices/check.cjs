'use strict'
const same=require('node:assert/strict')
const {setup}=require('../fitness-study.cjs'),P=require('../pond'),R=require('../living-reef')
const {create}=require('./recorder'),{run}=require('./chamber'),decoder=require('./decoder')
const w=R.enable(setup('voices')),p=w.basins[0],q=structuredClone(p)
const rec=create(1400,256)
for(let i=0;i<80;i++){
 P.step(p,null,rec);P.step(q)
}
same.equal(JSON.stringify(p)===JSON.stringify(q),true,'observing changed the sea')
same.equal(rec.records.length,1400);same.equal(rec.samples.length,256)
same(rec.alerts.length<=12)
let contacts=0
for(const e of rec.records){
 same.equal(e.state.length,7)
 same.equal(new Set(e.receivers.map(r=>r.id)).size,e.receivers.length)
 for(const c of e.receivers){
  same(c.t>e.t&&c.id!==e.id&&c.level>.01)
  same([c.turn,c.thrust,c.dive].every(Number.isFinite))
  if(e.kind==='scent')same(c.t===e.t+1&&c.t%4!==0)
  contacts++
 }
}
same(contacts>0)
const before=JSON.stringify(p)
for(const kind of ['scent','sound','light']){
 const e=rec.records.findLast(r=>r.kind===kind)
 const c=p.cells.find(c=>!c.hunter&&c.id!==e.id)
 const test=run(p,c,e,rec.records)
 same.equal(test.rows[0].peak,0)
 same.equal(test.rows.some(r=>r.name==='Change caller'),kind!=='scent')
 same(test.rows.every(r=>Number.isFinite(r.peak)&&r.first.every(Number.isFinite)))
 same.deepEqual(test,run(p,c,e,rec.records))
 const zero={...e,power:0}
 const silent=run(p,c,zero,[zero])
 same.equal(silent.rows[1].peak,0)
}
same.equal(before===JSON.stringify(p),true,'playback altered a live fish')
const result=decoder.live(rec.samples)
same.equal(result.train+result.test,256)
same.deepEqual(result,decoder.live(rec.samples))
for(const group of Object.values(result.loss))same(group.every(v=>v>=0&&v<=1))
same.throws(()=>decoder.live([]))
// Prove that held-out labels cannot update learned parameters. Changing
// only test labels must leave the model's predictions for other tasks alone.
const altered=structuredClone(rec.samples)
for(const r of altered)if(r.id%4===0)r.y[0]=1-r.y[0]
const second=decoder.live(altered)
for(const m of decoder.models)same.deepEqual(result.loss[m].slice(1),second.loss[m].slice(1))
console.log('Observer isolation, bounded recordings, reception timing, cloned controls, deterministic decoding and split checks passed')
