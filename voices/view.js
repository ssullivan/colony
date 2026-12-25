'use strict'
const SignalLab=(()=>{
 const el=id=>document.getElementById(id+'89')
 const pct=x=>Math.round(x*100)+'%'
 const tone=e=>Language.colors[e.band+({scent:0,sound:6,light:9}[e.kind])]
 const channel=e=>Language.names[e.band+({scent:0,sound:6,light:9}[e.kind])]
 const medium={scent:'Chemical',sound:'Sound',light:'Light'}
 let rec,selected,displayed,playing=true,single=false,busy=false,started=0,frame=0,drawn=0,worker
 const round=x=>x.toFixed(4)
 function table(headers,rows){
  return '<div class="scroll89"><table><thead><tr>'+headers.map(s=>'<th>'+s+'</th>').join('')+
   '</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
 }
 function menu(id,options){
  const field=el(id),old=field.value
  field.replaceChildren(...options.map(([value,label])=>new Option(label,value)))
  if(options.some(([value])=>String(value)===old))field.value=old
 }
 function mount(){
  document.title='Colony · The Signal Observatory'
  const host=document.createElement('div')
  host.id='voices'
  host.innerHTML=`
  <div class="line"><a href="./index.html">← Colony</a><small>87 – 89 &nbsp; / &nbsp; The emergence of language</small></div>
  <h1>The Signal Observatory</h1>
  <div class="line"><div class="group">
   <select id="size89" aria-label="Population"><option value="36">36 · Lightweight</option><option value="63">63 · Standard</option><option value="108">108 · Research</option><option value="saved">Copy my pond</option></select>
   <select id="basin89" aria-label="Observed basin"></select>
   <button id="play89" class="primary">Pause</button><button id="step89">One tick</button>
  </div><div class="group"><a href="#decode89">Decode</a> · <a href="#test89">Test playback</a></div></div>
  <p id="status89"></p>
  <div class="board">
   <section class="card">
    <div class="line"><small id="clock89"></small><div class="group">
     <select id="chemical89" aria-label="Concentration"></select>
     <select id="depth89" aria-label="Chemical depth"></select>
    </div></div>
    <canvas id="sea89" width="1200" height="600" aria-label="Chemical field, signals and observed fish, seen from above"></canvas>
    <p id="mapNote89"></p>
    <div class="line"><h2>Transmission history</h2><div class="group">
     <select id="sender89" aria-label="Filter by sender"></select>
     <select id="kind89" aria-label="Filter by medium"><option value="all">All signals</option><option value="sound">Sound</option><option value="light">Light</option><option value="scent">Chemical</option></select>
    </div></div>
    <canvas id="trace89" width="1200" height="160" aria-label="Transmission timeline with one row per signal channel"></canvas>
    <div id="history89"></div>
    <small id="extent89"></small>
    <details><summary id="alarm89">Calls near a predator</summary>
     <p>Recent sound and light pulses from grazers that detected a predator. Any of these could have another purpose.</p>
     <div id="alerts89" class="group"></div></details>
   </section>
   <section class="card">
    <div class="line"><small id="number89">Listening</small><button id="live89">Follow live</button></div>
    <h2 id="title89">Waiting for a signal</h2>
    <p id="source89"></p>
    <small>Sender context</small><div class="bars" id="state89"></div>
    <h3>Who responded?</h3>
    <p id="summary89"></p><div id="links89"></div>
    <details><summary>How responses are measured</summary><p>Each link marks the first reception above 0.01. We repeat that decision without this pulse, preserving other signals and the receiver’s state. A change of 0.001 in turn, thrust or dive counts. More thrust and turning away can overlap. A detected signal can leave the motor command unchanged.</p>
    <p>For chemicals, the timeline records the strongest secretion above 0.1 each stroke. We can isolate its fresh dose only in the same voxel before mixing. The map includes older, mixed trails. A missing link does not prove silence.</p></details>
    <a href="#test89">Replay this transmission ↓</a>
   </section>
  </div>
  <section class="card lower89" id="decode89">
   <small>88 &nbsp; / &nbsp; Independent observer</small><h2>The Rosetta Stone</h2>
   <p>Can an observer infer what a grazer is experiencing from four strokes of signals? Every fourth grazer by ID is held out. The observer sees emissions, local chemical concentrations and timing. It never sends predictions to the fish.</p>
   <div class="group"><button id="fit89" class="primary">Train on this recording</button>
   <button id="export89">Download observations</button><span id="rows89"></span></div>
   <div id="report89" aria-live="polite"></div>
   <p><a href="https://github.com/ssullivan/colony/blob/main/VOICES.md">See the separate 12-sea study and data ↗</a></p>
  </section>
  <section class="card lower89" id="test89">
   <small>89 &nbsp; / &nbsp; Matched copies</small><h2>The Conversation Chamber</h2>
   <p>Replay the selected transmission in predator-free water. Each trial starts with the same receiver. The swimmer stays in place while we measure motor commands. The programmed alarm and its relay are absent.</p>
   <div class="group"><label>Receiver <select id="fish89"></select></label>
   <button id="run89" class="primary">Test playback</button></div>
   <p id="choice89"></p><div id="results89" aria-live="polite"></div>
   <div id="archive89" hidden>
   <h3>Calls from the study</h3>
   <p>Compare a pulse recorded when a grazer detected a predator with the same caller’s previous pulse in that medium, when it detected none. Both play to the chosen receiver in safe water.</p>
   <div class="group"><select id="pair89" aria-label="Archived pair"></select><button id="compare89">Replay both</button></div>
   <div id="pairResult89"></div></div>
   <details><summary>What can this test show?</summary><p>We place a caller 18 units to the side or present the strongest chemical as a local dose. Pulses keep their recorded duration and power. The sequence test uses the last three available emissions from this sender in this medium, 25 strokes apart. The erasure clears only social weights. Silence keeps the receiver’s other memories.</p>
    <p>Two copies hear the same call three times without food or predators. One can update its social weights. The other cannot. A difference in the third response tests social learning. A change of motor command alone does not establish a shared meaning.</p></details>
  </section>
  <p>Analysis stays on this device. Switching populations or basins clears the recording. Your saved pond stays untouched.</p>`
  document.body.append(host)
  if(location.protocol!=='file:')fetch('voices/playback.json?v=89').then(r=>r.json()).then(rows=>{
   const trials=rows.filter(r=>r.t&&r.control)
   if(!trials.length)return
   el('archive').hidden=false
   menu('pair',trials.map((r,i)=>[i,r.seed+' · '+medium[r.kind]+' #'+r.id]))
   el('compare').onclick=()=>{
    play(false)
    const c=p.cells.find(c=>c.id===+el('fish').value)
    if(!c)return
    const pair=trials[+el('pair').value]
    const tests=[pair,pair.control].map((source,i)=>{
     // Foreign callers have a common unfamiliar signature in these two copies.
     const e={...source,id:2147483600,kind:pair.kind,serial:1}
     const q=Conversation.run(p,c,e,[e])
     const delta=q.rows[1].first.map((v,k)=>round(v-q.rows[0].first[k]))
     return [i?'No detection':'Predator detected',channel(e),pct(q.heard),...delta,round(q.rows[1].peak)]
    })
    el('pairResult').innerHTML='<p>Receiver #'+c.id+' · '+pair.seed+' · First response relative to silence. Both calls have the same unfamiliar signature.</p>'+
     table(['Sender context','Band','Reception','Δ turn','Δ thrust','Δ dive','Peak change'],tests)
   }
  }).catch(()=>{el('archive').hidden=true})
 }
 function reset(){
  rec=VoiceRecorder.create()
  started=p.t;selected=null;el('kind').value='all'
  el('sender').replaceChildren();el('history').replaceChildren()
  el('results').replaceChildren();el('report').replaceChildren();el('pairResult').replaceChildren()
  if(worker)worker.terminate()
  worker=null;el('fit').disabled=false
  draw()
 }
 async function load(){
  busy=true
  const size=el('size').value
  let note
  if(size==='saved'){
   const copy=await PondStorage.read()
   if(copy?.basins?.every(q=>q.integrated&&q.social&&q.pain&&q.plumes)){
    strait=copy
    for(const q of strait.basins)initializeBrains(q)
    single=false;p=strait.basins[strait.focus]
    note='Copy of your Combined pond. The original is unchanged.'
   }else{
    el('size').value='36'
    note='No compatible Combined save found. Using a fresh basin.'
   }
  }
  if(el('size').value!=='saved'){
   single=el('size').value==='36'
   $('size65').value=single?'3':'5'
   $('life38').value=size==='63'?'small':'long'
   strait=null
   p=pond('voice-garden',true,'deep','column',true,true,null,schoolSize('combined'))
   setPredation(p,true)
   configureColumn('combined',true)
   note??=single?'One closed basin · 36 founders. No changes to your pond.':'Five linked basins. Only the selected basin is recorded.'
  }
  if(!p.signals||p.language.deaf)note+=' Recording reflects your pond’s disabled signals or reception.'
  el('status').textContent=note
  menu('basin',(single?[p]:strait.basins).map((q,i)=>[i,q.basin.name]))
  el('basin').value=String(strait.focus)
  el('basin').disabled=single
  reset();busy=false
 }
 function tick(){
  if(single)step(p,null,rec)
  else Passage.advance(strait,null,rec)
 }
 function play(on){playing=on;el('play').textContent=on?'Pause':'Resume'}
 function loop(now){
  if(playing&&!busy&&!document.hidden&&now-frame>=65){
   tick();frame=now
   if(now-drawn>140){draw();drawn=now}
  }
  requestAnimationFrame(loop)
 }
 function map(event){
  const canvas=el('sea'),g=canvas.getContext('2d')
  const k=+el('chemical').value,z=+el('depth').value,cols=W/30,plane=cols*24
  g.setTransform(canvas.width/W,0,0,canvas.height/720,0,0)
  g.clearRect(0,0,W,720)
  let peak=0
  g.fillStyle=Language.colors[k]
  for(let i=0;i<plane;i++){
   let v=0
   for(let j=z<0?0:z;j<(z<0?8:z+1);j++)v=Math.max(v,p.field[k*Column.N+i+j*plane])
   peak=Math.max(peak,v)
   const o=Column.sites[i]
   g.globalAlpha=.035+.78*Math.sqrt(v)
   g.fillRect(o.x-14.5,o.y-14.5,29,29)
  }
  function ring(x,y,r,color,alpha,line=2){
   g.globalAlpha=alpha;g.beginPath();g.arc(x,y,r,0,2*Math.PI)
   g.strokeStyle=color;g.lineWidth=line;g.stroke()
  }
  for(const e of p.language.waves){
   const age=p.t-e.t,col=tone(e)
   if(e.kind==='sound'){
    for(const dx of [-W,0,W])for(const dy of [-720,0,720]){
     const r=(age+1)*Language.speed
     if(e.x+dx+r<0||e.x+dx-r>W||e.y+dy+r<0||e.y+dy-r>720)continue
     ring(e.x+dx,e.y+dy,Math.min(Language.range,r),col,e.power*.65)
    }
   }else{
    const glow=g.createRadialGradient(e.x,e.y,0,e.x,e.y,78)
    glow.addColorStop(0,col);glow.addColorStop(1,col+'00')
    g.globalAlpha=e.power;g.fillStyle=glow;g.fillRect(e.x-78,e.y-78,156,156)
   }
  }
  if(event){
   const color=tone(event)
   ring(event.x,event.y,24,color,.93,4)
   g.strokeStyle=color;g.lineWidth=2
   for(const r of event.receivers){
    g.globalAlpha=r.changed?.92:.4;g.beginPath();g.moveTo(event.x,event.y);g.lineTo(r.x,r.y);g.stroke()
    ring(r.x,r.y,14,color,.88)
   }
  }
  for(const c of p.cells){
   g.save();g.translate(c.x,c.y);g.rotate(c.a);g.globalAlpha=.97
   g.fillStyle=c.hunter?'#ff9269':'#d2ffef'
   const s=c.hunter?1.45:1
   g.scale(s,s);g.beginPath();g.ellipse(0,0,12,5,0,0,Math.PI*2)
   g.moveTo(-7,0);g.lineTo(-18,-7);g.lineTo(-18,7);g.fill();g.restore()
  }
  el('mapNote').textContent='Peak concentration '+pct(peak)+' · White grazers · Coral hunters · Rings show sound, glows show light. Lines mark first receptions at recorded positions.'
 }
 function details(e){
  el('number').textContent=e?'Transmission '+e.serial:'Listening'
  el('title').textContent=e?medium[e.kind]+' · '+channel(e):'Waiting for a signal'
  el('title').style.color=e?tone(e):''
  for(const id of ['source','state','summary','links','choice'])el(id).replaceChildren()
  el('run').disabled=true
  if(!e)return
  el('source').textContent=(e.hunter?'Hunter':'Grazer')+' #'+e.id+' · Tick '+e.t+' · '+pct(e.power)+' power · '+e.duration+' tick'+(e.duration===1?'':'s')
  el('state').innerHTML=e.state.map((value,i)=>'<div>'+VoiceRecorder.names[i]+'<span>'+pct(value)+'</span><i><b style="width:'+pct(value)+'"></b></i></div>').join('')
  const heard=e.receivers
  const n=fn=>heard.filter(fn).length
  el('summary').textContent=heard.length+' detected · '+n(r=>r.thrust>.01)+' increased thrust · '+n(r=>r.away)+' turned away · '+n(r=>!r.changed)+' unchanged'
  el('links').innerHTML=heard.map(r=>'#'+r.id+' · t'+r.t+' · '+(r.changed?'Δ turn '+r.turn.toFixed(3):'unchanged')).join('<br>')
  const ids=new Set(heard.map(r=>r.id))
  const choices=p.cells.filter(c=>!c.hunter&&c.id!==e.id).sort((a,b)=>ids.has(b.id)-ids.has(a.id))
  if(document.activeElement!==el('fish'))menu('fish',choices.map(c=>[c.id,'#'+c.id+(ids.has(c.id)?' · heard':'')]))
  el('choice').textContent='Transmission '+e.serial+' · '+medium[e.kind]+' '+channel(e)+' from #'+e.id+
   (e.state[1]?' · Sender detected a predator. Replay tests a possible false alarm.':' · No predator detected by the sender.')
  el('run').disabled=!choices.length
 }
 function choose(e){
  if(!e)return
  selected=e;play(false);el('results').replaceChildren();el('fish').replaceChildren();draw()
 }
 function draw(){
  el('clock').textContent='Tick '+p.t+' · '+p.cells.length+' swimmers'
  const rows=rec.records
  const all=new Set(rows.map(e=>e.id))
  const picker=el('sender')
  if(document.activeElement!==picker)menu('sender',[['all','All senders'],...[...all].sort((a,b)=>a-b).map(id=>[id,'#'+id])])
  const kind=el('kind').value
  const list=rows.filter(e=>(picker.value==='all'||+picker.value===e.id)&&(kind==='all'||kind===e.kind))
  const last=list.at(-1),e=selected||list.findLast(v=>v.receivers.length)||last
  displayed=e;map(e);details(e)
  el('rows').textContent=rec.samples.length+' observations · '+new Set(rec.samples.map(x=>x.id)).size+' grazers'
  const canvas=el('trace'),g=canvas.getContext('2d')
  const from=rows[0]?.t??started,to=Math.max(from+1,p.t)
  const x=v=>8+(v.t-from)/(to-from)*1184
  const y=v=>14+12*(v.band+({scent:0,sound:6,light:9}[v.kind]))
  g.clearRect(0,0,1200,160)
  for(const v of list){
   g.fillStyle=tone(v);g.globalAlpha=.3+.7*v.power;g.fillRect(x(v)-3,y(v)-4,7,8)
  }
  g.globalAlpha=1
  canvas.onclick=evt=>{
   const rect=canvas.getBoundingClientRect()
   let best=Infinity,match
   for(const v of list){
    const d=(x(v)-(evt.clientX-rect.left)*1200/rect.width)**2+(y(v)-(evt.clientY-rect.top)*160/rect.height)**2
    if(d<best){best=d;match=v}
   }
   choose(match)
  }
  el('extent').textContent='Ticks '+from+' – '+p.t+' · '+list.length+' records · Select a mark to pause'
  el('alarm').textContent='Calls near a predator · '+rec.alerts.length+' saved'
  const alerts=el('alerts')
  if(alerts.dataset.last!==String(rec.alerts.at(-1)?.serial)){
   alerts.dataset.last=String(rec.alerts.at(-1)?.serial)
   alerts.replaceChildren()
   for(const alert of rec.alerts.slice().reverse()){
    const btn=document.createElement('button')
    btn.textContent=channel(alert)+' #'+alert.id+' · t'+alert.t
    btn.onclick=()=>choose(alert)
    alerts.append(btn)
   }
  }
  const host=el('history')
  host.replaceChildren()
  const recent=list.slice(-120).reverse()
  const buttons=kind==='all'?[...recent.filter(r=>r.kind!=='scent').slice(0,5),...recent.filter(r=>r.kind==='scent').slice(0,3)]:recent.slice(0,8)
  for(const v of buttons){
   const button=document.createElement('button')
   button.style.setProperty('--tone',tone(v))
   button.textContent='t'+v.t+' · '+channel(v)+' #'+v.id
   button.setAttribute('aria-pressed',v===e)
   button.onpointerdown=()=>play(false)
   button.onclick=()=>choose(v)
   host.append(button)
  }
 }
 function scores(s){
  el('fit').disabled=false
  if(s.error){el('report').textContent=s.error;return}
  const models=Rosetta.models
  const rows=VoiceRecorder.names.map((name,k)=>{
   const best=Math.min(...models.map(m=>s.loss[m][k]))
   const ok=s.events[k]>=5&&s.test-s.events[k]>=5&&s.counts[k]>=5&&s.train-s.counts[k]>=5
   return [name,s.events[k]+' / '+s.test,...models.map(m=>{
    const val=s.loss[m][k],text=round(val)
    return !ok?'—':val===best?'<span class="score89">'+text+'</span>':text
   })]
  })
  const choices=s.bands.map((b,i)=>[i,b]).filter(([,b])=>b.n>=10)
  el('report').innerHTML='<p>'+s.train+' training windows · '+s.test+' held-out windows. Lower mean squared error is better. A dash means fewer than five examples of either outcome in one split.</p>'+
   table(['Context','Observed','Base rate','Linear','Recurrent','Attention'],rows)+
   '<p>Small differences can arise by chance. These samples repeat the same fish. Even accurate context predictions would leave the receiver’s interpretation open.</p>'+
   (choices.length?'<h3>Which cues coincide?</h3><select id="band89" aria-label="Signal association"></select><div id="rates89"></div>':'')
  if(!choices.length)return
  menu('band',choices.map(([i,b])=>[i,(i<6?'Chemical ':i<9?'Sound ':'Light ')+Language.names[i]+' · '+b.n+' windows']))
  el('band').onchange=()=>{
   const b=s.bands[+el('band').value]
   el('rates').innerHTML=table(['Held-out context','With signal','All windows'],VoiceRecorder.names.map((label,j)=>[label,pct(b.events[j]/b.n),pct(s.events[j]/s.test)]))
  }
  el('band').onchange()
 }
 function train(){
  if(rec.samples.length<60){el('report').textContent='Collect at least 60 observation windows first.';return}
  el('fit').disabled=true
  el('report').textContent='Training three observers on a snapshot…'
  const rows=rec.samples.slice()
  const fallback=()=>{
   try{scores(Rosetta.live(rows))}catch(e){scores({error:e.message})}
  }
  if(location.protocol==='file:'||!window.Worker)return fallback()
  if(worker)worker.terminate()
  worker=new Worker('voices/decoder.js?v=89')
  worker.onmessage=e=>{scores(e.data);worker.terminate();worker=null}
  worker.onerror=e=>{e.preventDefault();worker.terminate();worker=null;fallback()}
  worker.postMessage(rows)
 }
 function test(){
  play(false)
  const c=p.cells.find(c=>c.id===+el('fish').value)
  if(!c||!displayed)return
  selected=displayed
  const q=Conversation.run(p,c,selected,rec.records.includes(selected)?rec.records:[selected])
  const label=q.heard>.01?'Initial reception '+pct(q.heard):'No strong first reception. Check line of sight and sensitivity.'
  el('results').innerHTML='<h3>Receiver #'+c.id+' · Transmission '+selected.serial+'</h3><p>'+label+
   ' · First command in each copy. Peak change is the largest motor difference from silence across that trial.</p>'+
   table(['Trial','Turn','Thrust','Dive','Peak change'],q.rows.map(r=>[r.name,...r.first.map(round),round(r.peak)]))+
   '<p>'+(q.order==null?'Record another transmission from the same sender in this medium to test order.':
    q.sequence+' signals · Largest command difference between forward and reverse order '+round(q.order)+'.')+
   ' '+(q.lessons?q.lessons+' completed social observations. With learning on versus frozen, the third response differed by '+round(q.learning)+'.':
    'No completed social lesson. Chemicals have no individual caller signature.')+'</p>'
 }
 async function start(){
  mount()
  menu('chemical',Language.names.slice(0,6).map((v,i)=>[i,'Chemical '+v]))
  menu('depth',[[-1,'All depths'],...Array.from({length:8},(_,i)=>[i,Math.round(22.5*i)+'–'+Math.round(22.5*(i+1))+' m'])])
  el('size').onchange=load
  el('basin').onchange=()=>{strait.focus=+el('basin').value;p=strait.basins[strait.focus];reset()}
  el('play').onclick=()=>{play(!playing);if(playing){selected=null;el('results').replaceChildren()}}
  el('step').onclick=()=>{play(false);tick();el('results').replaceChildren();draw()}
  el('live').onclick=()=>{selected=null;el('results').replaceChildren();play(true);draw()}
  for(const id of ['kind','sender'])el(id).onchange=()=>{selected=null;draw()}
  for(const id of ['chemical','depth'])el(id).onchange=draw
  el('fit').onclick=train
  el('export').onclick=()=>{
   const anchor=document.createElement('a')
   const file={width:W,seed:p.seed,basin:p.basin.i,tick:p.t,targets:VoiceRecorder.names,thresholds:VoiceRecorder.thresholds,records:rec.records,alerts:rec.alerts,samples:rec.samples}
   anchor.href=URL.createObjectURL(new Blob([JSON.stringify(file)],{type:'application/json'}))
   anchor.download='colony-voices-'+p.t+'.json';anchor.click()
   setTimeout(()=>URL.revokeObjectURL(anchor.href),1000)
  }
  el('fish').onfocus=()=>play(false)
  el('fish').onchange=()=>{el('results').replaceChildren();el('pairResult').replaceChildren()}
  el('pair').onchange=()=>el('pairResult').replaceChildren()
  el('run').onclick=test
  await load()
  requestAnimationFrame(loop)
 }
 return {start}
})()
