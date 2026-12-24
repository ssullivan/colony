'use strict'
const assert=require('node:assert/strict')
const T=require('./passage'),D=require('./personal'),G=require('./pursuit'),N=require('./pain')
const {habitat}=require('./reach.cjs'),{find}=require('./judgment-trial')
const seeds=Array.from({length:8},(_,i)=>'mirror-sea-'+i)
const fresh=seeds.map((_,i)=>'stillwater-'+i)
const ticks=400
function create(seed,mode='watch'){
 return D.enable(G.enable(N.enable(habitat(seed)),'blend'),mode,seeds.includes(seed)?'trend':'adaptive')
}
const tally=()=>({n:0,hit:0,stopped:0,anchor:D.labels.map(()=>0),actual:D.labels.map(()=>0),value:D.labels.map(()=>0),trend:D.labels.map(()=>0),
 hold:D.labels.map(()=>0),risk:[0,0],pain:[0,0],hurt:0})
function add(s,r){
 s.n++
 for(let j=0;j<r.y.length;j++){
  s.actual[j]+=r.y[j]
  for(const key of ['anchor','trend','value','hold'])s[key][j]+=((key==='hold'?r.now:r[key])[j]-r.y[j])**2
 }
 if(r.stop)s.stopped++
 if(r.y[4]){
  s.hit++
  s.risk[0]+=(r.trend[4]-r.y[4])**2
  s.risk[1]+=(r.value[4]-r.y[4])**2
 }
 if(r.y[5]){
  s.hurt++
  s.pain[0]+=(r.trend[5]-r.y[5])**2
  s.pain[1]+=(r.value[5]-r.y[5])**2
 }
}
function run(seed,mode='watch'){
 const w=create(seed,mode)
 const row={seed,mode,all:tally(),choices:tally(),missed:tally(),n:0,prior:0,value:0,
  recommended:0,candidates:[],lived:0,distress:0,skin:0,age:0}
 const {digest,commit}=D
 D.digest=(c,r,share,signal)=>{
  digest(c,r,share,signal)
  if(!r.personal)return
  row.n+=share
  row.prior+=share*(r.personal.prior-signal)**2
  row.value+=share*(r.personal.value-signal)**2
 }
 D.commit=(p,c,a)=>{
  const m=c.personal,before=m.history[0]
  commit(p,c,a)
  row.lived++
  row.distress+=c.body.distress
  row.skin+=Math.max(...c.pain.levels.slice(0,6))
  if(m.history[0]&&before!==m.history[0]){
   const r=m.history[0]
   add(row.all,r)
   if(r.arm<4)add(row.choices,r)
   if(r.stop)add(row.missed,r)
  }
  if(a.personal?.eligible){
   row.recommended++
   if(p.t>=120&&!c.hunter&&p.t<=ticks-8&&p.t-(row.candidates.at(-1)?.start??0)>=80&&
      !row.candidates.some(r=>r.id===c.id)&&row.candidates.length<3){
    const {s,options,best,base}=a.personal
    row.candidates.push({id:c.id,start:p.t,best,base,now:s.now,options:options.map(o=>o.value)})
   }
  }
 }
 try{for(let i=0;i<ticks;i++)T.advance(w)}finally{D.commit=commit;D.digest=digest}
 const sum=fn=>w.basins.reduce((n,p)=>n+fn(p),0)
 for(const k of ['issued','observed','interrupted','lost','slept','cleared'])row[k]=sum(p=>p.personal[k])
 row.pending=sum(p=>p.cells.reduce((n,c)=>n+c.personal.queue.length,0))
 assert.equal(row.issued,row.observed+row.pending+row.lost+row.slept+row.cleared)
 assert.equal(row.observed,row.all.n)
 row.alive=sum(p=>p.cells.length);row.births=sum(p=>p.births-36)
 row.hunters=sum(p=>p.cells.filter(c=>c.hunter).length)
 row.aversive=sum(p=>p.digestion.aversive)
 row.bites=sum(p=>p.digestion.bites)
 row.energy=sum(p=>p.digestion.absorbed)
 row.age=sum(p=>p.cells.reduce((n,c)=>n+c.age,0))
 if(seeds.includes(seed))for(const key of ['all','choices','missed'])delete row[key].anchor
 return row
}
// In separate, observer-only worlds, rerun each opportunity after
// forcing a single move. Newborns and other swimmers remain present.
function fork(w,r,arm){
 const copy=structuredClone(w),v=find(copy,r.id)
 const c=v.c
 c.imagine.override=arm
 const state={arm}
 for(let i=0;i<=D.delay;i++){
  T.advance(copy)
  if(!i){
   if(!find(copy,r.id))return {arm,lost:1,stop:''}
   assert.equal(c.imagine.last?.start,r.start)
   assert.equal(c.imagine.last.arm,arm)
   const q=c.personal.queue.find(q=>q.start===r.start)
   if(q)assert.deepEqual(q.value,r.options[arm])
  }
  if(!find(copy,r.id)){state.lost=i+1;break}
 }
 const record=c.personal.history.find(q=>q.start===r.start)
 state.stop=c.imagine.last?.start===r.start?c.imagine.last.stop||'':''
 if(record){
  state.y=record.y;state.cost=D.cost(c,record.y);state.stop=record.stop
 }
 return state
}
function compare(row){
 const w=create(row.seed)
 for(const r of row.candidates){
  while(w.basins[0].t<r.start-1)T.advance(w)
  r.forks=r.options.map((_,i)=>fork(w,r,i))
 }
 return row
}
async function batch(jobs){
 const exec=require('node:util').promisify(require('node:child_process').execFile)
 let cursor=0
 const rows=[]
 async function worker(){
  while(cursor<jobs.length){
   const i=cursor++,args=jobs[i]
   const r=rows[i]=JSON.parse((await exec(process.execPath,[__filename,...args])).stdout)
   console.error(r.seed,r.mode,r.observed,r.recommended,r.candidates.length,r.alive)
  }
 }
 await Promise.all(Array.from({length:3},worker))
 return rows
}
if(require.main===module){
 if(process.argv[3]){
  const r=run(...process.argv.slice(2,4))
  console.log(JSON.stringify(r.mode==='watch'?compare(r):r))
 }else batch((process.argv[2]?.startsWith('new')?fresh:seeds).flatMap(s=>process.argv[2]?.endsWith('live')?['plan','shuffle'].map(m=>[s,m]):[[s,'watch']])).then(r=>console.log(JSON.stringify(r)))
}
module.exports={seeds,fresh,run,compare,create,fork,ticks}
