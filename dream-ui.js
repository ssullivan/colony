'use strict'

const DreamView=(()=>{
 const $=id=>document.getElementById(id),D=Dreaming,L=DreamTrial
 const pct=v=>Math.round(v*100)+'%'
 const score=(sum,n)=>n?(sum/n).toFixed(4):'—'
 const colors=['#84d6e6','#ffce83','#cfadff']
 let lastTrace=null,previous
 function episodes(m){
  const g=$('episodes').getContext('2d'),a=m.episodes
  g.clearRect(0,0,840,122)
  if(!a.length)return
  const from=a.at(-1).t-1200
  g.lineWidth=4;g.strokeStyle='#85d4e3';g.beginPath()
  for(const e of a){
   const x=826-(a.at(-1).t-e.t)*.675
   if(e.t<from)continue
   if(e.label){g.fillStyle='#ffcc7766';g.fillRect(x-3,10,6,102)}
   const y=105-e.forecast*86
   if(previous===e.t-8)g.lineTo(x,y)
   else g.moveTo(x,y)
   previous=e.t
   g.fillStyle='#85d4e3';g.fillRect(x-2,y-2,4,4)
  }
  previous=null;g.stroke()
 }
 function strip(m){
  if(lastTrace===m.trace)return
  lastTrace=m.trace
  const a=m.trace
  $('variation').textContent=[...new Set(a.map(e=>D.variants[e.k]||'Unchanged'))].join(' · ')
  $('strips').replaceChildren()
  if(!a.length){
   $('episodeText').textContent='After 12 scored forecasts, the next sleep can start a trial.'
   return
  }
  for(const [name,k] of [['Actual','real'],['Replay','imagined']]){
   const line=document.createElement('div')
   line.className='sequence';line.textContent=name
   for(const e of a){
    const cell=document.createElement('span')
    cell.className=e[k]?k:''
    cell.title='Age '+e.t+' · '+(e[k]?'Safe bloom':'No safe bloom')
    line.append(cell)
   }
   $('strips').append(line)
  }
  $('episodeText').textContent='Ages '+a[0].t+'–'+a.at(-1).t+' · Lit tiles mark safe blooms. Weak cues can change the input alone.'
 }
 function inspect(c,p){
  $('dreamLog').hidden=!c
  if(!c)return
  const m=c.mind,r=m.trial,last=m.last
  $('strategy').hidden=!m.cal&&!m.plan
  $('controllerName').textContent=m.cal?(m.plan?'Cue memory + travel':'Cue memory'):'Travel planner'
  $('destination').textContent=c.asleep?'Resting':!m.plan?'Neural steering':
   m.until>c.age?'East · bloom patch':m.danger?'West · avoiding hunter':'West · steady food'
  $('trustWeights').hidden=!m.cal
  if(m.cal){
   const weights=Calibration.weights(m.cal)
   $('trustWeights').innerHTML=weights.map((v,i)=>'<div>'+Calibration.labels[i]+' <b>'+pct(v)+
    '</b><span style="background:'+colors[i]+';width:'+pct(v)+'"></span></div>').join('')
  }
  $('method').textContent=D.names[p.replay]
  $('forecastLabel').textContent='Safe bloom in 120 ticks'
  $('verdict').hidden=true
  $('v18Rule').hidden=true
  $('dreamer').textContent='Memory of swimmer #'+c.id
  $('sleepState').textContent=(c.asleep?'Asleep':'Awake')+' · '+m.dreams+' replays'
  $('episodeCount').textContent=m.episodes.length+' stored'
  episodes(m);strip(m)
  if(!p.replay)$('episodeText').textContent='Replay is off. New rules still compete on future observations.'
  $('realScore').textContent=r?score(r.base,r.n):'—'
  $('altScore').textContent=r?score(r.score,r.n):'—'
  const age=r?c.age-r.since:0
  $('trialAge').style.width=pct(Math.min(1,age/D.windowTicks,(r?.n||0)/D.minSamples))
  $('progressText').textContent=r?age+' ticks · '+r.n+' paired forecasts · '+r.positive+' safe blooms':'No candidate running'
  $('decision').textContent=last?(last.accepted?'Adopted':'Rejected')+' at age '+last.age+' · '+
   (last.enough?'Current '+last.baseline.toFixed(4)+' vs candidate '+last.proposal.toFixed(4):'Too few outcomes'):
   'A candidate needs 1,200 ticks, 48 scored forecasts and a safe bloom. It expires after 2,400 ticks.'
  const g=c.g.reg
  $('traits19').textContent='Memory span '+D.span(c)+' ticks · Dropout '+pct(g[1]*.24)+' · Extra decay '+(g[2]*.005).toFixed(4)+
   ' · Pruning threshold '+(g[3]*.002).toFixed(4)+' · Update limit '+(.04+.36*g[4]).toFixed(2)+
   ' · Caution '+pct(g[5])+' · Replay strength '+pct(.12+.58*g[6])
 }
 function paint(g,p,sky){
  const w=p.calendar,start=w.t-w.start
  if(sky.hazard){
   g.save()
   g.translate(785,270);g.strokeStyle='#ff8b80';g.lineWidth=3
   g.beginPath();g.arc(0,0,95,0,Math.PI*2);g.stroke()
   g.rotate(.078*p.t)
   g.fillStyle='#ff826d';g.beginPath();g.moveTo(75,25);g.quadraticCurveTo(45,-1,81,-38)
   g.lineTo(92,-60);g.lineTo(75,-53);g.lineTo(67,-68);g.lineTo(68,-39)
   g.lineTo(49,-22);g.lineTo(55,-15);g.closePath();g.fill()
   g.restore()
  }
  if(sky.cue){
   g.strokeStyle='rgba(212,174,255,'+sky.cue+')';g.lineWidth=2.5
   for(let i=0;i<3;i++){g.beginPath();g.arc(785,270,96+(w.t*.65+i*15)%45,0,2*Math.PI);g.stroke()}
  }
  const bar=856/w.period
  g.fillStyle='#8ed1cd45';g.fillRect(52,492,856,4)
  g.fillStyle=w.missing?'#65747f':'#ffcd87';g.fillRect(52+w.open*bar,492,65*bar,4)
  g.beginPath();g.arc(52+bar*start,494,6,0,Math.PI*2);g.fillStyle='#e0c8ff';g.fill()
  g.font='17px monospace';g.fillStyle='#b5d7d4';g.textAlign='left'
  g.fillText('CYCLE '+(w.cycle+1),52,523);g.textAlign='right';g.fillText(w.period+' TICKS',908,523);g.textAlign='left'
  $('clock').textContent=sky.hazard?'Hunter nearby':sky.on?'Bloom · '+(w.open+65-start)+' left':sky.cue?'Early cue':w.missing?'Skipped bloom':w.law==='shift'||w.law==='steady'?'Cycle '+(w.cycle+1):'Season '+(1+Math.floor(w.cycle/4))
 }
 function summary(data){
  const id=+$('lineage').value
  const {groups,count}=id<0?data.total:L.merge(data.runs.map(r=>r.byBrain[id]))
  $('groupSize').textContent=(id<0?'All architectures':Temporal.names[id])+' · '+count+' founders per condition'
  const key=$('measure').value
  const rows=L.names.map((name,i)=>groups.map(g=>{
   const t=g.tests[i]
   if(key==='visits')return t.visits/t.safe
   if(key==='delay')return t.delay/t.blooms
   if(key==='danger')return t.danger/count
   return t.loss/t.n
  }))
  const format=v=>key==='visits'?(100*v).toFixed(2)+'%':v.toFixed(key==='loss'?4:2)
  const max=Math.max(...rows.flat(),.001)
  $('legend19').innerHTML=D.names.map((name,i)=>'<span><i style="background:'+colors[i]+'"></i> '+name+'</span>').join('')
  $('chart19').replaceChildren()
  rows.forEach((values,i)=>{
   if(key==='danger'&&i<6)return
   const line=document.createElement('div')
   line.className='testRow'
   line.innerHTML='<div>'+L.names[i]+'</div>'+values.map((v,k)=>
    '<div class="resultCell"><b style="color:'+colors[k]+'">'+format(v)+'</b><span style="width:'+pct(v/max)+';background:'+colors[k]+'"></span></div>').join('')
   $('chart19').append(line)
  })
  $('takeaway').textContent='Average energy spent per founder was '+groups.map(g=>(g.fees/count).toFixed(2)).join(' / ')+
   ' in legend order. Changes kept · '+groups.map(g=>g.kept+' of '+g.attempts).join(' · ')+'.'
  $('comparison19').hidden=false
 }
 let results,job
 function finish(data){
  results=data;summary(data)
  $('dreamProgress').textContent=data.total.count+' matched founders · '+data.runs.length+' seeds · '+data.tests.length+' tests'
 }
 $('lineage').onchange=$('measure').onchange=()=>{if(results)summary(results)}
 $('export19').onclick=()=>{
  const link=document.createElement('a')
  link.download='colony-dreams.json'
  link.href=URL.createObjectURL(new Blob([JSON.stringify(results,null,2)],{type:'application/json'}))
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
 }
 function stop(){
  job?.worker?.terminate();job=null
  $('cohort').disabled=false;$('dreamRun').textContent='Run comparison'
 }
 $('dreamRun').onclick=async()=>{
  if(job){stop();$('dreamProgress').textContent='Stopped.';return}
  const n=+$('cohort').value,run=job={},runs=[]
  $('dreamRun').textContent='Stop';$('cohort').disabled=true
  $('comparison19').hidden=true
  const status=seed=>{$('dreamProgress').textContent='Testing '+seed+' · '+(runs.length+1)+' of 3 seeds'}
  const complete=()=>{
   stop()
   finish({foundersPerSeed:n,architectures:Temporal.names,conditions:D.names,tests:L.names,runs,total:L.merge(runs)})
  }
  if(location.protocol!=='file:'&&typeof Worker!=='undefined'){
   const worker=run.worker=new Worker('dream-worker.js?v=20.1')
   worker.onmessage=({data})=>{
    if(job!==run)return
    if(data.result)runs.push(data.result)
    if(runs.length===3)complete()
    else status(L.seeds[runs.length])
   }
   worker.onerror=()=>{stop();$('dreamProgress').textContent='The comparison could not finish. Reload to try again.'}
   status(L.seeds[0]);worker.postMessage(n);return
  }
  for(const seed of L.seeds){
   status(seed)
   const iter=L.study(seed,n)
   let step
   do{
    await new Promise(resolve=>setTimeout(resolve,0))
    if(job!==run)return
    const end=performance.now()+12
    do step=iter.next();while(!step.done&&performance.now()<end)
   }while(!step.done)
   runs.push({seed,...step.value})
  }
  complete()
 }
 function init(){
  Temporal.names.forEach((name,i)=>$('lineage').add(new Option(name,i)))
  $('generalization').hidden=false
  if(location.protocol!=='file:')fetch('dream-results.json?v=19').then(r=>r.json()).then(data=>{
   if(!results&&!job){finish(data);$('dreamProgress').textContent='Published run · '+$('dreamProgress').textContent}
  }).catch(()=>{$('dreamProgress').textContent='Run a comparison to see results.'})
 }
 return {inspect,paint,init}
})()
