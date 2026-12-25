'use strict'
// Restrained motor assay. Position and physiology stay fixed, while
// recurrent activity and social learning can change across the trial.
const Conversation=(()=>{
 const web=typeof module==='undefined'
 const P=web?null:require('../pond'),S=web?Social:require('../social')
 const width=web?TankWidth:require('../tank-width')
 const wrap=(v,m)=>(v+m)%m
 const motor=a=>[a.turn,a.thrust,a.dive]
 const distance=(a,b)=>Math.max(...a.map((v,i)=>Math.abs(v-b[i])))
 function run(source,receiver,event,tape){
  if(!receiver||receiver.hunter||receiver.id===event.id)throw Error('Choose a different grazer')
  const rows=[]
  function trial(name,sequence,erase=false,freeze=false){
   const c=structuredClone(receiver)
   const l=source.language
   const p={...source,cells:[c],predation:false,evade:false,food:[],signals:true,muteScent:false,
    language:{...l,deaf:false,listen:{scent:true,sound:true,light:true},waves:[]},
    social:structuredClone(source.social),outcomes:structuredClone(source.outcomes)}
   c.alarm=null
   c.temporal.asleep=false;c.temporal.left=0;c.temporal.pressure=0
   const m=c.temporal.mind
   if(erase)m.social=S.empty()
   m.social.pending=null
   const start=m.social.completed
   const trace=[]
   // Present a lateral source at 18 units. Preserve band, power and
   // duration. Sequence slots have equal spacing for order controls.
   for(let j=0;j<sequence.length;j++)for(let t=0;t<25;t++){
    const e=sequence[j]
    p.t=source.t+1+j*25+t
    p.language.waves=[]
    p.probeScent=[0,0,0,0,0,0]
    if(e&&t<e.duration){
     if(e.kind==='scent')p.probeScent[e.band]=.23*e.power
     else p.language.waves=[{...e,t:p.t-1-t,x:wrap(c.x-18*Math.sin(c.a),width),y:wrap(c.y+18*Math.cos(c.a),720),z:c.z}]
    }
    const a=(web?decide:P.decide)(p,c)
    if(a.alarm||a.relay||a.integration.sky.hazard)throw Error('Predator cue leaked into chamber')
    const state=a.integration
    trace.push({cmd:motor(a),heard:Math.max(...a.language.raw),attention:a.contact?.attention??null})
    c.temporal.asleep=state.next.asleep
    if(!c.temporal.asleep){
     if(state.state)c.temporal.memory=state.state
     ;(web?remember:P.remember)(c,a)
    }
    if(!freeze)S.finish(p,c,a)
   }
   const row={name,trace,lessons:m.social.completed-start}
   rows.push(row)
   return row
  }
  const silence=trial('Silence',[null,null,null])
  const replay=trial('Playback',[event])
  trial('Change band',[{...event,band:(event.band+1)%(event.kind==='scent'?6:3)}])
  if(event.kind!=='scent')trial('Change caller',[{...event,id:2147483629}])
  trial('Blank social weights',[event],true)
  const repeat=trial('Repeat three times',[event,event,event])
  const frozen=trial('Repeat without updates',[event,event,event],false,true)
  const seq=tape.filter(e=>e.id===event.id&&e.serial<=event.serial&&e.kind===event.kind).slice(-3)
  let order=null
  if(seq.length>=2){
   const a=trial('Recorded order',seq),b=trial('Reverse order',seq.slice().reverse())
   order=Math.max(...a.trace.map((v,j)=>distance(v.cmd,b.trace[j].cmd)))
  }
  const diff=(a,b,i)=>distance(a.trace[i].cmd,b.trace[i].cmd)
  return {awake:!receiver.temporal.asleep,order,heard:replay.trace[0].heard,
   learning:diff(repeat,frozen,50),lessons:repeat.lessons,sequence:seq.length,
   rows:rows.map(({name,trace})=>({name,first:trace[0].cmd,third:trace[50]?.cmd,
    peak:Math.max(...trace.map((v,i)=>distance(v.cmd,silence.trace[i].cmd)))}))}
 }
 return {run}
})()
if(typeof module!=='undefined')module.exports=Conversation
