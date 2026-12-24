'use strict'
const assert=require('node:assert/strict')
const {seeds}=require('./safety-study.cjs'),{sea}=require('./inquiry-study.cjs')
const Trial=require('./safety-trial'),Column=require('./column'),Safety=require('./safety')
const rules=['learn','pooled','renew','invert','noSafe','noAlarm','same','both','paired','pairedSame','pairedBoth','pairedNoSafe','pairedNoAlarm']
const init=()=>({n:0,first:0,second:0,split:0,bothQuiet:0})
function collect(g,a,b){
 g.n++
 g.first+=+a.dodge;g.second+=+b.dodge
 g.split+=+(a.dodge&&!b.dodge)
 g.bothQuiet+=+(!a.dodge&&!b.dodge)
}
function run(seed){
 const w=sea(seed,'tap')
 const out={seed,estimates:Object.fromEntries(rules.map(k=>[k,{all:init(),reverse:init(),groups:Array.from({length:4},init)}]))}
 for(const b of w.basins){
  const grazers=b.cells.filter(c=>!c.hunter)
  for(const [j,fish] of grazers.entries()){
   // Each grazer supplies one alarm and one safe light level across
   // the cohort. The tank changes only the light receptor.
   const alarm=Column.light(b,fish),safe=Column.light(b,grazers[(j+13)%grazers.length])
   const group=Math.min(3,Math.floor(4*Math.abs(Safety.light(alarm)-Safety.light(safe))))
   for(const key of rules){
    const e=out.estimates[key]
    const lesion=/nosafe$/i.test(key)?'safe':/noalarm$/i.test(key)?'alarm':undefined
    const mode=key.startsWith('paired')?'paired':['learn','pooled','invert'].includes(key)?key:'renew'
    const tank=Trial.train(fish,{alarm:/same$/i.test(key)?safe:alarm,safe,mode,alternate:/both$/i.test(key),passes:4})
    for(const bearing of [.38,-.38]){
     const a=Trial.test(tank,alarm,bearing,lesion),b=Trial.test(tank,safe,bearing,lesion)
     assert.deepEqual(a.image,b.image)
     if(bearing>0){collect(e.all,a,b);collect(e.groups[group],a,b)}
     else collect(e.reverse,a,b)
    }
   }
  }
 }
 return out
}
if(require.main===module)console.log(JSON.stringify(seeds.map(run)))
module.exports={run,rules}
