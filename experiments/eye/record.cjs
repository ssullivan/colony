'use strict'
// Per-fish recordings in a disposable lab directory. Never feed labels to Colony.
process.env.COLONY_WIDTH='1440'
delete process.env.COLONY_CONES
delete process.env.COLONY_SHAPES
const fs=require('node:fs'),assert=require('node:assert/strict'),Module=require('node:module')
const [seed,prefix]=process.argv.slice(2)
assert(seed&&prefix)
const base=prefix+'/'+seed
// Instrument only this Node process, immediately before grayscale quantization.
const file=require.resolve('../../retina'),mod=new Module(file,module)
mod.filename=file;mod.paths=module.paths;require.cache[file]=mod
const src=fs.readFileSync(file,'utf8'),mark='const q=Math.min(maximum,Math.max(0,Math.floor(maximum*v+.5)))'
assert(src.includes(mark))
mod._compile(src.replace(mark,mark+'; module.count(v,q,maximum)'),file)
let photons=0,lost=0,error=0
mod.count=(v,q,maximum)=>{
 if(v>0){photons++;lost+=+(q===0);error+=(q/maximum-Math.min(1,v))**2}
}
const E=mod.exports,F=require('../../frontier'),P=require('../../pond'),Trace=require('../../eye-trace')
const p=F.start('eye-practice-'+seed).basins[0],c=structuredClone(p.cells[0])
const m=c.plasticMind,u=m.unified,expansion=require('./sparse.cjs').create(m.seed)
Object.assign(c,{x:720,y:360,z:40,a:0,pitch:0,roll:0,age:180})
const tank={...p,sea:null,column:null,forest:null,ledges:{ocean:true,walls:[]},cells:[c],web:null,nests:null,food:[]}
const scene={...p,cells:[c],food:[],nests:null,web:null}
const scan=E.scan
let s=Number(seed)^0x789ac40
const rnd=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
const open=ext=>fs.openSync(base+'.'+ext,'w'),raw=open('eyes'),tape=open('floats')
const save=x=>fs.writeSync(tape,Buffer.from(x.buffer,x.byteOffset,x.byteLength))
const counts={tested:0,awake:0,changed:0,motor:0,focus:0,jaw:0}
const original=structuredClone(m)
for(let i=0;i<96;i++){
 const test=i>=64,dim=test&&i%2===1,cover=i%4===0
 const bearing=rnd()*24-12,height=rnd()*6-3,range=22+36*rnd(),speed=rnd()<.5?-1:1
 const size=.68+.64*rnd(),tilt=rnd()*.6-.3
 const contrast=dim?.08+.1*rnd():.38+.55*rnd()
 u.focus.fill([16,32,64][i%3])
 const wallY=360+Math.tan(bearing*Math.PI/180)*9
 tank.ledges.walls=cover?[{boxes:[[733,734,wallY-4,wallY-1,33,48]]}]:[]
 for(let kind=0;kind<5;kind++)for(let t=0;t<2;t++){
  const angle=bearing+(t-.5)*speed*3,r=angle*Math.PI/180
  const o={x:724+range*Math.cos(r),y:360+range*Math.sin(r),z:40+height,
   pitch:Math.PI/2+tilt,a:0,scale:size,roll:tilt,kind:0}
  if(kind<=1)o.look=kind
  if(kind===2)Object.assign(o,{held:null,size})
  if(kind===3)Object.assign(o,{arms:{power:(size-.68)/.64,style:0,pattern:0},hunter:true,age:360,pitch:tilt,a:Math.PI/2+tilt,family:0})
  tank.food=kind===4?[]:[o]
  // Vary light only in the optical scene. The control brain receives
  // exactly the same nonvisual inputs across recordings.
  const old=c.hydro.skin.contrast
  c.hydro.skin.contrast=contrast
  const eyes=scan(tank,c,90)
  c.hydro.skin.contrast=old
  E.scan=()=>eyes
  const a=P.decide(scene,c),maps=Trace.trace(u,a),q=a.neural113
  if(i===0&&t===0){
   const again=P.decide(scene,c)
   assert.deepEqual(again.images,a.images);assert.deepEqual(again.neural113.motor,q.motor)
  }
  if(test&&kind<4){
   const j=(i+kind+t)%24
   const muted=P.decide(scene,c,null,undefined,undefined,[j])
   assert.equal(muted.images[j],0)
   const d=Math.hypot(...q.motor.map((v,k)=>v-muted.neural113.motor[k]))
   counts.tested++;counts.awake+=+!a.rest;counts.changed+=+(d>1e-8)
   counts.motor+=d
   counts.focus+=Math.abs(q.lens.target[0]-muted.neural113.lens.target[0])
   counts.jaw+=Math.abs(a.actuators.jaw-muted.actuators.jaw)
  }
  fs.writeSync(raw,eyes.left);fs.writeSync(raw,eyes.right)
  save(Float32Array.from([kind,angle,range,speed,+dim,+cover,size,i,...maps.map(x=>x.sum),...a.images,...q.scene.space.read]))
  for(const f of a.fields){
   const x=new Float32Array(5120)
   let k=0
   for(let j=0;j<1024;j++)if(f.grid[j]){
    x[j]=f.grid[j]
    for(let r=1;r<=4;r++)x[r*1024+j]=f.detail[k++]
   }
   const {wins,values,out}=expansion.expand(f)
   const code=new Float32Array(328)
   code.set(wins);code.set(values,164)
   save(x);save(code);save(Float32Array.from(out))
  }
 }
}
E.scan=scan
u.focus=original.unified.focus
assert.deepEqual(m,original)
fs.closeSync(raw);fs.closeSync(tape)
console.log(JSON.stringify({seed,photons,lost,error,counts}))
