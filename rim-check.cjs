'use strict'
const assert=require('node:assert/strict')
const N=require('./nests'),{bout,disturb}=require('./nest-practice')
const b={x:220,y:210,z:62},c={...b,id:1}
const obj=(x,y)=>({...b,x:b.x+x,y:b.y+y,held:null,settled:true})
const shell=obj(8,0),p={nests:{objects:[shell]}}
Object.defineProperty(shell,'bed',{get(){throw Error('Read a slot label')}})
Object.defineProperty(b,'need',{get(){throw Error('Read the requirement')}})
const k=N.pixel(b,shell)
const first=N.glimpse(p,c,b,95)
assert.equal(first[k],1)
p.nests.objects.push(obj(8.4,1))
assert.deepEqual(first,N.glimpse(p,c,b,95))
p.nests.objects=[]
const now=N.glimpse(p,c,b,9)
assert.equal(now[k],null)
const recalled=N.update(first,now),forgot=N.update(null,now)
assert.equal(recalled.remembered,1);assert.equal(recalled.lost,0)
assert.equal(forgot.remembered,0)
const m=N.mind()
m.inhibit=bout(2,'pulse').bias
assert(N.brace(m,recalled.signal)&&!N.brace(m,forgot.signal))
const empty=N.glimpse(p,c,b,95)
assert.equal(N.update(first,empty).lost,1)
assert.equal(N.update(empty,first).found,1)
assert.equal(N.update(first,empty).signal,forgot.signal)
const trial=bout(4,'pulse').bias
for(const change of ['none','shift','take','add']){
 const r=bout(4,'map',1.45,trial,.4,true,change)
 assert.equal(r.decisions.find(d=>d.attempt).support,4)
 assert.equal(r.frames[r.away-1].look.t,r.decisions[0].t)
 assert.deepEqual(r.frames[r.away-1].look,r.frames[r.away-2].look)
 assert(r.frames.every(f=>f.shells.length===7))
}
const cell={...c,nest:N.mind()}
const pool={state:0,t:0,forest:{beds:[{...b,top:44}]},cells:[cell]}
N.enable({basins:[pool]},'map',true)
const s=pool.nests,site=s.sites[0]
Object.assign(s.objects[0],{...b,bed:0})
cell.nest.image=first;cell.nest.site=0
site.loose=450
const saved=JSON.stringify(cell)
for(const change of ['shift','take','add']){disturb(structuredClone(s),change);assert.equal(saved,JSON.stringify(cell))}
pool.t=180;N.tick(pool)
assert.equal(s.wash.swept,1);assert.equal(s.objects[0].bed,null)
assert.equal(saved,JSON.stringify(cell))
for(let i=0;i<24;i++){pool.t++;N.tick(pool)}
assert(s.objects[0].settled&&!s.objects[0].roll)
site.until=500
Object.assign(s.objects[0],{...b,bed:0})
pool.t=360;N.tick(pool)
assert.equal(s.objects[0].bed,0)
pool.t=500;N.tick(pool)
assert.equal(saved,JSON.stringify(cell))
N.leave(pool,cell);assert(!cell.nest.image)
console.log('Masked views, aliasing, hidden memory, treatment isolation, surge and release passed')
