'use strict'
// All records stay outside the world. Only the observed basin incurs
// counterfactual costs, once per identifiable reception above threshold.
const VoiceRecorder=(()=>{
 const browser=typeof module==='undefined'
 const P=browser?null:require('../pond'),C=browser?Column:require('../column')
 const W0=browser?TankWidth:require('../tank-width')
 const wrap=(x,w)=>x-w*Math.round(x/w)
 const position=c=>({x:c.x,y:c.y,z:c.z})
 const clamp=x=>Math.max(0,Math.min(1,x))
 const names=['Visible food','Predator near','Hungry','Skin pain','Air hunger','Gestating','Environmental stress']
 function context(c,a){
  const hurt=a.hurt?.levels||[],b=c.body
  const food=c.hunter||a.route?0:Math.max(0,...(a.targets||[]).filter(t=>!t.route&&!t.cue).map(t=>t.strength||0))
  return [food,+a.integration.sky.hazard,b.hunger,Math.max(0,...hurt.slice(0,6)),b.breath,+!!c.due,b.distress]
 }
 const thresholds=[.1,.5,.5,.05,.5,.5,.12]
 function create(limit=2048,maxRows=4096){
  const records=[],alerts=[],samples=[],active=new WeakMap(),prior=new WeakMap(),pending=new Map()
  let serial=0,arrivals=[],fresh=new Map()
  const hear=(wave,level)=>{
   const record=active.get(wave)
   if(record&&level>.01)arrivals.push({wave,record,level})
  }
  function add(event){
   const row={...event,serial:++serial,receivers:[]}
   records.push(row)
   if(!row.hunter&&row.kind!=='scent'&&row.state[1]){
    alerts.push(row)
    if(alerts.length>12)alerts.shift()
   }
   return row
  }
  function response(p,c,a,event,alt,level){
   if(event.receivers.some(r=>r.id===c.id))return
   // Keep the same animal in the population for identity-based vision.
   const off=(browser?decide:P.decide)(alt,c)
   const dx=wrap(event.x-c.x,W0),dy=wrap(event.y-c.y,720)
   const side=dy*Math.cos(c.a)-dx*Math.sin(c.a)
   const turn=a.turn-off.turn,thrust=a.thrust-off.thrust,dive=a.dive-off.dive
   event.receivers.push({...position(c),id:c.id,t:p.t,level,turn,thrust,dive,
    away:Math.sign(side)*turn<-.01,changed:Math.max(Math.abs(turn),Math.abs(thrust),Math.abs(dive))>=.001})
  }
  function decision(p,c,a){
   for(const {wave,record,level} of arrivals){
    if(record.receivers.some(r=>r.id===c.id))continue
    response(p,c,a,record,{...p,language:{...p.language,waves:p.language.waves.filter(w=>w!==wave)}},level)
   }
   arrivals=[]
   // Remove just one new dose before diffusion. Retain the prior field
   // and all other deposits, including the receiver’s own secretion.
   if(p.t%4&&p.signals&&!p.muteScent&&!p.language.deaf&&p.language.listen.scent){
    const group=fresh.get(C.sample(c))
    if(group)for(const dose of group.events)if(dose.id!==c.id&&dose.t===p.t-1){
     const before=Math.min(1,group.sum[dose.band]-.23*dose.power)
     const v=a.language.raw[dose.band],level=v-before
     if(level>.01){
      const probeScent=a.language.raw.slice(0,6)
      probeScent[dose.band]=Math.max(0,before)
      response(p,c,a,dose,{...p,probeScent},level)
     }
    }
   }
   if(!p.signals)return
   const state=context(c,a)
   const common={id:c.id,t:p.t,hunter:!!c.hunter,state,...position(c)}
   const features=a.emit.concat(Array(6).fill(0))
   const times=[0,0]
   for(const e of [a.language.sound,a.language.light])if(e){
    const k=e.kind==='sound'?0:1
    features[6+3*k+e.band]=e.power
    times[k]=e.duration/6
    active.set(e,add({...common,...e}))
   }
   const band=a.emit.indexOf(Math.max(...a.emit))
   if(a.emit[band]>.1)pending.set(c,{...common,kind:'scent',band,power:a.emit[band],duration:1,blend:a.emit.slice()})
   const last=prior.get(c)||{pulse:p.t-64,seq:[]}
   const x=features.concat(a.language.raw.slice(0,6),times,clamp((p.t-last.pulse)/64))
   if(times.some(Boolean))last.pulse=p.t
   last.seq.push(x)
   if(last.seq.length>4)last.seq.shift()
   prior.set(c,last)
   // Fixed cadence includes silence. A row contains no sender identity,
   // position or label in its features. ID is only for the holdout split.
   if(!c.hunter&&p.t%4===0&&last.seq.length===4)samples.push({id:c.id,t:p.t,seq:last.seq.slice(),y:state.map((v,i)=>+(v>thresholds[i]))})
  }
  function deposits(p,batch){
   fresh=new Map()
   for(let j=0;j<batch.length;j+=2){
    const c=batch[j],i=C.sample(c),e=pending.get(c)
    if(!fresh.has(i))fresh.set(i,{events:[],sum:Array.from({length:6},(_,k)=>p.field[i+k*C.N])})
    const group=fresh.get(i)
    for(let k=0;k<6;k++)group.sum[k]+=.23*batch[j+1][k]
    if(e)group.events.push(add({...e,...position(c)}))
   }
   pending.clear()
   if(records.length>limit)records.splice(0,records.length-limit)
   if(samples.length>maxRows)samples.splice(0,samples.length-maxRows)
  }
  return {records,alerts,samples,hear,decision,deposits}
 }
 return {create,names,thresholds}
})()
if(typeof module!=='undefined')module.exports=VoiceRecorder
