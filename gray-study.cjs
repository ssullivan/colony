'use strict'
// Short practice pilot. Provide a clean archive of a97dbfb for the old eye.
// The eight-bit comparator runs in this process alone. No research branches
// enter the live brain. All four use JS and the same number of strokes.
process.env.COLONY_WIDTH='1440'
delete process.env.COLONY_SHAPES
delete process.env.COLONY_CONES
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const [old,mode,first='1',stride='1',duration='40']=process.argv.slice(2)
const bits=mode==="mean"?4:Number(mode),ticks=Number(duration)
assert([1,4,8].includes(bits)&&+stride>0&&+first>0)
const dir=bits===1?path.resolve(old):__dirname
const load=name=>require(path.join(dir,name))
if(bits===8){
 const Module=require('node:module'),file=path.join(dir,'retina.js')
 const mod=new Module(file,module)
 mod.filename=file;mod.paths=module.paths;require.cache[file]=mod
 let source=fs.readFileSync(file,'utf8')
 // Change only the last quantizer, its packing and patch divisor.
 for(const [from,to] of [
  ['grayBytes=32768','grayBytes=65536'],
  ['Math.min(15,Math.max(0,Math.floor(15*v+.5)))','Math.min(255,Math.max(0,Math.floor(255*v+.5)))'],
  ['bits[i>>1]|=q<<((1-(i&1))*4)','bits[i]=q'],
  ['normalize(patches,15)','normalize(patches,255)'],
  ['const pair=bytes[start+row*128+col]', 'const p=2*(start+row*128+col),pair=bytes[p]|bytes[p+1]'],
  ['l=pair>>4,r=pair&15','l=bytes[p],r=bytes[p+1]']
 ]){
  assert(source.includes(from),from)
  source=source.replace(from,to)
 }
 mod._compile(source,file)
}
const F=load('frontier'),R=load('rivals'),I=load('intercept'),P=load('patient')
for(let i=+first;i<=24;i+=+stride){
 const seed='gray-practice-'+String(i).padStart(2,'0')
 const world=R.shared(I.enable(P.enable(F.start(seed),'learn','learn'),108))
 const fish=()=>world.basins.flatMap(b=>b.cells)
 const founders=fish()
 if(mode==='mean')for(const c of founders)delete c.plasticMind.unified.spatial
 let strokes=0,blank=0,bites=0,harmful=0,passes=0
 for(let t=0;t<ticks;t++)F.advance(world,(_,c,a)=>{
  strokes++;passes+=a.neural113.record.rounds.length
  if(a.meal>=0){bites++;if(c.gut.packets.at(-1)?.value<0)harmful++}
  for(const bytes of [a.eyes.left,a.eyes.right]){
   assert.equal(bytes.length,bits*8192)
   if(!bytes.some(Boolean))blank++
  }
 })
 const living=fish(),alive=founders.filter(c=>living.includes(c))
 const total=fn=>founders.reduce((n,c)=>n+fn(c),0)
 console.log(JSON.stringify({seed,bits,mode,ticks,strokes,blank,bites,harmful,passes,
  hits:total(c=>c.pain?.hits||0),alive:alive.length,lessons:total(c=>c.plasticMind.unified.lessons),
  energy:Math.round(alive.reduce((n,c)=>n+c.e,0)*100)/100}))
}
