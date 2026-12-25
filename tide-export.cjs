'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const file='visibility-v78.json',data=require('./tide-school').schedule()
if(process.argv.includes('--write'))fs.writeFileSync(file,JSON.stringify(data)+'\n')
const saved=JSON.parse(fs.readFileSync(file))
assert.deepEqual(data,saved)
const lessons=[...saved.training,...saved.slowTraining]
assert.equal(new Set([...lessons,...saved.test].map(x=>x.seed)).size,18)
for(const lesson of lessons)assert.equal(lesson.sight.length,112)
for(const row of saved.test){
 assert.equal(row.clearing.sight[0],row.clouding.sight[0])
 for(const x of [row.clearing,row.clouding]){
  assert.equal(x.warmup.length,4);assert.equal(x.sight.length,115)
  assert([...x.warmup,...x.sight].every(r=>r>=12&&r<=80&&r%4===0))
 }
}
console.log(file,fs.statSync(file).size,'bytes, 6 lessons, 12 paired tests')
