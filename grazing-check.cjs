'use strict'
const assert=require('node:assert/strict')
const G=require('./grazing'),T=require('./grazing-trial'),H=require('./habitat'),S=require('./sea')
const E=require('./expanse-check.cjs'),F=require('./food-web')
const p=T.pool('practice'),c=p.cells[2]
const fresh=JSON.stringify(c)
const first=T.swim(p,c,G.prior,'learn',{train:true,record:true})
assert.equal(first.scattered,1)
assert(first.lesson.pressure>.5&&first.lesson.pain>.4)
assert(first.gain>G.prior)
const second=T.swim(p,c,first.gain,'learn',{record:true,radius:72,z:88})
assert(second.bite&&!second.scattered&&second.pain<first.pain)
assert.equal(second.lesson,null)
const erased=T.swim(p,c,G.prior,'learn',{radius:72,z:88})
assert.equal(erased.scattered,1)
assert.equal(JSON.stringify(c),fresh)
assert.deepEqual(T.swim(p,c,G.prior,'learn',{train:true,record:true}),first)
const child={}
G.hatch(child)
assert(child.graze.gain===G.prior&&!child.graze.lessons)
assert(!G.learn(child.graze,1,1,12))
const w=G.enable(E.start('long',true,'delta',true))
for(const b of w.basins){
 for(const o of b.film.beds){
  assert(H.clear(o,12))
  assert(!H.ledges.resolve(b.ledges,{...o},1))
 }
 assert(b.film.beds.length>0)
 assert(b.cells.every(v=>v.graze.gain===G.prior))
}
const basin=w.basins[0],q=basin.cells.find(f=>!f.hunter)
const form=[350,350,180,58,55,155],z=76
basin.ledges={...basin.ledges,relief:{forms:[form]},walls:[]}
const patch={x:350-60*Math.sqrt(1-((z-180)/157)**2),y:350,z,face:0,next:0}
basin.film.beds=[patch]
basin.sea.algae[S.index(patch)]=1
Object.assign(q,{x:patch.x-20,y:patch.y,z,a:0,e:45,intakeWeb:0})
q.body.hunger=.6
const act=()=>({targets:[],integration:{sky:{},next:{}},meal:-1,range:60})
const a=act()
G.plan(basin,q,a)
assert(a.grazing)
for(const key of ['rest','evade','relay','alarm','surfacing','victim','withdraw']){
 const rejected={...act(),[key]:true}
 G.plan(basin,q,rejected)
 assert(!rejected.grazing)
}
assert(!G.see(basin,{...q,a:Math.PI},80))
assert(!G.see(basin,{...q,x:390,a:Math.PI},120))
assert(!G.see(basin,q,8))
q.x=350-65*Math.sqrt(1-((z-180)/162)**2)
function strike(v){
 const before=F.audit(basin).stock,e=q.e
 const action=act()
 action.thrust=.5
 G.commit(basin,q,action,{x:v,y:0,z:0},true)
 F.spend(basin,q,e)
 assert(Math.abs(F.audit(basin).stock-before)<.00001)
}
const before=q.e
strike(2)
assert.equal(q.e,before)
assert.equal(basin.film.scattered,1)
assert(!G.ripe(basin,patch))
strike(.5)
assert.equal(q.e,before)
basin.t+=160
assert(G.ripe(basin,patch))
strike(.5)
assert.equal(q.e,before+G.energy)
assert.equal(q.graze.bites,1)
basin.t+=160
basin.sea.algae[S.index(patch)]=0
assert(!G.ripe(basin,patch))
strike(.5)
assert.equal(q.graze.bites,1)
console.log('Contact direction, training, transfer, erasure, newborns, safety, visibility, regrowth and energy passed')
