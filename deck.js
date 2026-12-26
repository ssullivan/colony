'use strict'

function setupDeck(){
 const main=document.querySelector('main'),viewport=$('viewport'),canvas=$('ocean')
 let mode='experiment',camera='side',yaw=0,pitch=0,zoom=1,pose,renderer,drag,shift=false
 let portrait=false,dragFrame,bank=null,rulerHeight
 let centre=null,depth=1,glideAt=0
 const clamp=(n,max)=>Math.min(max,Math.max(0,n))
 const depthMenu=$('depth96')
 try{if(localStorage.getItem('colony.depth')==='3')depth=3}catch{}
 depthMenu.value=String(depth)
 depthMenu.onchange=()=>{
  depth=Number(depthMenu.value);rulerHeight=null
  try{localStorage.setItem('colony.depth',String(depth))}catch{}
  draw()
 }
 function unclutter(hide){
  document.body.classList.toggle('quiet96',hide)
  $('quiet96').setAttribute('aria-pressed',String(hide))
  $('quiet96').textContent=hide?'Controls':'Hide controls'
 }
 $('quiet96').onclick=()=>unclutter(!document.body.classList.contains('quiet96'))
 document.addEventListener('keydown',e=>{if(e.key==='Escape')unclutter(false)})
 const effects=new Float32Array([1,1,1,1])
 for(const [i,key] of ['shadow98','shafts98','caustics98','ao98'].entries()){
  const control=$(key)
  try{control.checked=localStorage.getItem('colony.'+key)!=='off'}catch{}
  effects[i]=+control.checked
  control.onchange=()=>{
   effects[i]=+control.checked
   try{localStorage.setItem('colony.'+key,control.checked?'on':'off')}catch{}
   draw()
  }
 }
 const detail=$('reefDetail')
 const mobile=matchMedia('(max-width: 700px), (pointer: coarse) and (max-height: 700px), (pointer: coarse) and (max-width: 1024px)')
 try{
  const saved=localStorage.getItem('colony.reefDetail')
  if(['full','light'].includes(saved))detail.value=saved
 }catch{}
 detail.onchange=()=>{
  try{localStorage.setItem('colony.reefDetail',detail.value)}catch{}
  draw()
 }
 const showing=()=>mode!=='experiment'&&!!p.column
 const inspecting=()=>mode==='inspect'
 const activate=(buttons,attr,value)=>{
  for(const button of buttons)button.setAttribute('aria-pressed',button.dataset[attr]===value)
 }
 const steering={
  evolved:'Each swimmer inherits its own mix of neural steering and planner commands.',
  neural:'Inherited weights respond to the predicted miss. Preset moves cannot take over.',
  planner:'When a target is present, the planner can replace inherited steering with a preset move.'
 }
 function sync(){
  $('toggleTime').textContent=paused?'▶':'Ⅱ'
  $('toggleTime').setAttribute('aria-label',paused?'Run simulation':'Pause simulation')
  activate(document.querySelectorAll('[data-speed]'),'speed',String(speed))
  activate($('modes').children,'mode',mode)
  activate($('cameras').children,'view',camera)
  PassageView.sync()
  const viewed=live97?.view()??p
  if(bank&&(bank.id!==viewed.basin?.id||!viewed.shore95||mode!=='observe'))setCamera('side')
  $('drift98').hidden=!!strait?.ocean||renderer?.backend!=='WebGL'||mode!=='observe'
  $('visit95').hidden=!viewed.shore95
  $('bank95').hidden=!bank
  if(bank)$('bankLabel95').textContent='Bed '+(bank.index+1)+' / '+viewed.shore95.sites.length
  $('portrait24').setAttribute('aria-pressed',portrait)
  $('portrait24').textContent=portrait?'Show habitat':'Close-up'
  $('portraitInfo24').hidden=!portrait
  viewport.classList.toggle('portrait',portrait)
  $('authority').value=p.authority||'evolved'
  $('pilotStudy').hidden=!p.column
  $('upgradeDepth').hidden=!!p.column
  $('pilot').hidden=!p.column
  $('viewer').hidden=!showing()
  $('profile').hidden=!inspecting()
  $('question').hidden=inspecting()||camera!=='side'||zoom!==1
  if(mode!=='observe')unclutter(false)
  main.hidden=showing()
  document.body.dataset.view=mode
  $('depthRuler').hidden=camera!=='side'||pitch!==0||zoom!==1||inspecting()

 }
 function switchTo(next){
  if(!p.column)next='experiment'
  if(next==='inspect'&&!(live97?.view()??p).cells.length)return
  if(next!=='inspect'&&portrait){portrait=false;setCamera('side')}
  if(camera==='drift'&&next!=='observe')setCamera('side')
  mode=next
  if(next==='inspect'){
   if(!live97?.active)selected=focusSwimmer()
   $('individual').append($('neural'))
  }else{
   $('food').before($('neural'))
   if(next==='observe'){selected=null;if(live97?.active)live97.follow(null)}
  }
  zoom=1
  sync();window.scrollTo(0,0)
 }
 function setCamera(type){
  bank=null;rulerHeight=null;centre=null
  camera=type
  pitch=type==='orbit' ? .47:type==='top'?Math.PI/2:0
  yaw=type==='orbit'?-.58:p.ledges&&type==='side'&&!portrait ? .58:0
  if(type==='drift'){
   centre={x:W*.5,y:410,z:-9}
   yaw=.095;pitch=.54;glideAt=performance.now()
  }
  // Above is also the whole-basin overview on narrow screens.
  const w=viewport.clientWidth,h=viewport.clientHeight
  zoom=type==='top'&&w&&h?Math.min(w*.93/W,h*.74/720)/cameraPose(w,h,0,0,1,null,depth).sx:1
 }
 // Keep a moving subject in profile as it turns. A constant, square
 // projection avoids apparent size changes when heading changes.
 function portraitPose(width,height,c){
  const result=cameraPose(width,height,c.a+yaw,pitch,1,c)
  const {right,down,near}=result
  const size=(c.age<180 ? .81:1.03)*(1+.24*c.g[0])*(p.predation&&c.hunter?1.65+.35*c.arms.power:1)
  const scale=Math.min(width*.58,height*.49)*zoom/(40*size)
  result.portrait=true
  result.sx=result.sy=scale
  result.project=o=>{
   const dx=o.x-c.x,dy=o.y-c.y,dz=(o.z-c.z)*3
   const project=v=>dx*v[0]+dy*v[1]+dz*v[2]
   return {x:width/2+scale*project(right),y:height*.493+scale*project(down),d:project(near)}
  }
  return result
 }
 $('portrait24').onclick=()=>{
  portrait=!portrait
  setCamera('side')
  sync();draw()
 }
 function reset(){
  setCamera('side')
  $('obsWorld').value=p.column?'column':'intelligence'
  $('obsWorld').dispatchEvent(new Event('input'))
  switchTo(p.column?'observe':'experiment')
  if(p.column&&p.ledges?.relief&&!portrait)pitch=.26
 }
 function navigate(next){
  switchTo(next);update();render()
 }
 function draw(){
  if(dragFrame){cancelAnimationFrame(dragFrame);dragFrame=null}
  if(!showing())return
  const width=viewport.clientWidth,height=viewport.clientHeight
  if(!width||!height)return
  const adaptive=detail.value==='auto'&&live97?.quality
  const light=!portrait&&(detail.value==='light'||(detail.value==='auto'&&mobile.matches)||!!adaptive)
  $('viewer').classList.toggle('light',light)
  const ratio=Math.min(window.devicePixelRatio||1,light?(adaptive===3 ? .6 : adaptive===2 ? .76 : 1):1.6,1920/width)
  const w=Math.round(width*ratio),h=Math.round(height*ratio)
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  if(!renderer){
   renderer=makeAquarium(canvas,mobile.matches)
   $('sun98').hidden=renderer.backend!=='WebGL'
   $('drift98').hidden=!!strait?.ocean||renderer.backend!=='WebGL'||mode!=='observe'
  }
  canvas.dataset.renderer=renderer.backend
  const pool=live97?.view()??p
  const target=live97?.active?pool.cells.find(c=>c.id===selected?.id):selected
  if(strait?.ocean){
   $('visit95').hidden=!pool.shore95
   if(bank&&bank.id!==pool.basin.id){setCamera('side');$('bank95').hidden=true}
  }
  if(camera==='drift'){
   const now=performance.now()
   const distance=paused||drag||pinch||document.hidden||document.querySelector('dialog[open]')?0:Math.min(100,now-glideAt)*.015
   glideAt=now
   centre={x:(centre.x+distance*Math.sin(yaw)+W)%W,y:(centre.y-distance*Math.cos(yaw)+H)%H,z:-9}
   pose=driftPose(width,height,yaw,pitch,zoom,centre)
  }else pose=portrait&&target?portraitPose(width,height,target):
   cameraPose(width,height,yaw,pitch,zoom*(inspecting()?1.45:1),inspecting()?target:centre??bank?.point,depth)
  if(!$('depthRuler').hidden&&rulerHeight!==height+'-'+width){
   rulerHeight=height+'-'+width
   for(const [i,label] of [...$('depthRuler').children].entries()){
    const y=pose.project({x:W/2,y:360,z:column.levels[i]}).y
    if(label.style.top!==y+'px')label.style.top=y+'px'
   }
  }
  pose.light=light;pose.economy=adaptive===3;pose.effects=effects
  renderer.paint(pool,pose,ratio,target)
  if(pose.drift){
   $('flow25').hidden=$('waves21').hidden=$('lock').hidden=true
   return
  }
  PassageView.draw(pool,pose,w,h,ratio,portrait)
  if(portrait&&target){
   $('waves21').hidden=true
   $('lock').hidden=true
   $('portraitInfo24').textContent='#'+target.id+' · '+(p.predation&&target.hunter?arms.names[target.arms.style]:'Grazer')+
    ' · G'+target.gen+' · '+Math.round(target.z)+' m'+
    (target.body?' · Gill effort '+Math.round(100*target.body.breath)+'%':'')
   return
  }
  LanguageView.draw(pool,pose,w,h,ratio,target)
  $('lock').hidden=!target
  if(target){
   const {x,y}=pose.project(target)
   $('lock').style.left=x+'px';$('lock').style.top=y+'px'
   $('lock').textContent='#'+target.id+' · '+Math.round(target.z)+' m'+(target.nest?.load!=null?' · Carrying a shell':'')
  }
 }
 function details(c,a){
  $('diver').hidden=!p.column
  if(!p.column)return
  const unified=!!c.plasticMind?.unified
  if(unified)$('mind21').hidden=true
  else LanguageView.inspect(c,a)
  const d=c.diving
  if(!$('airBar')){
   $('diver').innerHTML='<div class="row"><b id="zoneDepth"></b><span id="temp"></span></div>'+
    '<div class="row"><span>Oxygen reserve</span><b id="airValue"></b></div><div class="track"><div id="airBar" style="background:#258471"></div></div>'+
    '<div class="row"><span>Hunger</span><b id="appetite"></b></div>'+
    '<div class="row"><span>Axial thrust</span><b id="forwardValue"></b></div>'+
    '<section id="eyes117" hidden></section><div id="phenotype100" hidden></div><p id="work56" hidden></p><p id="attitude35"></p><p id="ache38"></p><p id="feeling63" hidden></p><p id="senses64" hidden></p><div class="row"><span>Vertical thrust</span><b id="diveValue"></b></div>'+
    '<div class="row"><span>Planner influence</span><b id="weightValue"></b></div>'+
    '<p id="breathing23"></p><div id="tactic"></div><details id="social"><summary>Hunger and neighbor signals</summary>'+
    '<p id="alarmStatus"></p><p id="peerEffect"></p><p id="appetiteEffect"></p>'+
    '<p>Each test changes one input in a copy. Values show the largest change in turn, thrust or dive on a 0–1 scale per direction. Older trails and the swimmer’s own scent stay in place.</p>'+
    '<a href="https://github.com/ssullivan/colony#are-they-communicating">Read the six-pond experiment ↗</a></details>'+
    '<details><summary>Inherited diving traits</summary></details>'
   const list=$('diver').lastElementChild
   for(const name of ['Preferred depth','Buoyancy','Oxygen storage','Fin power','Thermal tolerance','Night vision','Planner share']){
    list.insertAdjacentHTML('beforeend','<div class="row"><span>'+name+'</span><b></b></div>')
   }
  }
  DietView.inspect(c,a)
  const genes=c.arms
  $('tactic').hidden=!p.predation
  if(p.predation){
   const traits=c.hunter?'Attack power '+percent(genes.power):
    'Camouflage '+percent(genes.pattern)+' · Spines '+percent(genes.spines)+' · Schooling '+percent(genes.school)
   $('tactic').innerHTML=unified?
    '<b>'+(a.rest?'Resting':'Swimming')+'</b> · Jaw '+(a.rest||a.actuators.jaw<=0?'closed':'open'):
    '<b>'+a.behavior+'</b><br>'+traits
  }
  $('zoneDepth').textContent=column.names[column.band(c.z)]+' · '+c.z.toFixed(1)+' m'
  $('temp').textContent=column.temperature(c,live97?.view()??p).toFixed(1)+' °C'
  const m=c.nest
  $('work56').hidden=!m||(!unified&&c.hunter)
  if(m)$('work56').textContent=(m.load!=null?'Carrying a shell. ':'')+m.placed+' shells placed · '+m.success+' nests braced. '+(m.last||'')
  if(m&&!unified&&p.nests.materials){
   const item=m.load==null?'':p.nests.objects[m.load].stone?'Carrying a pebble. ':'Carrying a shell. '
   $('work56').textContent=item+m.placed+' pieces placed · '+m.success+' shelters. '
   if(m.recall){
    const {prior,visible,amount}=m.recall
    $('work56').textContent+='Last return · remembered '+prior.toFixed(1)+', saw '+visible.toFixed(1)+' before delivery, estimated '+amount.toFixed(1)+' after.'
   }
  }
  if(m?.builder){
   const f=m.builder.focus
   $('work56').textContent+=' '+(f?.age?'Searching for a '+(f.stone?'pebble':'shell')+' last seen '+f.age+' strokes ago. ':'')+
    m.builder.seenAgain+' reacquired.'
   if(p.nests.learning){
    const q=m.credit?.last
    if(q)$('work56').textContent+=' Last values · press '+q.push.toFixed(2)+' · wait '+q.wait.toFixed(2)+'. '+m.credit.updates+' updates.'
   }else if(p.nests.mode!=='threshold')$('work56').textContent+=' '+m.builder.trials+' brace lessons.'
   if(f&&m.builder.path&&!m.touch?.watch&&m.load==null)$('work56').textContent+=m.builder.path.push?' Lining up a push.':' Approaching to carry.'
   if(m.tempo){
    const r=m.tempo.active??m.tempo.last
    if(r)$('work56').textContent+=' '+m.tempo.lessons+' timing lessons. '+(r.push?'Push':'Carry')+' · '+r.ticks+' ticks · '+(r.outcome||'in progress')+'.'
   }
   if(m.touch){
    const t=m.touch
    $('work56').textContent+=' '+t.lessons+' handling lessons. '+(t.watch?'Watching the piece move.':t.last?(t.last.push?'Nudge':'Carry')+(t.last.delivered?' reached the rim.':' missed.'):'')
   }
  }
  if(m?.cause){
   const q=m.cause
   $('work56').textContent=m.placed+' placed · '+q.eye.lessons+' grips · '+q.press[0]+' press trials · '+q.wait[0]+' wait trials. '+
     (q.last?'Last estimate '+q.last.amount.toFixed(1)+' shells. '+m.last+'. ':'')+
     'Predicted hold · press '+percent(Agency.predict(q,true))+' · wait '+percent(Agency.predict(q,false))
  }
  if(m?.look){
   if(m.look.lost)$('work56').textContent+=' A remembered spot looked empty.'
   if(m.look.found)$('work56').textContent+=' A new shell came into view.'
   if(m.look.remembered)$('work56').textContent+=' A hidden shell was recalled.'
   if(m.look.corrected)$('work56').textContent+=' The picture changed its decision.'
  }
  if(m&&unified)$('work56').textContent=m.load!=null?'Carrying a shell':'No object held'
  $('airValue').textContent=$('airBar').style.width=percent(c.air)
  $('appetite').textContent=percent(a.inputs[5])
  $('breathing23').hidden=!c.body
  if(c.body){
   const b=c.body
   $('breathing23').textContent='Gill effort '+percent(b.breath)+' · Distress '+percent(b.distress)+
    ' · Pressure '+percent(b.pressure)+(Math.abs(b.change)<.05?' steady':b.change>0?' rising':' falling')
  }
  if($('social').open&&!live97?.active){
   const delta=(u,v)=>{
    const changes=['turn','thrust','dive'].map(key=>({key,d:Math.abs(u[key]-v[key])}))
    const best=changes.sort((a,b)=>b.d-a.d)[0]
    return best.d<.001?'less than 0.001 change':best.key+' changes by '+best.d.toFixed(3)
   }
   const scent=column.withoutPeers(p,c)
   $('alarmStatus').hidden=unified
   $('alarmStatus').textContent=!p.predation?'Predator alarms are off.':
    (a.relay?'Following an alarm. ':a.alarm?'Sending an alarm. ':'')+
    'Pond total · '+p.race.alarms.toLocaleString()+' ticks following alarms.'
   $('peerEffect').textContent=!p.signals?'Chemical signals are off.':scent?
    'Without fresh neighbor scent · '+delta(a,decide({...p,probeScent:scent},c)):
    'No new neighbor scent detected in this water sample.'
   $('appetiteEffect').textContent='Full vs hungry · '+delta(decide(p,c,undefined,0),decide(p,c,undefined,1))
  }
  $('forwardValue').textContent=(a.thrust<0?'Reverse ':'')+percent(Math.abs(a.thrust))
  $('attitude35').hidden=!c.rim
  if(c.rim)$('attitude35').textContent=(c.bank?'Roll '+Math.round(c.roll*180/Math.PI)+'° · ':'')+'Pitch '+Math.round(c.pitch*180/Math.PI)+'° · Yaw rate '+(c.yawRate*180/Math.PI).toFixed(1)+'°/tick · '+c.rim.reverse+' ticks reversing'
  $('senses64').hidden=!c.hydro
  if(c.hydro)$('senses64').textContent=HydroView.describe(p,c)+(c.hydro.eye?' '+OpticView.describe(c):'')
  $('feeling63').hidden=!a.affect
  if(a.affect){
   const [like,want,up,down]=a.affect
   $('feeling63').textContent='Pleasure '+percent(like)+' · Anticipation '+percent(want)+' · '+
    (down>up?'Disappointment '+percent(down):'Positive surprise '+percent(up))
  }
  $('ache38').hidden=!c.pain
  if(c.pain){
   const v=c.pain.levels,k=v.indexOf(Math.max(...v))
   $('ache38').textContent=(v[k]?Pain.names[k]+' · '+percent(v[k]):'Body signals quiet')+' · '+c.pain.hits+' impacts'
   if(c.warning&&p.warning.mode!=='off')$('ache38').textContent+=' · '+c.warning.turns+' anticipatory strokes'
  }
  $('diveValue').textContent=(a.dive<0?'↑ ':'↓ ')+percent(Math.abs(a.dive))
  $('weightValue').parentElement.hidden=unified
  $('diver').lastElementChild.lastElementChild.hidden=unified
  $('weightValue').textContent=a.gate==null?'No command':percent(a.gate)
  const values=[Math.round(d[0]*180)+' m',...d.slice(1).map(percent)]
  $('diver').querySelectorAll('details b').forEach((node,i)=>node.textContent=values[i])
 }
 $('diver').addEventListener('toggle',e=>{
  if(e.target.id==='social'&&e.target.open&&selected){
   if(live97?.active)live97.after(()=>{if(!paused)$('play').click();render()})
   else details(selected,decide(p,selected))
  }
 },true)
 function follow(style){
  if(live97?.active)return live97.roster(regions=>{
   const hunters=regions.flatMap(b=>b.cells.filter(c=>c.hunter))
   if(!hunters.length)return
   const index=hunters.findIndex(c=>c.id===live97.watching)
   const next=index<0?regions[live97.focus]?.cells.find(c=>c.hunter)||hunters[0]:hunters[(index+1)%hunters.length]
   live97.follow(next.id)
  })
  const basins=style==null&&strait?strait.basins:[p]
  const hunters=basins.flatMap(b=>b.predation?b.cells.filter(c=>c.hunter&&(style==null||c.arms.style===style)):[])
  if(!hunters.length)return
  const index=hunters.indexOf(selected)
  const next=index<0?hunters.find(c=>p.cells.includes(c))||hunters[0]:hunters[(index+1)%hunters.length]
  if(!p.cells.includes(next))focusBasin(basins.findIndex(b=>b.cells.includes(next)),next)
  else selected=next
  navigate('inspect')
  save()
 }
 $('huntToggle').onclick=()=>$('predation').click()
 $('followHunter').onclick=()=>follow()
 $('fixedRoles').onchange=e=>{p.race.fixedRoles=e.target.checked;save()}
 const tactics=arms.names.map((name,i)=>{
  const button=document.createElement('button')
  button.onclick=()=>follow(i)
  $('tactics').append(button)
  return button
 })
 const metrics=[['power','Power','#ad4327'],['pattern','Camouflage','#18604b'],['spines','Spines','#76529b'],['school','Schooling','#1365a1']]
 function raceChart(){
  $('raceStudy').hidden=!p.predation
  if(!p.predation)return
  const now=arms.stats(p),r=p.race
  $('fixedRoles').checked=!!r.fixedRoles
  $('raceSince').textContent='Since day '+Math.floor(r.since/100)
  tactics.forEach((button,i)=>{
   button.hidden=i>=now.counts.length
   if(button.hidden)return
   button.disabled=!now.counts[i]
   button.innerHTML='<b>'+arms.names[i]+'</b>'+now.counts[i]+' alive · '+r.kills[i]+' kills'
  })
  $('defenses').textContent=r.alarms.toLocaleString()+' ticks following alarms · '+r.blocks+' blocked strikes · '+r.recruits+' hunters born to grazers · '+
   p.cells.filter(c=>c.originalHunter).length+' from original hunter lines'
  const g=$('traitsPlot').getContext('2d')
  g.clearRect(0,0,940,184)
  g.strokeStyle='#d5c9b9';g.lineWidth=1
  for(const y of [8,92,176]){g.beginPath();g.moveTo(0,y);g.lineTo(940,y);g.stroke()}
  const series=p.history.filter(s=>p.t-s.t<=2000).concat({t:p.t,arms:now})
  $('traitKey').replaceChildren()
  for(const [key,label,color] of metrics){
   const item=document.createElement('span')
   item.style.color=color
   item.textContent=label+' '+(now[key]==null?'—':percent(now[key]))
   $('traitKey').append(item)
   let connected=false
   g.strokeStyle=g.fillStyle=color;g.lineWidth=4;g.beginPath()
   for(const s of series){
    const value=s.arms?.[key]
    if(value==null){connected=false;continue}
    const x=932-(p.t-s.t)*.462,y=176-value*168
    if(connected)g.lineTo(x,y)
    else g.moveTo(x,y)
    connected=true
   }
   g.stroke()
   if(now[key]!=null){g.beginPath();g.arc(932,176-now[key]*168,6,0,TAU);g.fill()}
  }
 }
 function updateDeck(){
  const pool=live97?.view()??p
  if(!pool.column)return
  if(!pool.cells.length&&inspecting())switchTo('observe')
  $('modes').children[1].disabled=!pool.cells.length
  PassageView.status()
  $('liveDay').textContent='Day '+Math.floor(pool.t/100)
  $('population').textContent=pool.cells.length+(pool.web?.shoal?' + '+pool.web.shoal.fish.length+' silvers':' alive')
  $('tip').textContent=!pool.cells.length?(inhabited()?'Empty basin · Life continues across the passage':'Extinct · Open Experiment to restart'):inspecting()?'Following swimmer #'+selected.id+' · Drag to orbit':mobile.matches?'Drag to orbit · Two fingers to pan or zoom':'Drag to orbit  ·  Shift-drag to pan  ·  Tap water to feed'
  if(strait?.ocean&&!pool.cells.length)$('tip').textContent='Extinct · Start a new seed in Chart'
  if(camera==='drift')$('tip').textContent='Drift  ·  Drag to steer  ·  Above to see the basin'
  const hunters=pool.predation?pool.cells.filter(c=>c.hunter).length:0
  $('huntToggle').setAttribute('aria-pressed',!!pool.predation)
  $('huntToggle').textContent=pool.predation?'Predators · '+hunters:'Predators off'
  $('huntToggle').disabled=!!strait?.ocean||!pool.cells.length
  $('followHunter').hidden=!hunters&&!strait?.basins.some(b=>b.predation&&b.cells.some(c=>c.hunter))
  $('followHunter').textContent=inspecting()&&selected?.hunter?'Next hunter →':'Follow ↗'
  if(showing())return
  raceChart()
  const mean=k=>p.cells.reduce((sum,c)=>sum+k(c),0)/Math.max(1,p.cells.length)
  $('meanZ').textContent=p.cells.length?mean(c=>c.z).toFixed(1)+' m':'Extinct'
  $('gateMean').textContent='Inherited share '+percent(mean(c=>c.diving[6]))
  $('authorityText').textContent=steering[p.authority]
  const g=$('migration').getContext('2d'),series=p.history.filter(s=>s.z!=null&&p.t-s.t<=2000)
  g.clearRect(0,0,940,220)
  g.font='19px monospace'
  $('strata').replaceChildren()
  column.names.forEach((name,i)=>{
   const top=column.levels[i],bottom=column.levels[i+1]
   g.fillStyle=['#29817a','#206a6b','#185466','#163f54','#122d41'][i]
   g.fillRect(0,top*1.2,940,(bottom-top)*1.2+1)
   g.fillStyle='#def3ed';g.fillText(top+'m',8,top*1.2+21)
   const cell=document.createElement('div')
   cell.innerHTML='<b>'+p.cells.filter(c=>column.band(c.z)===i).length+'</b>'+name
   $('strata').append(cell)
  })
  g.strokeStyle='#edffaf';g.lineWidth=4;g.beginPath()
  for(const s of series)g.lineTo(930-(p.t-s.t)*.42,s.z*1.2)
  if(p.cells.length)g.lineTo(930,mean(c=>c.z)*1.2)
  g.stroke()
 }
 $('depthRuler').innerHTML=column.names.map((name,i)=>'<div><b>'+column.levels[i]+' m</b><span>'+name+'</span></div>').join('')
 for(const button of $('modes').children)button.onclick=()=>{
  if(live97?.active&&button.dataset.mode==='inspect'){
   const cells=(live97.view()??p).cells
   if(cells.length)live97.follow(selected?.id??cells.reduce((best,c)=>c.gen>best.gen?c:best).id)
  }else navigate(button.dataset.mode)
 }
 for(const button of $('cameras').children)button.onclick=()=>{setCamera(button.dataset.view);sync();updateDeck();draw()}
 for(const button of document.querySelectorAll('[data-speed]'))button.onclick=()=>{
  Array.from($('speeds').children).find(b=>parseInt(b.textContent)===+button.dataset.speed).click()
 }
 $('toggleTime').onclick=()=>$('play').click()
 $('guideOcean').onclick=()=>$('guide').showModal()
 $('unfollow').onclick=()=>navigate('observe')
 $('addDepth').onclick=()=>{
  if(!p.regions)changing.enable(p,'column')
  p.regime='column'
  column.init(p)
  arms.init(p)
  configureColumn('combined')
  reset();update();render();save()
 }
 $('authority').onchange=e=>{p.authority=e.target.value;update();render();save()}
 $('testSteering').onclick=()=>{
  $('obsWorld').value='column'
  $('obsControl').value='neural'
  $('obsControl').dispatchEvent(new Event('input'))
  $('openObservatory').click()
 }
 function watchBed(index){
  const pool=live97?.view()??p
  if(!pool.shore95)return
  const sites=pool.shore95.sites
  const b=pool.forest.beds[sites[index]]
  setCamera('orbit')
  bank={seed:p.seed,id:pool.basin.id,index,point:{x:b.x,y:b.y,z:(Kelp.crown(b)+Kelp.bottom(b))*.5}}
  pitch=.82
  zoom=depth===1?2.3:3.2
  sync();draw()
 }
 $('visit95').onclick=()=>watchBed(0)
 $('next95').onclick=()=>watchBed((bank.index+1)%(live97?.view()??p).shore95.sites.length)
 $('leave95').onclick=()=>{setCamera('side');sync();draw()}
 function magnify(factor){zoom=Math.max(.7,Math.min(3.2,zoom*factor));sync();draw()}
 $('less').onclick=()=>magnify(.8)
 $('more').onclick=()=>magnify(1.25)
 $('home').onclick=()=>{setCamera('side');sync();draw()}
 canvas.addEventListener('wheel',e=>{e.preventDefault();magnify(e.deltaY<0?1.12:1/1.12)},{passive:false})
 const pointers=new Map()
 let pinch
 function pan(start,x,y){
  if(inspecting()||!start.pose)return
  const {origin,right,down,sx}=start.pose
  const move=i=>origin[i]-(x*right[i]+y*down[i])/sx
  if(start.pose.drift){
   centre={x:((move(0)%W)+W)%W,y:((move(1)%H)+H)%H,z:-9}
   shift=true
   if(!dragFrame)dragFrame=requestAnimationFrame(draw)
   return
  }
  centre={x:clamp(move(0),W),y:clamp(move(1),720),z:clamp(move(2)/depth,180)}
  shift=true;camera='orbit'
  if(!dragFrame)dragFrame=requestAnimationFrame(()=>{sync();draw()})
 }
 canvas.oncontextmenu=e=>e.preventDefault()
 canvas.onpointerdown=e=>{
  pointers.set(e.pointerId,[e.clientX,e.clientY])
  if(pointers.size===2&&!inspecting()){
   const [a,b]=pointers.values()
   pinch={pose,zoom,x:(a[0]+b[0])*.5,y:(a[1]+b[1])*.5,distance:Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]))}
   canvas.setPointerCapture(e.pointerId)
   drag=null;shift=true;return
  }
  if(!e.isPrimary)return
  drag={x:e.clientX,y:e.clientY,pitch,yaw,pan:e.shiftKey||e.button===2,pose}
  shift=false
  canvas.setPointerCapture(e.pointerId)
 }
 canvas.onpointermove=e=>{
  if(pointers.has(e.pointerId))pointers.set(e.pointerId,[e.clientX,e.clientY])
  if(pinch&&pointers.size===2){
   const [a,b]=pointers.values()
   const distance=Math.hypot(b[0]-a[0],b[1]-a[1])
   zoom=Math.max(.3,Math.min(5,pinch.zoom*distance/pinch.distance))
   pan(pinch,(a[0]+b[0])*.5-pinch.x,(a[1]+b[1])*.5-pinch.y)
   return
  }
  if(!drag||!e.isPrimary)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(Math.hypot(dx,dy)<5&&!shift)return
  const first=!shift
  if(drag.pan){pan(drag,dx,dy);return}
  shift=true;if(camera!=='drift')camera='orbit'
  yaw=drag.yaw+dx*.007
  pitch=Math.max(camera==='drift' ? .14 : 0,Math.min(Math.PI/2,drag.pitch-dy*.006))
  if(first)sync()
  // A tick drawing the latest camera also satisfies this request.
  if(!dragFrame)dragFrame=requestAnimationFrame(draw)
 }
 canvas.onpointercancel=e=>{drag=pinch=null;pointers.delete(e.pointerId)}
 canvas.onpointerup=e=>{
  pointers.delete(e.pointerId);pinch=null
  if(!drag||!e.isPrimary)return
  drag=null
  const pool=live97?.view()??p
  if(shift||portrait||!pool.cells.length)return
  const bounds=canvas.getBoundingClientRect(),x=e.clientX-bounds.left,y=e.clientY-bounds.top
  let best=24,target
  for(const c of pool.cells){
   const pt=pose.project(c),dist=Math.hypot(x-pt.x,y-pt.y)
   if(dist<best){best=dist;target=c}
  }
  const pos=pose.unproject(x,y)
  if(target&&live97?.active&&p.life100?.mode==='unified')return live97.follow(target.id)
  live97.after(()=>interact(target?.id,pos))
 }
 function interact(id,pos){
  if(id!=null){
   const animal=p.cells.find(c=>c.id===id)
   if(animal){selected=animal;navigate('inspect')}
   return
  }
  for(let i=0;i<8;i++){
   const f={x:(pos.x+W+40*random(p)-20)%W,y:(pos.y+H+40*random(p)-20)%H,z:pos.z,hand:true,kind:0,expires:p.t+300}
   world.relocate(f,3)
   if(p.ledges)world.ledges.resolve(p.ledges,f,3)
   if(p.web)FoodWeb.hand(p,f)
   else p.food.push(f)
  }
  while(!p.web&&p.food.length>300)p.food.splice(p.orchard?p.food.findIndex(f=>f.bud==null):0,1)
  draw();save()
 }
 new ResizeObserver(()=>draw()).observe(viewport)
 reset()
 return {sync,showing,inspecting,drifting:()=>camera==='drift',draw,reset,navigate,details,update:updateDeck}
}
