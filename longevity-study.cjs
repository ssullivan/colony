'use strict'
// Fresh replication of the v49 pilot. Keep the three-basin Combined
// setup, local body map and unmodified food supply in both arms.
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {habitat}=require('./reach.cjs'),Pain=require('./pain'),Nursery=require('./nursery')
const P=require('./passage'),D=require('./digestion')
const seeds=Array.from({length:24},(_,i)=>'longwater-'+i)
const modes=['standard','long'],ticks=3000
function setup(seed,mode){
 assert(modes.includes(mode))
 return Pain.enable(Nursery.seed(habitat(seed),mode),'local')
}
function run(seed,mode,end=ticks){
 const w=setup(seed,mode),all=()=>w.basins.flatMap(b=>b.cells)
 const founders=new Map(all().filter(c=>!c.hunter).map(c=>[c,{id:c.id,death:null,meals:0,adultYoung:0}]))
 assert.equal(founders.size,93)
 const parents=new Map([...founders].map(([c,r])=>[c.id,r]))
 const live=new Set(all()),pop=[]
 let starved=0,hunted=0,births=0,adultYoung=0,peakGen=0
 const tick=D.tick
 D.tick=(p,c)=>{
  tick(p,c)
  const f=founders.get(c)
  if(f)for(const packet of c.gut.packets)if(packet.steps===1)f.meals++
 }
 try{
  for(let t=1;t<=end;t++){
   P.advance(w)
   const cells=all(),now=new Set(cells)
   for(const c of live)if(!now.has(c)){
    live.delete(c)
    if(c.hunter)continue
    if(c.e<=0)starved++
    else hunted++
    const f=founders.get(c)
    if(f)f.death=t
   }
   let hunters=0
   for(const c of cells){
    if(c.hunter)hunters++
    if(!live.has(c)){
     live.add(c)
     if(!c.hunter&&t<=end-900)births++
     peakGen=Math.max(peakGen,c.gen)
    }
    if(c.age===180&&c.parent!=null&&parents.has(c.parent)){
     parents.get(c.parent).adultYoung++
     adultYoung++
    }
   }
   if(t%300===0)pop.push([cells.length-hunters,hunters])
  }
 }finally{D.tick=tick}
 const fish=[...founders.values()]
 return {seed,mode,end,pop,starved,hunted,births,adultYoung,peakGen,fish}
}
async function study(){
 const exec=require('node:util').promisify(require('node:child_process').execFile)
 const dir=process.env.LONGEVITY_CACHE
 if(dir)fs.mkdirSync(dir,{recursive:true})
 const jobs=seeds.flatMap(s=>modes.map(m=>[s,m])),rows=[]
 let at=0
 async function worker(){
  while(at<jobs.length){
   const i=at++,[seed,mode]=jobs[i],file=dir&&path.join(dir,seed+'-'+mode+'.json')
   const saved=file&&fs.existsSync(file)
   const row=JSON.parse(saved?fs.readFileSync(file,'utf8'):(await exec(process.execPath,[__filename,seed,mode])).stdout)
   assert(row.seed===seed&&row.mode===mode&&row.end===ticks&&row.fish.length===93&&row.pop.length===10)
   if(file&&!saved){
    fs.writeFileSync(file+'.tmp',JSON.stringify(row))
    fs.renameSync(file+'.tmp',file)
   }
   rows[i]=row
   console.error(new Date().toISOString(),seed,mode,...row.pop.at(-1),row.fish.filter(f=>!f.death).length)
  }
 }
 await Promise.all(Array.from({length:Number(process.env.LONGEVITY_WORKERS)||6},worker))
 console.log(JSON.stringify(rows))
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(process.argv[2],process.argv[3])))
 else study().catch(e=>{console.error(e);process.exitCode=1})
}
module.exports={seeds,modes,ticks,setup,run}
