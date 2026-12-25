'use strict'
const assert=require('node:assert/strict')
const {start}=require('./expanse-check.cjs')
const P=require('./pond'),N=require('./nests'),S=require('./social'),R=require('./shell-reading'),C=require('./communication')
const w=start('long',true,'delta')
require('./pursuit').enable(w,'blend')
const readers=w.basins.flatMap(q=>q.cells.filter(c=>!c.hunter))
const p=w.basins[0],c=readers[0]
const original=JSON.stringify(p)
const counts={}
for(const control of ['learn','erased','missing','unpaired']){
 const result=counts[control]={correct:0,wrong:0,abstain:0}
 for(const [j,r] of readers.entries())for(const reverse of [false,true]){
  for(let angle=0;angle<4;angle++){
   const side=angle%2?-1:1
   const rows=R.trial(r,{band:j%6,control,side,reverse,rotation:angle*Math.PI/4})
   for(const [i,x] of rows.entries()){
    assert.equal(x.mark,control==='missing'?undefined:6+i)
    if(x.seek==null){result.abstain++;continue}
    assert.equal(Math.sign(x.turn),side*(x.seek?1:-1))
    if(x.seek===(i===+reverse))result.correct++
    else result.wrong++
   }
  }
 }
 assert.equal(result.wrong,0)
 if(control==='learn')assert(result.correct>0)
 else assert.equal(result.correct,0)
}
console.log(readers.length,'readers × two mappings × four rotations × two marks',counts)
assert(original===JSON.stringify(p))
for(const triangle of [false,true]){
 const s=R.plate(triangle)
 assert.equal(s.lifts,3);assert.equal(s.drops,3)
 assert(s.objects.every(o=>o.settled&&o.held==null))
}
// Real pond perception and decision. Feed back an event only after the
// view, then move the same mark to the other side of the reader.
p.cells=[c];p.food=[];p.t=88;p.language.waves=[]
Object.assign(c,{x:190,y:144,z:62,a:0,yawRate:0,age:250,nest:N.mind()})
c.g[1]=1;c.body.hunger=.7
c.temporal.pressure=0;c.temporal.asleep=false
p.nests=R.plate(false)
const awake=()=>({meal:-1,poor:false,integration:{next:{asleep:false},sky:{hazard:false}}})
function learn(mark,sign){
 const first=awake()
 first.mark=mark
 S.finish(p,c,first)
 for(let i=1;i<=C.windowTicks;i++){
  p.t++
  const a=awake()
  if(i===2){
   if(sign===1)a.intake=16
   else a.integration.sky.hazard=true
  }
  S.finish(p,c,a)
 }
}
const initial=P.decide(p,c)
assert.equal(initial.mark?.k,6)
assert.equal(initial.wordGoal,undefined)
learn(initial.mark,1)
const m=c.temporal.mind.social
assert(m.w.words.band[6]>0)
p.t=177
const before=JSON.stringify(p)
const seen=P.decide(p,c)
assert.equal(seen.wordGoal?.seek,true)
assert(seen.turn>0)
assert(JSON.stringify(p)===before)
assert.equal(P.decide({...p,memory:false},c).wordGoal,undefined)
const saved=P.initializeBrains(JSON.parse(before))
assert.deepEqual(P.decide(saved,saved.cells[0]).wordGoal,seen.wordGoal)
p.nests.objects[0].held=9
assert.equal(P.decide(p,c).mark,undefined)
p.nests.objects[0].held=null
p.nests.objects[0].stone=true
assert.equal(P.decide(p,c).mark,undefined)
p.nests=R.plate(true)
const second=P.decide(p,c)
assert.equal(second.mark?.k,7)
assert.equal(second.wordGoal,undefined)
learn(second.mark,-1)
p.t=265
assert.equal(P.decide(p,c).wordGoal?.seek,false)
p.t=310
assert.equal(P.decide(p,c).mark,undefined,'kelp hides the mark')
p.t=354
for(const stop of ['alarm','relay','evade','surfacing','rest']){
 const a={...awake(),mark:seen.mark,[stop]:true}
 C.orient(p,c,a,require('./pursuit').motor)
 assert(!a.wordGoal)
}
assert.deepEqual(S.empty().w.words,undefined)
p.memory=false
S.finish(p,c,awake())
assert.deepEqual(c.temporal.mind.social,S.empty())
console.log('Live shell recognition, delayed feedback, safety, visibility, transfer, erasure and isolation passed')
