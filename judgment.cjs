'use strict'

const assert=require('node:assert/strict')
const {create}=require('./passage-study.cjs'),P=require('./pond'),T=require('./passage')
const J=require('./judgment'),U=require('./undertow'),Trial=require('./judgment-trial')
const setup=()=>J.enable(U.enable(create('delta',true)))
const same=(a,b)=>assert.deepEqual(a,b)
const best=a=>a.indexOf(Math.max(...a))
{
 const w=setup(),p=w.basins[0],c=p.cells[0],m=c.review
 const bout=(arm,taste,steps=40,asleep=false)=>{
  m.override=arm
  for(let k=0;k<steps;k++){
   const choice=J.choose(p,c,0)
   J.finish(p,c,{inputs:[0,0,0,0,0,c.body.hunger],intake:k===2?taste:0,
    integration:{next:{asleep},sky:{hazard:false}},shear:{choice}})
  }
 }
 const neutral=J.choose(p,c,0)
 assert(neutral.odds.every(x=>Math.abs(x-1/3)<1e-8))
 bout(1,5,39)
 assert.equal(m.completed,0)
 assert.equal(m.active.ticks,39)
 same(m.global.mass,[0,0,0])
 bout(0,0,1)
 assert.equal(m.completed,1)
 same(m.global.mass,[0,1,0])
 assert.equal(m.history[0].reward,.72)
 assert.equal(best(J.choose(p,c,0).odds),1)
 // Reverse the feedback without changing either body need or water.
 for(let j=0;j<6;j++){bout(1,-1);bout(2,1)}
 assert.equal(best(J.choose(p,c,0).odds),2)
 assert.equal(m.history.length,8)
 assert(J.choose(p,c,0).odds.every(x=>x>=.05))
 const cold=J.evaluate(m,2,0,'utility')
 assert(cold.odds[2]<J.choose(p,c,0).odds[2])
 assert.equal(J.context({hunger:1,breath:.8}),2)
 assert.equal(J.context({hunger:1,breath:0}),1)
 // All predictors can be calibrated. Only the chosen arm sees payoff.
 J.calibrate(m,0,{x:1,y:0,px:1,py:0,lx:0,ly:0,hx:-1,hy:0})
 same(m.errors[0].sum,[0,1,4])
 same(m.errors[1].mass,[0,0,0])
 assert.equal(best(J.evaluate(m,0,0,'accuracy').odds),0)
 same(J.evaluate(m,0,0,'random').odds,neutral.odds)
 const past=structuredClone(m.global)
 p.frozen=true;bout(0,20)
 same(m.global,past)
 p.frozen=false;p.reinforce=false;bout(0,20)
 same(m.global,past)
 p.reinforce=true;bout(0,1,7);bout(0,0,1,true)
 assert.equal(m.active,null)
 same(m.global,past)
 const baby={id:12345}
 J.hatch(p,baby,c)
 assert(baby.review.genes.every((v,i)=>Math.abs(v-m.genes[i])<=.101))
 assert.equal(baby.review.completed,0)
 same(baby.review.global.mass,[0,0,0])
 p.memory=false;bout(1,0,1)
 same(m.global.mass,[0,0,0]);same(m.errors[0].mass,[0,0,0])
}
{
 const w=setup()
 for(let i=0;i<142;i++)T.advance(w)
 const [a,b]=w.basins
 const c=a.cells.find(c=>c.review.active&&c.review.completed)
 assert(c)
 const saved=structuredClone(w)
 const choice=P.decide(a,c).shear.choice
 const fixed=P.decide({...a,anticipation:{...a.anticipation,mode:J.modes[choice.arm]}},c)
 const actual=P.decide(a,c)
 same(actual.nerves,fixed.nerves)
 same(actual.deep.features,fixed.deep.features)
 same(actual.integration.state,fixed.integration.state)
 same(actual.turn,fixed.turn)
 const other=P.decide({...a,anticipation:{...a.anticipation,mode:J.modes[(choice.arm+1)%3]}},c)
 assert.notDeepEqual(other.integration.state,actual.integration.state)
 assert.notDeepEqual(other.deep.features,actual.deep.features)
 const trial=arm=>{
  const sim=Trial.begin(w,c.id,arm)
  while(sim.step()){}
  return sim.result()
 }
 const result=J.modes.map((_,i)=>trial(i))
 same(result[0],trial(0))
 for(const r of result)assert(r.status==='complete'?r.path.length===41&&Number.isFinite(r.reward):r.reward===null)
 same(saved,w)
 for(const pool of saved.basins)P.initializeBrains(pool)
 for(let t=0;t<48;t++){T.advance(w);T.advance(saved)}
 same(w,saved)
 const migrant=a.cells.find(c=>c.review.active&&c.review.completed&&!c.crossedAt)
 assert(migrant)
 const intact=structuredClone(migrant.review)
 Object.assign(migrant,{x:a.basin.x,y:a.basin.y,z:a.basin.z})
 T.exchange(w)
 assert(b.cells.includes(migrant))
 same(migrant.review,intact)
 migrant.e=-1
 const dead=Trial.begin(w,migrant.id,1)
 assert.equal(dead.step(),false)
 assert.equal(dead.result().status,'died')
 assert.equal(dead.result().reward,null)
}
// Forcing the arm it would have drawn anyway must reproduce the live swim,
// including the resumption of ordinary choice after the first 40 ticks.
{
 const w=setup(),p=w.basins[0],c=p.cells[0]
 const choice=P.decide(p,c).shear.choice
 const sim=Trial.begin(w,c.id,choice.arm,Trial.horizon)
 for(let i=1;i<=Trial.horizon;i++){
  T.advance(w);sim.step()
  const actual=Trial.find(w,c.id),r=sim.result()
  if(!actual){assert.equal(r.died,i);break}
  same(r.path[i].x,c.x);same(r.path[i].z,c.z);same(r.path[i].hunger,c.body.hunger)
  if(i===J.duration)same(r.reward,c.review.history[0].reward)
 }
 for(const item of require('./judgment-cases.json')){
  const row=require('./judgment-followup.json').find(r=>r.seed===item.seed&&r.t===item.t)
  const forks=require('./judgment-results.json').find(r=>r.seed===item.seed&&r.policy==='utility').forks
  const saved=forks.find(r=>r.t===item.t)
  same(item.trials.map(r=>r.reward),saved.branches)
  same(item.trials.map(r=>r.died),row.outcomes.map(o=>o.died??null))
 }
}
console.log('Delayed payoff, reversal, context, sleep, controls, neural paths, copied futures, death, replay and migration passed')
