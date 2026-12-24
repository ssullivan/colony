'use strict'

const UndertowView=(()=>{
 const $=id=>document.getElementById(id),U=Undertow
 const colors=['#90f6dc','#ffb570','#899dbc','#d09bff']
 const modes={predict:'Learned',hold:'Steady',trend:'Trend'}
 const fixed=x=>x.toFixed(2)
 let animal,trial,shown=false
 // Hold the copy in open water, facing along the test channel. Keep the
 // learned coefficients but start with empty traces, history and labels.
 function channel(c,period){
  const m={banks:JSON.parse(JSON.stringify(c.line.banks)),clock:0,yaw:0,queue:[],history:[],score:U.metric()}
  const pool={basin:{x:810,y:330,i:0,swell:0},currents:true,anticipation:true}
  const body={x:400,y:250,z:60,a:0}
  const rows=[],stats=U.metric()
  for(let t=0;t<=1000;t++){
   const phase=t<=500||period==='stop'?t/500:(t-500)/Number(period)
   pool.basin.flow=period==='stop'&&t>=750?0:Math.sin(2*Math.PI*phase)
   const reading=U.sense(pool,body)
   const q=U.predict(m,reading)
   // Save the issue-time guesses before settling any past prediction.
   rows.push([reading[0],q.px,q.x,Math.max(-1,Math.min(1,q.fx+q.dx))])
   U.learn(m,q,stats,false)
  }
  return rows
 }
 function plot(rows,now,end,live){
  const canvas=$('trace26')
  canvas.width=matchMedia('(max-width:640px)').matches?760:1420
  const g=canvas.getContext('2d'),w=canvas.width,h=canvas.height
  const x=t=>64+t*(w-104)/Math.max(1,end),y=v=>h/2-12-v*155
  g.fillStyle='#061f2a';g.fillRect(0,0,w,h)
  g.font='26px monospace';g.textAlign='left';g.fillStyle='#99b9bf'
  for(const value of [-1,0,1]){
   g.fillText(value===1?'+1':String(value),14,y(value)+8)
   g.strokeStyle=value?'#224157':'#557481'
   g.lineWidth=2;g.beginPath();g.moveTo(60,y(value));g.lineTo(w-24,y(value));g.stroke()
  }
  if(!live){
   g.fillStyle='#ffd18c11';g.fillRect(x(now),15,x(end)-x(now),348)
   g.fillStyle='#c6e9e3';g.fillText('Now',x(now)-60,h-10)
   g.fillText('+40',x(end)-41,h-10)
  }
  for(const j of [2,3,1,0]){
   g.beginPath();g.lineWidth=j===0?6:4;g.strokeStyle=g.fillStyle=colors[j]
   g.setLineDash(j>1?[10,8]:[])
   for(const r of rows)if(r.v[j]!=null)g.lineTo(x(r.t),y(r.v[j]))
   g.stroke();g.setLineDash([])
   const last=rows.findLast(r=>r.v[j]!=null)
   if(last){
    g.beginPath();g.arc(x(last.t),y(last.v[j]),j===0?9:7,0,2*Math.PI);g.fill()
   }
  }
  if(!rows.length){
   g.fillStyle='#a5c7ce';g.textAlign='center';g.font='28px Arial'
   g.fillText('Waiting for 40 awake ticks',w/2,140)
  }
 }
 function chart(){
  const live=$('test26').value==='live'
  $('scrub26').hidden=$('reveal26').hidden=live
  const rows=[]
  if(live){
   const m=animal.line,n=m.history.length
   // Project every pair onto the same axis, the swimmer's estimated
   // current heading in its own dead-reckoning frame.
   const u=Math.cos(m.yaw),v=Math.sin(m.yaw)
   for(const r of m.history)rows.push({t:rows.length,v:['','p','h','l'].map(k=>r[k+'x']*u+r[k+'y']*v)})
   plot(rows,n-1,n-1,true)
   $('description26').textContent='Recent observations projected onto the swimmer’s current forward axis. Each point spans four ticks. Sleep breaks the trace.'
   $('outcome26').textContent=n?n+' completed observations from this uninterrupted swim.':'Let the pond run with memory and forecasting enabled, or try the test channel.'
   return
  }
  const tick=+$('offset26').value,end=tick+U.horizon,start=Math.max(0,tick-256)
  $('tick26').textContent=tick
  $('description26').textContent='A copy of #'+animal.id+' faces a changing current. The shaded interval is the next 40 ticks. The live pond stays paused.'
  for(let t=start;t<=end;t+=U.interval){
   const prev=trial[t-U.horizon]
   rows.push({t:t-start,v:[t<=tick||shown?trial[t][0]:null,...(prev?prev.slice(1):[])]})
  }
  plot(rows,tick-start,end-start,false)
  const [now,model,,trend]=trial[tick]
  $('outcome26').textContent='Now '+fixed(now)+' · Learned '+fixed(model)+' · Trend '+fixed(trend)+
   (shown?' · Measured 40 ticks later '+fixed(trial[end][0]):'')
  $('reveal26').textContent=shown?'Hide outcome':'Reveal outcome'
 }
 function select(){
  animal=p.cells.find(c=>c.id===+$('animal26').value)
  if(!animal)return
  shown=false
  if($('test26').value!=='live')trial=channel(animal,$('test26').value)
  chart()
  const s=animal.line.score,policy=p.forecast&&p.memory?decide(p,animal).shear.mode:'hold'
  $('policy26').textContent=modes[policy]+' input · '+p.basin.name
  const error=key=>Math.sqrt(s[key]/s.n).toFixed(3)
  $('score26').textContent=s.n?'Lifetime prediction error over '+s.n+' samples · Learned '+error('model')+
    ' · Trend '+error('linear')+' · Steady '+error('hold')+'. Lower is better.':'No completed forecasts in this swimmer’s life yet.'
  const table=$('motor26')
  table.innerHTML='<div>Brain input</div><div>Turn</div><div>Thrust</div><div>Dive</div>'
  let sleeping=false
  for(const mode of ['predict','trend','hold']){
   const a=decide({...p,anticipation:{...p.anticipation,mode}},animal)
   sleeping=a.integration.next.asleep
   for(const value of [modes[mode],a.turn,a.thrust,a.dive]){
    const cell=document.createElement('div')
    cell.textContent=typeof value==='string'?value:value.toFixed(3)
    if(mode===policy)cell.className='active'
    table.append(cell)
   }
  }
  $('note26').textContent=sleeping?'This swimmer is resting. Its motor commands are silent.':
   !p.forecast||!p.memory?'Forecasting or memory is disabled. Only the present sensation reaches the brain.':
   'The highlighted input is active. Each row changes only the forecast reaching the same brain on this tick. Positive turns go right. Positive dives go down.'
 }
 function refresh(){
  $('start26').hidden=!!p.anticipation&&!!p.cells.length
  $('living26').hidden=!$('start26').hidden
  $('add26').hidden=!p.column||!!p.anticipation
  $('old26').textContent=!p.column?'Set up a water column to try current sensing.':
   p.anticipation?'No swimmers here. Check the other basin in Migration.':strait?
   'Add currents and sensory learning to both basins while keeping all residents.':
   'Keep your residents, connect a second basin and add current sensing to the combined brain.'
  if(!$('start26').hidden)return
  const el=$('animal26')
  el.replaceChildren()
  for(const c of p.cells.slice().sort((a,b)=>b.line.score.n-a.line.score.n))
   el.add(new Option('#'+c.id+' · '+(p.predation&&c.hunter?'Hunter':'Grazer')+' · G'+c.gen,c.id))
  if(selected&&p.cells.includes(selected))el.value=selected.id
  select()
 }
 function study(){
  const select=$('seed26')
  if(location.protocol==='file:')return
  fetch('undertow-results.json?v=26').then(r=>r.json()).then(data=>{
   for(const seed of new Set(data.map(r=>r.seed)))select.add(new Option(seed,seed))
   select.disabled=false
   select.onchange=()=>{
    const group=data.filter(r=>!select.value||r.seed===select.value)
    const learned=group.filter(r=>r.mode==='predict')
    const sum=(rows,f)=>rows.reduce((n,r)=>n+f(r),0)
    const total=key=>sum(learned,r=>r.score[key])
    for(const [i,[mode,key]] of [['predict','model'],['trend','linear'],['hold','hold']].entries()){
     const rows=group.filter(r=>r.mode===mode),cells=$('rows26').rows[i].cells
     cells[1].textContent=Math.sqrt(total(key)/total('n')).toFixed(3)
     cells[2].textContent=sum(rows,r=>r.alive)
     cells[3].textContent=sum(rows,r=>r.traffic[0]+r.traffic[1])
    }
    const rate=k=>(100*sum(learned,r=>r.probes[k])/sum(learned,r=>r.probes.awake)).toFixed(1)+'%'
    $('effect26').textContent='On '+total('n').toLocaleString('en-US')+' observed forecasts, the learner called '+
     total('hits').toLocaleString('en-US')+' of '+total('turns').toLocaleString('en-US')+' sharp turns. Substituting the fixed trend changed a motor command on '+
     rate('trend')+' of awake probes. Substituting the current reading changed one on '+rate('hold')+'.'
   }
   select.onchange()
  }).catch(()=>{select.disabled=true})
 }
 function start(refreshAll){
  matchMedia('(max-width:640px)').addEventListener('change',()=>{if(animal&&$('languageLab').open&&p.anticipation)chart()})
  study()
  $('add26').onclick=()=>{configureColumn('v26');sync();refreshAll();update();render();save()}
  $('animal26').onchange=$('test26').onchange=select
  $('offset26').oninput=()=>{shown=false;chart()}
  $('reveal26').onclick=()=>{shown=!shown;chart()}
 }
 return {refresh,start,channel}
})()
