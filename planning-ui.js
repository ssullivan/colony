'use strict'
;(()=>{
 const $=id=>document.getElementById(id)
 const names={planning:'24 strokes',oneStroke:'One stroke',map:'Map steering',deliberate:'v102',swap:'Swapped memory'}
 const panels=[0,1].map(i=>{
  const el=document.createElement('article')
  el.innerHTML='<div class="bar"><b></b><small></small></div><canvas width="1000" height="515"></canvas><footer><span></span><span></span></footer>'
  $('panels').append(el)
  return el
 })
 const notes={
  fork:'Both the planner and map steering made 128 clean arrivals in 128 trials. Swapping the remembered fork reversed every first choice.',
  close:'The planner backed away first in all 128 trials. It arrived without contact in 123. Map steering reached the goal 120 times, always touching rock.',
  clear:'With the rocks gone, both horizons reached the goal in 124 of 128 trials. Map steering arrived in all 128.'
 }
 let scene='fork',frame=0,playing=false,max,clock
 function paint(el,mode,i){
  const run=Detours103[scene][mode],frames=run.frames,end=Math.min(frames.length-1,Math.floor(frame))
  const [x,y,,a,action,hits]=frames[end],g=el.querySelector('canvas').getContext('2d')
  el.querySelector('b').textContent=names[mode]
  el.querySelector('small').textContent=action
  el.querySelector('span').textContent=end===frames.length-1?(run.arrived?'Arrived in '+end:'Time up'):'Stroke '+end
  el.querySelector('span:last-child').textContent=hits+' contact'+(hits===1?'':'s')
  g.setTransform(5,0,0,5,-1150,-1492.5)
  const water=g.createLinearGradient(0,298,0,402)
  water.addColorStop(0,'#156273');water.addColorStop(1,'#062538')
  g.fillStyle=water;g.fillRect(230,298,200,104)
  for(let k=0;k<125;k++){
   g.fillStyle='#b2f5e349'
   g.fillRect(230+(k*k*17.8)%200,298+(k*37.61)%104,.42,.42)
  }
  const ellipse=(x,y,w,h,fill,line)=>{
   g.beginPath();g.ellipse(x,y,w,h,0,0,2*Math.PI)
   g.fillStyle=fill;g.fill()
   if(line){g.strokeStyle=line;g.lineWidth=.55;g.stroke()}
  }
  for(const [u,v,z,rx,ry,rz] of Detours103[scene].forms){
   const q=Math.sqrt(1-((76-z)/rz)**2)
   const stone=g.createLinearGradient(u,v-ry*q,u,v+ry*q)
   stone.addColorStop(0,'#70978a');stone.addColorStop(.54,'#405e60');stone.addColorStop(1,'#193d49')
   ellipse(u+1,v+3,rx*q+1,ry*q+1,'#001a2866')
   ellipse(u,v,rx*q,ry*q,stone,'#93b7a8')
   ellipse(u-1,v-1,rx*q*.8,ry*q*.79,'transparent','#9fd4bd35')
   ellipse(u-2,v-2,rx*q*.58,ry*q*.53,'transparent','#9fd4bd35')
  }
  ellipse(410,350,18,18,'#ffcd5712','#ffd785')
  ellipse(410,350,3,3,'#ffe7a6')
  const tint=i?'#ffc093':'#94ffda'
  ellipse(270,350,1.5,1.5,'#d5fff5')
  g.strokeStyle=tint;g.lineWidth=.85;g.beginPath()
  for(let k=0;k<=end;k++)g.lineTo(frames[k][0],frames[k][1])
  g.stroke()
  g.save();g.translate(x,y);g.rotate(a)
  g.fillStyle=tint;g.beginPath();g.moveTo(-3,0);g.lineTo(-10,-3);g.lineTo(-10,3);g.fill()
  ellipse(0,0,6.5,2.8,tint);ellipse(3.6,-1,.68,.68,'#0b2432')
  g.restore()
 }
 function draw(){
  paint(panels[0],'planning',0);paint(panels[1],$('other').value,1)
  $('time').value=Math.floor(frame);$('count').textContent=Math.floor(frame)+' / '+max
  $('play').textContent=playing?'Pause':frame>=max?'Replay':'Play'
 }
 function tick(now){
  if(!playing)return
  frame=Math.min(max,frame+Math.max(0,Math.min(120,now-clock))*.012)
  clock=now
  if(frame>=max)playing=false
  draw()
  if(playing)requestAnimationFrame(tick)
 }
 function toggle(){
  if(frame>=max)frame=0
  playing=!playing
  clock=performance.now()
  draw()
  if(playing)requestAnimationFrame(tick)
 }
 function load(name){
  scene=name;frame=0;playing=false
  const swapped=$('other').querySelector('[value=swap]')
  swapped.disabled=name!=='fork'
  if(swapped.disabled&&swapped.selected)$('other').value='oneStroke'
  document.querySelectorAll('[data-scene]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.scene===name))
  const pair=Detours103[name]
  max=Math.max(pair.planning.frames.length,pair[$('other').value].frames.length)-1
  $('time').max=max;$('lesson').textContent=notes[name]
  draw()
 }
 $('other').onchange=()=>load(scene)
 $('time').oninput=e=>{playing=false;frame=+e.target.value;draw()}
 $('play').onclick=toggle
 document.querySelectorAll('[data-scene]').forEach(b=>b.onclick=()=>load(b.dataset.scene))
 load(scene)
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)toggle()
})()
