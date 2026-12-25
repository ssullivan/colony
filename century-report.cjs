'use strict'
const {seeds,modes}=require('./century-study.cjs')
const fs=require('node:fs'),assert=require('node:assert/strict')
const dir=process.argv[2]
const rows=[],totals={},starts=new Map()
const keys=['alive600','alive900','alive','young','grazerFounders','grazers','fish','pods','mysids','absorbed',
 'hunterTicks','digestionStarts','harm','opportunities','updates','looks','passes','lessons','changed']
for(const mode of modes){
 const total=totals[mode]=Object.fromEntries(keys.map(k=>[k,0]))
 for(const seed of seeds){
  const row=JSON.parse(fs.readFileSync(dir+'/'+mode+'-'+seed+'.json','utf8'))
  assert.equal(row.mode,mode);assert.equal(row.seed,seed);assert.equal(row.ticks,1500)
  assert(row.error>=0&&row.error<1e-5)
  if(!starts.has(seed))starts.set(seed,[row.start,row.opening])
  assert.deepEqual([row.start,row.opening],starts.get(seed))
  for(const key of keys){
   assert(Number.isFinite(row[key]))
   total[key]+=row[key]
  }
  assert.equal(row.passes,row.looks*(mode==='loop'?2:mode==='once'?1:0))
  assert(row.changed<=row.looks)
  rows.push(Object.fromEntries(Object.entries(row).sort(([a],[b])=>a<b?-1:a>b?1:0)))
 }
 total.absorbed=+total.absorbed.toFixed(2)
}
console.log(JSON.stringify({ticks:1500,foundingHuntersPerSeed:6,seeds,totals,rows},null,2))
