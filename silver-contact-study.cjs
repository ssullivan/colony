'use strict'
// Record the nearest local silver at each hunter decision without changing
// the simulation. A close encounter can span several decision ticks.
process.env.COLONY_WIDTH='1440'
const P=require('./pond'),F=require('./frontier'),G=require('./digestion'),H=require('./habitat'),N=require('./nests')
const {seeds}=require('./century-study.cjs'),assert=require('node:assert/strict')
const seed=process.argv[2]
assert(seeds.includes(seed))
const w=F.start(seed,'loop'),step=P.step
const counts={seed,looks:0,overhead:0,inReach:0,depth:0,cooling:0,full:0,cover:0,range:0,blocked:0,
 otherFood:0,unexplained:0,strikes:0,landed:0,repelled:0,contested:0}
P.step=(p,observe)=>{
 const strikes=[]
 step(p,observe,{deposits(){},decision(p,c,a){
  if(!c.hunter)return
  counts.looks++
  let closest=Infinity,flat=Infinity,target
  for(const o of p.web.shoal.fish){
   const plane=(c.x-o.x)**2+(c.y-o.y)**2
   flat=Math.min(flat,plane)
   const d=plane+(c.z-o.z)**2
   if(d<closest){target=o;closest=d}
  }
  if(flat>=256)return
  counts.overhead++
  if(closest>=256){counts.depth++;return}
  counts.inReach++
  if(a.victim?.silver){counts.strikes++;strikes.push(a);return}
  if(c.digest){counts.cooling++;return}
  if(c.gut.packets.length>=G.capacity){counts.full++;return}
  if(a.meal>=0||a.victim){counts.otherFood++;return}
  if(P.sheltered(target)||p.nests&&N.cover(p,target)){counts.cover++;return}
  if(closest>=a.range**2){counts.range++;return}
  const x=target.x-c.x,y=target.y-c.y
  if(H.blocked(c,x,y,x*x+y*y,target.z-c.z,p.ledges)){counts.blocked++;return}
  counts.unexplained++
 }})
 for(const a of strikes){
  if(a.catch90==='landed')counts.landed++
  else if(a.repelled)counts.repelled++
  else if(a.contested90)counts.contested++
 }
}
for(let i=0;i<900;i++)F.advance(w)
assert.equal(counts.overhead,counts.depth+counts.inReach)
assert.equal(counts.inReach,counts.cooling+counts.full+counts.otherFood+counts.cover+counts.range+counts.blocked+counts.unexplained+counts.strikes)
console.log(JSON.stringify(counts))
