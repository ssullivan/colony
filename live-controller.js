'use strict'

// Observe has a single writer. The main thread retains a recovery checkpoint,
// never an editable second simulation. Drain the worker before any edits.
function liveController(){
 const toggle=$('engine97'),meter=$('perf97')
 let worker,active=false,leaving=false,busy=false,failed=false,frame,spare,dirty
 let startAt=performance.now()+650,credit=0,lastFrame,lastHUD,windowStart,frames,ticks
 let quality=0,slow=0,fast=0
 const queue=[]
 const possible=/^https?:$/.test(location.protocol)&&typeof Worker==='function'&&PondStorage.available()
 toggle.disabled=!possible
 try{toggle.checked=possible&&localStorage.getItem('colony.worker')!=='off'}catch{toggle.checked=possible}
 toggle.onchange=()=>{
  try{localStorage.setItem('colony.worker',toggle.checked?'on':'off')}catch{}
 }
 meter.textContent=possible?'Run Observe to measure the aquarium.':'Local simulation · background mode needs a served page, storage and workers.'
 function eligible(){
  return toggle.checked&&!failed&&strait&&deck.showing()&&!deck.inspecting()&&!selected&&
   (!timing||timing.frames.length>=120)&&p.nests?.free&&p.web?.shoal&&p.reef86&&
   p.ledges&&p.orchard&&p.silt&&p.language&&!p.anemones&&!p.film&&!p.lateral&&!p.curiosity
 }
 function resume(world){
  active=leaving=busy=false
  frame=spare=null
  strait=world;p=world.basins[world.focus]
  remainder=0;previous=performance.now();startAt=previous+650
  sync();update();render()
  for(const action of queue.splice(0))action()
 }
 function failure(error){
  console.warn('Aquarium reverting to local steps',error)
  worker?.terminate();worker=null;failed=true;toggle.disabled=true;toggle.checked=false
  meter.textContent='Background mode unavailable · using local steps.'
  // Replay only completed, displayed ticks from the unchanged checkpoint.
  if(active){
   const target=frame?.pool.t??p.t
   while(strait.basins[0].t<target)Passage.advance(strait)
   resume(strait)
  }
 }
 function receive({data:m}){
  if(m.failure)return failure(m.failure)
  if('saved' in m){
   $('status').textContent=m.saved?'Saved on this device':'Save unavailable · keep this tab open'
   return
  }
  if(m.world){SwimFrames.logs(m.world,m.logs);return resume(m.world)}
  busy=false
  if(m.ready)return
  credit=Math.max(0,credit-50*m.ticks)
  ticks+=m.ticks
  const now=performance.now()
  m.interval=lastFrame?now-lastFrame:50
  spare=frame?.buffer
  frame=SwimFrames.pair(p,frame?.pool||p,m,now)
  dirty=true;lastFrame=now
  if(!m.alive)after(save)
 }
 function start(now){
  active=busy=true
  lastFrame=0;lastHUD=windowStart=now
  credit=frames=ticks=0
  try{
   if(!worker){
    worker=new Worker('live-worker.js?v=102&width='+W)
    worker.onerror=failure;worker.onmessageerror=failure;worker.onmessage=receive
   }
   p.paused=paused;p.speed=speed
   worker.postMessage({init:liveScripts(),key:PondStorage.key,world:strait,logs:SwimFrames.logs(strait),store:true})
  }catch(e){failure(e)}
 }
 function after(action){
  if(!active)return action()
  queue.push(action)
  if(!leaving){
   leaving=true
   worker.postMessage({release:true})
  }
 }
 // Camera changes and zoom never wait for a tick. Other commands run in
 // order at the first complete tick boundary, including during initial load.
 document.addEventListener('click',e=>{
  if(!active)return
  const b=e.target.closest('#viewer button,#pilot button')
  if(!b||b.closest('#cameras,#magnify,#quiet96,#visit95,#next95,#leave95,[data-speed]'))return
  e.preventDefault();e.stopImmediatePropagation()
  after(()=>b.click())
 },true)
 $('basin65').addEventListener('change',e=>{
  if(!active)return
  const menu=e.target,value=menu.value
  e.stopImmediatePropagation()
  after(()=>{menu.value=value;menu.dispatchEvent(new Event('change'))})
 },true)
 function step(now,dt){
  if(document.hidden)return active
  if(paused||!eligible()||document.querySelector('dialog[open]')){
   if(active&&!leaving)after(()=>{})
   return active
  }
  if(!active){
   if(now<startAt||!inhabited())return false
   start(now)
   return true
  }
  if(leaving)return true
  credit=Math.min(400,credit+speed*dt)
  if(!busy&&credit>=50){
   busy=true
   worker.postMessage({ticks:Math.floor(credit/50),buffer:spare,store:true},spare?[spare]:[])
   spare=null
  }
  if(frame&&(dirty||deck.drifting())){
   dirty=frame.sample(now)>0
   deck.draw();frames++
   // Only sustained pressure from consecutive draws can lower Auto.
   // Never change resolution on a single slow tick or an idle camera.
   if(dt>24){slow++;fast=0}else{fast++;slow=Math.max(0,slow-1)}
   if(slow>=12){quality=Math.min(2,quality+1);slow=0}
   if(fast>=120){quality=Math.max(0,quality-1);fast=0}
  }else{slow=fast=0}
  if(now-lastHUD>=180){deck.update();lastHUD=now}
  if(now-windowStart>=2000){
   const perSecond=n=>(1000*n/(now-windowStart)).toFixed(1)
   meter.textContent='Last Observe sample · '+perSecond(frames)+' draws/s · '+perSecond(ticks)+' ticks/s · '+$('ocean').width+' × '+$('ocean').height+' px'
   frames=ticks=0;windowStart=now
  }
  return true
 }
 return {step,after,view:()=>frame?.pool,get active(){return active},get quality(){return quality},
  save(){if(!leaving)worker.postMessage({save:true,speed});else queue.push(save)}}
}
