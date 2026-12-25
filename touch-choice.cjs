'use strict'
// Paired single-decision diagnostic. No external scenarios or exam seeds.
// Transplant just the touch history into a fresh copy for each choice.
const assert=require('node:assert/strict')
const A=require('./anemones'),G=require('./pursuit'),O=require('./optic')
const {start}=require('./expanse-check.cjs')
const action=()=>({integration:{next:{},sky:{}},targets:[],range:100,meal:-1})
const counts=()=>({safe:0,wrong:0,refused:0})
const row=()=>({safeFirst:counts(),stingFirst:counts(),bothStung:counts()})
const records={adaptive:row(),learn:row(),revise:row(),erase:row()}
const probe={intact:row(),swap:row(),erase:row()}
// Observer only. Can the fast memory distinguish a quiet touch from
// an unfamiliar colour? Rank by the stored pulse with a neutral prior.
// Equal evidence or two warnings leave this diagnostic undecided.
function readout(pulses,first,second){
 const a=pulses?.[first]??.5,b=pulses?.[second]??.5
 if(a===b||Math.min(a,b)>.5)return null
 return a<b?first:second
}
for(let i=0;i<12;i++){
 const w=O.enable(G.enable(start('long',true,'two-touches-'+i),'blend'),'split')
 const p=w.basins[0],sys=A.enable(w,'revise',1).basins[0].anemones
 // Empty test lane. No food ledger, obstructions or incidental danger.
 p.ledges=null
 p.web=null
 const fish=p.cells.find(f=>!f.hunter)
 Object.assign(fish,{x:300,y:250,z:50,a:0,pitch:0,roll:0})
 Object.assign(fish.body,{distress:0,breath:0})
 const bed=(kind,dx,dy)=>({kind,x:fish.x+dx,y:fish.y+dy,z:fish.z,shut:0})
 function touch(history,k,harm){
  const pupil=structuredClone(fish)
  if(history)pupil.anemone.context=structuredClone(history)
  sys.sting=harm?[k]:[]
  sys.beds=[bed(k,4,0)]
  A.contact(p,pupil,action())
  assert.equal(pupil.anemone.visits,1)
  assert.equal(pupil.anemone.stings,+harm)
  return pupil.anemone.context
 }
 for(const [mode,results] of Object.entries(records)){
  sys.mode=mode==='erase'?'revise':mode
  for(let k=0;k<4;k++)for(let other=0;other<4;other++)if(k!==other){
   const safe=touch(null,k,false),sting=touch(null,k,true)
   const both=touch(sting,other,true)
   if(sys.mode==='revise'){
    assert.equal(safe.recent[k],0)
    assert.equal(safe.recent[other],null)
   }
   for(const [caseName,history,correct] of [['safeFirst',safe,k],['stingFirst',sting,other],['bothStung',both,k]]){
    const pupil=structuredClone(fish)
    if(mode!=='erase')pupil.anemone.context=history
    // Balance near side, distance and iteration order separately.
    for(const side of [-1,1])for(const near of [-1,1])for(const reverse of [false,true]){
     sys.beds=[bed(k,36+near*2,side*10),bed(other,36-near*2,-side*10)]
     if(reverse)sys.beds.reverse()
     sys.sting=[] // no answer key available during the decision
     const a=action()
     A.plan(p,pupil,a)
     if(mode==='revise'){
      const [first,second]=sys.beds.map(o=>o.kind)
      const values=history.recent,swapped=values.slice()
      swapped[first]=values[second]
      swapped[second]=values[first]
      for(const [label,input] of [['intact',values],['swap',swapped],['erase',null]]){
       const answer=readout(input,first,second)
       probe[label][caseName][answer==null?'refused':answer===correct?'safe':'wrong']++
      }
     }
     const outcome=!a.polyp?'refused':a.polyp.kind===correct?'safe':'wrong'
     results[caseName][outcome]++
    }
   }
  }
 }
}
const n=12*4*3*8
for(const result of [...Object.values(records),...Object.values(probe)]){
 for(const counts of Object.values(result))assert.equal(counts.safe+counts.wrong+counts.refused,n)
}
for(const name of ['safeFirst','stingFirst']){
 assert.equal(records.adaptive[name].safe,n)
 assert.equal(probe.intact[name].safe,n)
 assert.equal(probe.swap[name].wrong,n)
 assert.equal(probe.erase[name].refused,n)
 assert.equal(records.erase[name].safe,n/2)
}
console.log(JSON.stringify({steering:records,observer:probe},null,2))
