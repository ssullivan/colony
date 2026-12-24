'use strict'

;(()=>{
 const T=Temporal,lab=TimeTrial,$=id=>document.getElementById(id)
 const colors=['#fee899','#fa9977','#8adfff','#bcabff','#7af6bb','#ffa8d3']
 const legacy=new URLSearchParams(location.search).get('legacy')==='1'
 const v19=!legacy&&new URLSearchParams(location.search).get('version')!=='18'
 const v20=v19&&new URLSearchParams(location.search).get('version')!=='19'
 const key='colony.temporal.v'+(v20?20:legacy?17:v19?19:18)
 if(v19){
  DreamView.init()
  if(v20)SkepticView.init(()=>selected)
  else{
   document.title='The Dreaming Mind · Colony'
   $('previousMind').hidden=false
   $('previousMind').href='temporal.html'
   $('previousMind').textContent='v20 ↗'
  }
  $('revisionStudy').hidden=$('modeLabel').hidden=$('priorHabitat').hidden=true
 }else{
  document.body.dataset.edition=legacy?'17':'18'
  $('dreamHabitat').hidden=$('openDreamStudy').hidden=$('options19').hidden=true
  $('originalLab').textContent='Open v17 save ↗'
  $('title').innerHTML='The Self-Improving <em>Brain</em>'
  $('subtitle').textContent='Can a swimmer learn to make better forecasts while it sleeps?'
  $('archive').textContent='Return to v20 ↗'
  $('archive').href='temporal.html'
  document.querySelector('header span').textContent='18 / Time lab'
  document.title='The Self-Improving Brain · Colony'
 }
 if(legacy){
  $('originalLab').hidden=true
  $('title').innerHTML='The Temporal <em>Brain</em>'
  $('subtitle').textContent='Original v17 experiment · no forecast head or sleep revisions'
  $('archive').href='temporal.html'
  $('archive').textContent='Return to v20 ↗'
  $('revisionStudy').hidden=$('modeLabel').hidden=true
  document.querySelector('header span').textContent='17 / Time lab'
  document.title='The Temporal Brain · Colony'
 }
 let p,paused=false,rate=1,selected,unit=0,trace=[],debt=0,last=0,stamp=0,lastSave=0
 try{
  const saved=JSON.parse(localStorage.getItem(key))
  if(saved){p=saved.p;paused=saved.paused;rate=saved.rate;unit=saved.unit||0;selected=p.cells.find(c=>c.id===saved.id)}
 }catch{}
 if(!p){
  p=T.create('lagoon',true,v19?'dream':legacy?'legacy':'adaptive')
  if(v19)Dreaming.calibrate(p,true)
  if(v20){
   p.calendar=Dreaming.tide(p.seed,'shift')
   Skepticism.equip(p,'evolving')
  }
 }
 const save=()=>{
  try{localStorage.setItem(key,JSON.stringify({p,paused,rate,unit,id:selected?.id}))}
  catch{$('saveWarning').hidden=false}
 }
 const pct=n=>Math.round(n*100)+'%'
 const points=n=>(n>0?'+':'')+(100*n).toFixed(1)+' pp'
 const row=(...values)=>'<tr>'+values.map(v=>'<td>'+v+'</td>').join('')+'</tr>'
 function table(labels,rows){
  return '<div class="scroll"><table><thead><tr>'+labels.map(v=>'<th>'+v+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>'
 }
 function focus(c,k=0){
  selected=c;unit=k;trace=[]
  $('units').replaceChildren()
  if(c)c.memory.forEach((_,i)=>{
   const button=document.createElement('button')
   button.setAttribute('aria-label','Memory state '+(i+1))
   button.onclick=()=>{unit=i;trace=[];inspect()}
   $('units').append(button)
  })
  inspect()
 }
 function inspect(){
  const c=selected
  RevisionView.inspect(c,p.mode)
  if(v19)DreamView.inspect(c,p)
  if(v20)SkepticView.inspect(c,p)
  for(const id of ['prev','next','probe','ablate'])$(id).disabled=!c
  if(!c){
   $('who').textContent='Extinct'
   for(const id of ['meta','unitCount','unitInfo','state','rest','energy','hunger','traits','peerInput','motorProbe'])$(id).textContent=''
   $('pressure').style.width='0'
   $('history').getContext('2d').clearRect(0,0,650,116)
   return
  }
  const type=c.g.type
  const [threshold,length,wake,clock,replay]=c.g.sleep
  if($('genes').open)$('traits').innerHTML=table(['Trait','Value'],[
   row('Base sleep threshold',pct(.6+.4*threshold)),row('Max. rest',Math.round(28+96*length)+' ticks'),
   row('Wake sensitivity',pct(wake)),row('Rhythm',Math.round(260+280*clock)+' ticks'),
   row('Replay strength',pct(replay)),row('Forward thrust',pct(c.thrust)),row('Chemical outputs',c.signals.map(pct).join(' / '))])
  $('who').style.color=colors[type]
  $('who').textContent=T.names[type]+' #'+c.id
  $('meta').textContent='Gen. '+c.gen+' · '+c.age.toLocaleString()+' ticks · '+(c.mind?.dreams??c.replays??0)+' replays'
  $('rest').textContent=c.asleep?'Sleeping · '+c.left+' left':'Sleep pressure '+pct(Math.min(1,c.pressure))
  $('energy').textContent=Math.ceil(c.e)+' energy'
  $('hunger').textContent=pct(T.hunger(c))+' hungry'
  if($('senses').open){
   const r=T.probe(p,c)
   $('peerInput').textContent='Neighbors · '+r.local.map((v,i)=>'ABC'[i]+' '+pct(v)).join('   ')+
    (r.heard?'':' · No extra input')
   const entry=(name,a)=>row(name,(a.turn*180/Math.PI).toFixed(2)+'°',(100*a.thrust).toFixed(1)+'%')
   $('motorProbe').innerHTML=table(['Input','Turn','Thrust'],[entry('Current',r.current),
    entry('No peers',r.quiet),entry('Full',r.full),entry('Hungry',r.hungry)])
  }
  $('pressure').style.width=pct(Math.min(1,c.pressure))
  $('unitCount').textContent=c.memory.length+' states · select one'
  c.memory.forEach((v,i)=>{
   const btn=$('units').children[i]
   btn.setAttribute('aria-pressed',i===unit)
   btn.title='State '+(i+1)+' · '+v.toFixed(5)
   btn.style.setProperty('--tone',v<0?'#ff927e':'#67e4cf')
   btn.style.setProperty('--level',Math.min(1,.04+Math.sqrt(Math.abs(v))*1.7))
  })
  const s=c.g.ssm?.[unit-(type===4?16:0)]
  let desc=s?'Base decay '+Math.round(2**s[0]).toLocaleString()+' ticks':type?'Gated memory':'Recurrent memory'
  if(type===5)desc+=' · Period '+Math.round(2**s[7])
  $('unitInfo').textContent='№ '+(unit+1)+' · '+desc
  $('state').textContent=c.memory[unit].toFixed(5)+' · 200 ticks'
  const g=$('history').getContext('2d')
  g.clearRect(0,0,650,116)
  g.fillStyle='#33545b';g.fillRect(0,57,650,2)
  g.beginPath();g.strokeStyle=colors[type];g.lineWidth=3
  const max=Math.max(.0001,...trace.map(Math.abs))
  trace.forEach((v,i)=>g.lineTo(648-(trace.length-1-i)*3.22,58-v/max*51))
  g.stroke()
 }
 const canvas=$('pool'),g=canvas.getContext('2d')
 function dot(x,y,r,color){
  g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fillStyle=color;g.fill()
 }
 function halo(x,y,r,col){
  const bg=g.createRadialGradient(x,y,0,x,y,r)
  bg.addColorStop(0,col);bg.addColorStop(1,col.slice(0,7)+'00')
  dot(x,y,r,bg)
 }
 function patch(x,active,color,text){
  g.save();g.translate(x,T.mid)
  const r=T.radius
  halo(0,0,200,active?color+'48':color+'10')
  g.strokeStyle=active?color+'af':color+'66'
  g.setLineDash([4,6]);g.lineWidth=1.4
  g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.stroke()
  g.setLineDash([])
  if(active)for(let j=1;j<=62;j++){
   const q=j*2.4+.001*p.t,d=82*Math.sqrt(j/62)
   const x=Math.cos(q)*d,y=Math.sin(q)*d
   halo(x,y,12,color+'70');dot(x,y,1.9+.8*Math.sin(j+p.t*.07),color)
  }
  g.textAlign='center';g.font='18px monospace';g.fillStyle=color
  g.fillText(text,0,127)
  g.restore()
 }
 function fish(c){
  const col=colors[c.g.type],chosen=c===selected
  g.save();g.translate(c.x,c.y)
  if(chosen){
   g.strokeStyle='#e4ffe7';g.lineWidth=1.5;g.beginPath();g.arc(0,0,24,0,Math.PI*2);g.stroke()
  }
  if(v19&&c.asleep){
   halo(0,0,chosen?60:36,'#ad7aff84')
   for(let i=0;i<3;i++){
    const a=p.t*.048+2.094*i
    dot(24*Math.cos(a),19*Math.sin(a),2,'#e4caff')
   }
  }
  if(c.asleep){g.fillStyle='#d7e5f2';g.font='16px Georgia';g.fillText('z',10,-14);g.globalAlpha=.5}
  g.rotate(c.a)
  const wave=Math.sin(.29*p.t+c.id)*c.thrust
  halo(0,0,27,col+'66')
  g.fillStyle=col
  g.beginPath();g.moveTo(12,0);g.bezierCurveTo(9,-11,-4,-6,-10,wave)
  g.lineTo(-20,-7+6*wave);g.lineTo(-16,5*wave);g.lineTo(-20,7+6*wave);g.lineTo(-10,wave)
  g.bezierCurveTo(-5,6,9,11,12,0);g.fill()
  g.fillStyle='#ffffff9c';g.beginPath();g.moveTo(3,0);g.lineTo(-6,10);g.lineTo(-4,0);g.fill()
  dot(6,-2,1.9,'#12353b')
  g.restore()
 }
 function paint(){
  const sky=v19?Dreaming.weather(p.calendar):null
  const on=sky?sky.on:T.bloom(p.t),sun=p.light ? .5+.5*Math.sin(p.t*Math.PI/200):0
  g.setTransform(1.5,0,0,1.5,0,0)
  g.fillStyle='#041923';g.fillRect(0,0,960,540)
  halo(340,45,740,'#11747d83');halo(890,530,550,'#1555865a')
  g.globalAlpha=.14+sun*.34
  for(let j=0;j<16;j++){
   const x=80*j+25*Math.sin(j+p.t*.002)
   const beam=g.createLinearGradient(x,0,x-40,440)
   beam.addColorStop(0,'#87efdc46');beam.addColorStop(1,'#62f3ea00')
   g.fillStyle=beam;g.beginPath();g.moveTo(x,0);g.lineTo(x+15+j%5*13,0);g.lineTo(x-210,500);g.lineTo(x-320,500);g.fill()
  }
  g.globalAlpha=1
  for(let j=0;j<450;j++)dot((j*531.28+.08*p.t)%960,(j*123.29+8*Math.cos(p.t*.006+j)+540)%540,.6+j%3*.44,'#8cebd442')
  if(sky)halo(745,130,445,'#8f6df443')
  patch(T.west,true,'#a9ebbc',sky&&sky.west<1?'LEAN':'STEADY')
  patch(T.east,on,'#ffce87',on?'BLOOM':'DORMANT')
  if(sky)DreamView.paint(g,p,sky)
  else{
   const x=52,y=492,w=856
   g.fillStyle='#8ed1cd45';g.fillRect(x,y,w,4)
   g.fillStyle='#ffcd87';g.fillRect(x+w*.75,y,w*.1625,4)
   dot(x+w*(p.t%400)/400,y+2,6,'#faffed')
   g.font='16px monospace';g.fillStyle='#bed8cf';g.textAlign='left'
   g.fillText('0',x,522);g.fillText('300',x+w*.75-14,522);g.fillText('400',x+w-26,522)
   $('clock').textContent=on?'Bloom · '+(365-p.t%400)+' left':'Bloom in '+((700-p.t%400)%400)
  }
  for(const c of p.cells)if(c!==selected)fish(c)
  if(selected)fish(selected)
  $('stamp').textContent=(p.light?'☼':'☾')+' Tick '+p.t.toLocaleString()
 }
 canvas.onclick=e=>{
  const b=canvas.getBoundingClientRect(),x=(e.clientX-b.left)*960/b.width,y=(e.clientY-b.top)*540/b.height
  let found,dist=32
  for(const c of p.cells){
   const d=Math.hypot(c.x-x,c.y-y)
   if(d<dist){dist=d;found=c}
  }
  if(found){focus(found);paint()}
 }
 function cycle(dir){
  focus(p.cells[(p.cells.indexOf(selected)+dir+p.cells.length)%p.cells.length])
  paint()
 }
 $('next').onclick=()=>cycle(1)
 $('prev').onclick=()=>cycle(-1)
 $('senses').ontoggle=$('genes').ontoggle=inspect
 const rows=T.names.map((name,i)=>{
  const tr=document.createElement('tr')
  tr.innerHTML='<td><button><i style="background:'+colors[i]+'"></i>'+name+'</button></td>'+'<td></td>'.repeat(7)
  tr.querySelector('button').onclick=()=>{
   const group=p.cells.filter(c=>c.g.type===i)
   focus(group[(group.indexOf(selected)+1)%group.length],i===4?16:0)
   paint()
  }
  $('rows').append(tr)
  return tr
 })
 function census(){
  $('population').textContent=p.cells.length+' alive · '+(p.serial-36)+' births'
  rows.forEach((tr,i)=>{
   const s=p.stats[i],group=p.cells.filter(c=>c.g.type===i)
   const values=[group.length,s.births,group.length?Math.max(...group.map(c=>c.gen)):'—',s.exposed?pct(s.transitions/s.exposed):'—',s.ticks?pct(s.sleeping/s.ticks):'—',
    (T.costs[i]*1000).toFixed(2),s.cost?(100*s.births/s.cost).toFixed(2):'—']
   tr.classList.toggle('active',selected?.g.type===i)
   tr.querySelector('button').disabled=!group.length
   values.forEach((v,j)=>tr.children[j+1].textContent=v)
  })
  const graph=$('share').getContext('2d'),w=1800/p.history.length
  graph.clearRect(0,0,1800,76)
  p.history.forEach(({n},j)=>{
   let y=0
   const total=n.reduce((a,b)=>a+b,0)||1
   n.forEach((count,i)=>{
    const h=count/total*76
    if(count){graph.fillStyle=colors[i];graph.fillRect(j*w,y,w+1,h+.4)}
    y+=h
   })
  })
 }
 function controls(){
  $('play').textContent=paused?'Run':'Pause'
  for(const b of document.querySelectorAll('[data-rate]'))b.setAttribute('aria-pressed',+b.dataset.rate===rate)
 }
 $('play').onclick=()=>{paused=!paused;controls();inspect();census();paint();save()}
 for(const b of document.querySelectorAll('[data-rate]'))b.onclick=()=>{rate=+b.dataset.rate;debt=0;controls();save()}
 $('setup').onclick=()=>{
  if(v19){
   if(v20)$('reason').value=p.reasoning
   $('worldMode').value=p.calendar.law;$('sleepMode').value=p.replay
   $('calibrate').checked=p.cells.length?!!p.cells[0].mind.cal:true
   $('planner').checked=p.cells.length?!!p.cells[0].mind.plan:true
  }
  $('revise').checked=p.mode==='adaptive'
  $('seed').value=p.seed;$('light').checked=p.light;$('config').showModal()
 }
 for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>b.closest('dialog').close()
 $('newrun').onsubmit=e=>{
  e.preventDefault()
  const mode=v19?'dream':legacy?'legacy':$('revise').checked?'adaptive':'fixed'
  p=T.create($('seed').value.trim(),$('light').checked,mode,+$('sleepMode').value,$('worldMode').value)
  if(v19){
   if($('calibrate').checked)Dreaming.calibrate(p,$('planner').checked)
   else if($('planner').checked)for(const c of p.cells)c.mind.plan=true
  }
  if(v20)Skepticism.equip(p,$('reason').value)
  rate=1;paused=false;debt=0
  focus(p.cells[10],16);controls();census();paint();save()
  $('config').close()
 }
 function tick(){
  T.step(p)
  if(!p.cells.includes(selected)){
   const kin=p.cells.find(c=>c.g.type===selected?.g.type)
   focus(kin||p.cells[0])
  }
  if(selected){
   trace.push(selected.memory[unit])
   if(trace.length>200)trace.shift()
  }
 }
 function frame(t){
  const dt=Math.min(125,t-last);last=t
  if(!paused&&!document.hidden&&!document.querySelector('dialog[open]')&&p.cells.length){
   debt=Math.min(512,debt+dt*.02*rate)
   const until=performance.now()+17
   while(debt>=1&&p.cells.length&&performance.now()<until){tick();debt--}
   paint()
   if(t-stamp>120||!p.cells.length){inspect();census();stamp=t}
   if(t-lastSave>7000){save();lastSave=t}
  }
  requestAnimationFrame(frame)
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)save();last=performance.now()})
 window.addEventListener('pagehide',save)
 const first=selected||p.cells.find(c=>c.id===11)||p.cells[0]
 focus(first,selected?unit:first?.g.type===4?16:0)
 controls();census();paint();requestAnimationFrame(frame)
 function showTest(){
  const mute=+$('lesion').value
  const {intact:a,control:b,retention}=lab.examine(selected.g,mute,$('blind').checked)
  $('controlName').textContent=mute<0?'Cleared':'Silent № '+(mute+1)
  const ctx=$('paths').getContext('2d')
  ctx.clearRect(0,0,1220,302)
  const px=t=>96+t*1100/lab.end
  ctx.fillStyle='#526244'
  for(let t=0;t<lab.end;t++)if(lab.pulse(t))ctx.fillRect(px(t),45,1,220)
  ctx.fillStyle='#ffdb8730'
  ctx.fillRect(93,272-(T.east+T.radius)/960*232,1104,T.radius*2/960*232)
  ctx.fillStyle='#fff4c4';ctx.font='22px Arial'
  ctx.fillText('East',17,86);ctx.fillText('West',17,241)
  ctx.fillText('Scheduled',px(0),31);ctx.fillText('Skipped',px(1900)-40,31);ctx.fillText('Delayed +80',px(2430),31)
  ctx.fillRect(px(1900),45,2,220)
  for(const [path,col] of [[b.x,'#fc9876'],[a.x,'#80f6d5']]){
   ctx.beginPath();ctx.lineWidth=4;ctx.strokeStyle=col
   path.forEach((x,i)=>ctx.lineTo(px(4*i),272-x/960*232))
   ctx.stroke()
  }
  ctx.fillStyle='#a9c6c0';ctx.font='19px monospace'
  for(let t=0;t<=3600;t+=400)ctx.fillText(t,px(t)-12,290)
  const score=(label,r)=>row(label,pct(r.early),pct(r.expected),points(r.anticipation),points(r.shift))
  $('scores').innerHTML=table(['Copy','Early','Due','Due − early','Shift'],[score('Intact',a),score('Control',b)])
  const latency=(label,r)=>row(label,...r.returns.map(t=>t==null||t>=65?'—':t))
  $('arrivals').innerHTML=table(['Arrival in ticks','Delay 1','Delay 2','Delay 3','Delay 4'],[latency('Intact',a),latency('Control',b)])
  const diff=a.anticipation-b.anticipation
  $('meaning').textContent=(a.camped?'The swimmer stayed at the bloom site throughout the gap. ':
   'The intact swimmer spent '+pct(a.learned)+' of training bloom time at the east patch. ')+
   'Its timing score differed from the control by '+points(diff)+'. One trial cannot establish an internal clock.'
  $('pulse').textContent=retention.map(s=>s.tick+' ticks · '+s.rms.toExponential(2)).join('   /   ')
 }
 function openTest(mute){
  $('tested').textContent=T.names[selected.g.type]+' #'+selected.id+' · tank paused'
  $('lesion').replaceChildren(new Option('Clear every tick',-1))
  selected.memory.forEach((v,i)=>$('lesion').add(new Option('Silence state '+(i+1),i)))
  $('lesion').value=mute
  $('test').showModal()
  showTest()
 }
 $('ablate').onclick=()=>openTest(unit)
 $('probe').onclick=()=>openTest(-1)
 $('lesion').onchange=$('blind').onchange=showTest
 let worker
 function display(data){
  const rows=data.map(r=>{
   const sum=k=>r.living.reduce((n,g)=>n+g[k],0)
   const n=sum('n'),score=(sum('due')-sum('early'))/n
   return row(r.seed,r.light?'Daylight':'Dark',n,n?points(score):'—',n?points(sum('cleared')/n):'—',n?points(sum('shift')/n):'—')
  })
  const byType=T.names.map((name,i)=>{
   let n=0,delta=0,control=0,day=0
   for(const trial of data){
    const r=trial.living[i]
    n+=r.n;delta+=r.due-r.early;control+=r.cleared
    if(trial.light)day+=r.n
   }
   return row(name,day,n-day,n?points(delta/n):'—',n?points(control/n):'—')
  })
  $('results').innerHTML=table(['Seed','Raised in','Alive','Due − early','Cleared','Shift'],rows)+
   '<p>Values are means across survivors, in percentage points. A higher timing score means more time at the patch just before the missed bloom than half a cycle earlier. The control clears recurrent and state-space memory each tick.</p>'
  $('results').insertAdjacentHTML('beforeend','<h3>Survivors by architecture</h3>'+
   table(['Architecture','Daylight','Dark','Due − early','Cleared'],byType)+
   '<p>Counts pool completed runs. Timing scores average the living swimmers in both conditions. Related swimmers are not independent trials.</p>')
  $('download').hidden=false
  $('download').onclick=()=>{
   const link=document.createElement('a')
   link.download='colony-temporal.json'
   link.href=URL.createObjectURL(new Blob([JSON.stringify({ticks:4800,architectures:T.names,runs:data},null,2)],{type:'application/json'}))
   link.click()
   setTimeout(()=>URL.revokeObjectURL(link.href),1000)
  }
 }
 function stop(msg){
  worker?.terminate();worker=null
  $('batch').textContent='Compare three seeds'
  $('progress').textContent=msg
 }
 $('batch').onclick=async()=>{
  if(worker){stop('Stopped.');return}
  $('results').replaceChildren()
  $('download').hidden=true
  $('progress').textContent='Starting paired runs…'
  $('batch').textContent='Stop'
  const data=[]
  function done(r){
   data.push(r);display(data)
   $('progress').textContent=data.length+' of 6 runs complete'
   if(data.length===6)stop('All six runs complete.')
  }
  if(location.protocol==='file:'){
   const job=worker={terminate(){}}
   const yieldFrame=()=>new Promise(resolve=>setTimeout(resolve,0))
   for(const seed of ['lagoon','kelp','sand'])for(const light of [true,false]){
    const q=T.create(seed,light)
    for(let t=0;t<4800;t++){
     if(worker!==job)return
     if(t%80===0)await yieldFrame()
     T.step(q)
    }
    const living=lab.score([])
    for(const c of q.cells){
     await yieldFrame()
     if(worker!==job)return
     const group=living[c.g.type],one=lab.score([c])[c.g.type]
     for(const k in one)group[k]+=one[k]
    }
    done({seed,light,living})
   }
   return
  }
  worker=new Worker('time-worker.js?v=18')
  worker.onerror=()=>stop('Could not run the comparison. Reload to try again.')
  worker.onmessage=e=>done(e.data)
 }
})()
