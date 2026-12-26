'use strict'
// A separate diagnostic reader. Only pixels go into the encoder. Neither
// labels nor diagnostic weights are available during the swimming trials.
process.env.COLONY_WIDTH='1440'
for(const k of ['GRAY','SHAPES','CONES'])delete process.env['COLONY_'+k]
const [name,first='1',last=first]=process.argv.slice(2)
;[process.env.COLONY_CORTEX,process.env.COLONY_FEATURES]=name.split('-')
const E=require('../../retina'),F=require('../../frontier'),fs=require('node:fs')
E.install(new WebAssembly.Module(fs.readFileSync(require.resolve('../../optics.wasm'))),false)
const quantize=Uint8Array.from({length:256},(_,v)=>17*Math.round(v/17))
const coarse=bytes=>bytes.map(v=>quantize[v])
const same=(a,b)=>['left','right'].every(k=>Buffer.from(a[k]).equals(Buffer.from(b[k])))
function test(id){
 const p=F.start('cortex-contrast-'+id).basins[0],c=p.cells.find(f=>!f.hunter),u=c.plasticMind.unified
 Object.assign(c,{x:720,y:360,z:40,a:0,pitch:0,roll:0,age:180})
 const tank={...p,sea:null,column:null,forest:null,ledges:{ocean:true,walls:[]},cells:[c],web:null,nests:null,food:[]}
 let s=id^0x37a3c1b
 const rnd=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
 const r={name,id,objects:0,visible:0,lost:0,distinct:0,tests:0,correct8:0,correct4:0}
 const banks=[[],[]]
 for(let pose=0;pose<48;pose++){
  const bearing=rnd()*24-12,height=rnd()*6-3,range=22+36*rnd(),speed=rnd()<.5?-1:1
  const size=.68+.64*rnd(),tilt=rnd()*.6-.3
  c.hydro.skin.contrast=pose%2?.00008+.001*rnd():.2+.5*rnd()
  u.focus.fill([16,32,64][pose%3])
  const y=360+Math.tan(bearing*Math.PI/180)*9
  tank.ledges.walls=pose%4===0?[{boxes:[[733,734,y-4,y-1,33,48]]}]:[]
  for(let t=0;t<2;t++){
   const a=(bearing+(t-.5)*speed*3)*Math.PI/180
   let empty,background
   for(let label=-1;label<4;label++){
    const o={x:724+range*Math.cos(a),y:360+range*Math.sin(a),z:40+height,
     pitch:Math.PI/2+tilt,a:0,scale:size,roll:tilt,kind:0}
    if(label<=1)o.look=label
    if(label===2)Object.assign(o,{held:null,size})
    if(label===3)Object.assign(o,{arms:{power:(size-.68)/.64,style:0,pattern:0},hunter:true,age:360,pitch:tilt,a:Math.PI/2+tilt,family:0})
    tank.food=label<0?[]:[o]
    const full=E.scan(tank,c,90),q={left:coarse(full.left),right:coarse(full.right)}
    const views=[full,q].map(v=>E.encode(u.visual,v,null,u.spatial).images)
    if(label<0){empty=[full,q];background=views[0];continue}
    r.objects++
    if(!same(empty[0],full)){
     r.visible++
     if(same(empty[1],q)){
      r.lost++
      r.distinct+=+views[0].some((x,k)=>Math.abs(x-background[k])>1e-8)
     }
    }
    for(let i=0;i<2;i++){
     const x=views[i],bank=banks[i]
     if(pose<32){bank.push({x,label});continue}
     let best=Infinity,guess
     for(const ex of bank){
      let d=0
      for(let k=0;k<x.length;k++)d+=(x[k]-ex.x[k])**2
      if(d<best){best=d;guess=ex.label}
     }
     r[i?'correct4':'correct8']+=+(guess===label)
    }
    if(pose>=32)r.tests++
   }
  }
 }
 return r
}
for(let i=+first;i<=+last;i++)console.log(JSON.stringify(test(i)))
