'use strict'

// The worker owns the sea during observation. The UI holds an unchanged
// recovery checkpoint, two pose buffers and one selected stroke.
function liveController(){
 const toggle=$('engine97'),meter=$('perf97')
 let worker,active=false,leaving=false,busy=false,failed=false,frame,spare,dirty
 let credit=0,lastFrame,lastHUD,windowStart,frames,ticks,images,interval,jitter
 let saving=false,quality=0,slow=0,fast=0,lastDraw=0,lastPanel=0
 let generation=0,subscription=0,watch,expand,menu=0,onMenu,focus
 let times=[],draws=[],gaps=[],stats,report='',previousDraw=0
 const pace=$('pace121')
 try{pace.checked=localStorage.getItem('colony.pace')==='30'}catch{}
 pace.onchange=()=>{try{localStorage.setItem('colony.pace',pace.checked?'30':'auto')}catch{}}
 const queue=[]
 const possible=/^https?:$/.test(location.protocol)&&typeof Worker==='function'&&PondStorage.available()
 toggle.disabled=!possible
 try{toggle.checked=possible&&localStorage.getItem('colony.worker')!=='off'}catch{toggle.checked=possible}
 toggle.onchange=()=>{
  try{localStorage.setItem('colony.worker',toggle.checked?'on':'off')}catch{}
 }
 meter.textContent=possible?'Run the aquarium to measure display and simulation speeds.':'Local simulation · background mode needs a served page, storage and workers.'
 function eligible(){
  return toggle.checked&&!failed&&strait&&deck.showing()&&
   (p.life100?.mode==='unified'||(!deck.inspecting()&&!selected))&&
   (!timing||timing.frames.length>=120)&&p.nests?.free&&p.web?.shoal&&p.reef86&&
   p.ledges&&p.orchard&&p.silt&&p.language&&!p.anemones&&!p.film&&!p.lateral&&!p.curiosity
 }
 function post(data,transfer=[]){worker.postMessage({...data,generation},transfer)}
 function waiting(value){
  $('individual').classList.toggle('waiting',value)
  $('eyeState').textContent=value?'Looking…':paused?'Paused':'Live'
  $('saveEyes').disabled=value
 }
 function follow(id,enlarge=false){
  watch=id;subscription++;expand=enlarge
  waiting(id!=null)
  if(id==null)selected=null
  else $('tip').textContent='Following #'+id+' · Waiting for the next stroke…'
 }
 function roster(callback){
  onMenu=callback
  post({menu:++menu})
 }
 function resume(world,eyes){
  active=leaving=busy=false
  frame=spare=onMenu=null
  strait=world;p=world.basins[world.focus]
  selected=p.cells.find(c=>c.id===watch)??null
  if(eyes&&selected)Retina.display(selected.plasticMind,eyes)
  waiting(false)
  remainder=0;previous=performance.now()
  if(!selected&&deck.inspecting()){
   $('lensViewer').close()
   deck.navigate('observe')
  }
  sync();update();render()
  for(const action of queue.splice(0))action()
 }
 function failure(error){
  console.warn('Aquarium reverting to local steps',error)
  worker?.terminate();worker=null;failed=true;toggle.disabled=true;toggle.checked=false
  meter.textContent='Background mode unavailable · using local steps.'
  if(active){
   const target=frame?.pool.t??p.t
   while(strait.basins[0].t<target)Passage.advance(strait)
   const i=strait.basins.findIndex(b=>b.cells.some(c=>c.id===watch))
   if(i>=0)strait.focus=i
   $('menu100').close()
   resume(strait)
  }
 }
 function receive({data:m}){
  if(!active||m.generation!==generation)return
  if(m.failure)return failure(m.failure)
  if('saved' in m){
   $('status').textContent=m.saved?'Saved on this device':'Save unavailable · keep this tab open'
   return
  }
  if(m.menu){
   if(m.menu===menu&&!leaving){const callback=onMenu;onMenu=null;callback?.(m.regions)}
   return
  }
  if(m.world){SwimFrames.logs(m.world,m.logs);return resume(m.world,m.eyes)}
  busy=false
  if(m.ready)return
  credit=Math.max(0,credit-50*m.ticks)
  ticks+=m.ticks
  times.push(...m.times)
  const now=performance.now()
  stats={...m.cost,delivery:Math.max(0,performance.timeOrigin+now-m.sent)}
  const gap=Math.min(450,lastFrame?Math.max(m.elapsed,now-lastFrame-(saving?stats.save:0)):m.elapsed)
  saving=m.saving
  if(lastFrame){
   jitter=.8*jitter+.2*Math.abs(gap-interval)
   interval+=.35*(gap-interval)
  }else interval=gap
  m.interval=interval+Math.min(interval*.25,jitter)+(saving?(stats.save||250):0)
  spare=frame?.buffer
  const base=strait.ocean?p:strait.basins[m.focus]
  const old=frame?.pool||base
  frame=SwimFrames.pair(base,old,m,now)
  focus=m.focus
  if(!strait.ocean)$('basin65').value=String(focus)
  dirty=true;lastFrame=now
  if(!leaving&&watch!=null&&m.subscription===subscription&&m.follow===watch){
   if(m.inspector){
    const changed=selected?.id!==watch||!deck.inspecting()
    selected=m.inspector
    Retina.display(selected.plasticMind,m.eyes)
    images++
    waiting(false)
    if(!deck.inspecting())deck.navigate('inspect')
    if($('lensViewer').open)CameraView.inspect(selected)
    else if(changed||expand||now-lastPanel>=140){inspect(selected,m.eyes.action);lastPanel=now}
    if(expand){expand=false;CameraView.expand()}
   }else if(!frame.pool.cells.some(c=>c.id===watch)){
    const id=watch
    follow(null);$('lensViewer').close();deck.navigate('observe')
    $('tip').textContent='Swimmer #'+id+' is no longer alive.'
    lastHUD=now+2200
   }
  }
  if(!m.alive&&!leaving)after(save)
 }
 function start(now){
  active=busy=true
  saving=false;stats=null
  lastFrame=jitter=lastPanel=previousDraw=0;lastHUD=windowStart=now
  credit=frames=ticks=images=0
  times=[];draws=[];gaps=[];report=''
  focus=strait.focus
  generation++;subscription++;watch=selected?.id;expand=false
  try{
   if(!worker){
    worker=new Worker('live-worker.js?v=125&width='+W+'&cortex='+VisualCortex.mode+'&features='+VisualCortex.width+'&gray='+Spectral.grayBits+(Spectral.enabled?'&cones=1':'')+
     (FoodLooks.enabled?'&shapes=1':'')+(oceanQuery.get('optics')==='js'?'&optics=js':''))
    worker.onerror=failure;worker.onmessageerror=failure;worker.onmessage=receive
   }
   p.paused=paused;p.speed=speed
   post({init:liveScripts(),key:PondStorage.key,world:strait,logs:SwimFrames.logs(strait),store:true})
  }catch(e){failure(e)}
 }
 function after(action){
  if(!active)return action()
  queue.push(action)
  if(!leaving){leaving=true;post({release:true,follow:watch})}
 }
 document.addEventListener('click',e=>{
  if(!active)return
  const b=e.target.closest('#viewer button,#pilot button')
  if(!b||b.closest('#cameras,#magnify,#quiet96,#visit95,#next95,#leave95,[data-speed]'))return
  if(!leaving&&p.life100?.mode==='unified'&&b.closest('#see122,#diet100,#followHunter,#portrait24,#unfollow,#prev,#next,#eyes117,[data-mode="inspect"],[data-mode="observe"]'))return
  e.preventDefault();e.stopImmediatePropagation()
  after(()=>b.click())
 },true)
 $('basin65').addEventListener('change',e=>{
  if(!active)return
  const menu=e.target,value=menu.value
  e.stopImmediatePropagation()
  after(()=>{menu.value=value;menu.dispatchEvent(new Event('change'))})
 },true)
 function measure(now){
  const rate=n=>1000*n/(now-windowStart)
  const pct=(a,p)=>a.length?Math.round(a.sort((a,b)=>a-b)[Math.ceil(a.length*p)-1]):'—'
  const shown=$('lensViewer').open?rate(images).toFixed(1)+' eye pairs/s':Math.round(rate(frames))+' fps'
  report=shown+' · '+rate(ticks).toFixed(1)+' ticks/s · '+(rate(ticks)/20).toFixed(2)+'× of '+speed+'×'
  meter.textContent=report+' · tick median / p95 '+pct(times,.5)+' / '+pct(times,.95)+' ms · frame interval p95 '+pct(gaps,.95)+
   ' ms · draw p95 '+pct(draws,.95)+' ms'+(stats?' · '+stats.optics+' optics · snapshot '+stats.snapshot.toFixed(1)+
   ' ms · delivery '+stats.delivery.toFixed(1)+' ms · last save copy '+stats.save.toFixed(1)+' ms':'')
  $('tip').title=meter.textContent
  $('eyeState').title=meter.textContent
  frames=ticks=images=0;windowStart=now;times=[];draws=[];gaps=[]
 }
 document.addEventListener('visibilitychange',()=>{
  lastFrame=previousDraw=0;windowStart=performance.now()
  frames=ticks=images=0;times=[];draws=[];gaps=[]
 })
 function step(now,dt){
  if(document.hidden)return active
  if(paused||!eligible()||document.querySelector('dialog[open]:not(#lensViewer):not(#menu100)')){
   if(active&&!leaving)after(()=>{})
   return active
  }
  if(!active){
   if(!inhabited()||$('menu100').open)return false
   start(now)
   return true
  }
  if(leaving)return true
  if($('menu100').open){lastFrame=previousDraw=0;windowStart=now;frames=ticks=images=0;return true}
  credit=Math.min(400,credit+speed*dt)
  if(!busy&&credit>=50){
   busy=true
   post({ticks:Math.floor(credit/50),buffer:spare,store:true,follow:watch,subscription},spare?[spare]:[])
   spare=null
  }
  const lens=$('lensViewer').open
  if(frame&&!lens&&(dirty||deck.drifting())){
   if(!pace.checked||now-lastDraw>=32){
    dirty=frame.sample(now)>0
    const start=performance.now()
    deck.draw();frames++
    draws.push(performance.now()-start)
    if(previousDraw)gaps.push(now-previousDraw)
    previousDraw=lastDraw=now
    if(dt>23){slow++;fast=0}else{fast++;slow=Math.max(0,slow-1)}
    if(slow>=10){quality=Math.min(3,quality+1);slow=0}
    if(fast>=150){quality=Math.max(0,quality-1);fast=0}
   }
  }else{slow=fast=0;if(lens)previousDraw=0}
  if(now-windowStart>=2000&&frame)measure(now)
  if(now-lastHUD>=180){
   deck.update()
   if(report&&!lens&&!deck.drifting()&&frame?.pool.cells.length&&watch===selected?.id)
    $('tip').textContent=deck.inspecting()?'#'+selected.id+' · '+report:report
   lastHUD=now
  }
  return true
 }
 return {step,after,follow,roster,view:()=>frame?.pool,get active(){return active},get quality(){return quality},
  get watching(){return watch},get focus(){return focus},get report(){return report},
  save(){if(!leaving)post({save:true,speed});else queue.push(save)}}
}
