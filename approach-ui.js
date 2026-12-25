'use strict'
const ApproachView=(()=>{
 const rad=Math.PI/180
 let trials,animation
 function circle(g,x,y,r,color){
  g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fillStyle=color;g.fill()
 }
 function swim(g,r,i,t,stone){
  const n=Math.min(t,r.frames.length-1),f=r.frames[n],end=n===r.frames.length-1
  const color=i?'#97f4cc':'#95cdfa'
  g.save();g.translate(400*i,0)
  g.beginPath();g.rect(0,0,399,470);g.clip()
  g.fillStyle='#061f2d';g.fillRect(0,0,400,470)
  g.textAlign='center';g.font='bold 31px Arial';g.fillStyle=color
  g.fillText(i?'Learned':'Direct',200,48)
  g.save();g.translate(179,234);g.scale(3.7,3.7)
  for(let j=1;j<4;j++){
   g.strokeStyle='#103341';g.lineWidth=.4
   g.beginPath();g.arc(0,0,14*j,0,2*Math.PI);g.stroke()
  }
  circle(g,34,0,15,end&&r.delivered?'#296958':'#12414a')
  g.strokeStyle='#82d8ad';g.lineWidth=.7;g.setLineDash([1,1.6]);g.stroke();g.setLineDash([])
  g.beginPath();g.strokeStyle=color;g.lineWidth=.8
  for(let k=0;k<=n;k++)g.lineTo(r.frames[k].x,r.frames[k].y)
  g.stroke();circle(g,r.frames[0].x,r.frames[0].y,1.5,color)
  if(f.pushed){
   g.strokeStyle='#ffcf90';g.setLineDash([1.4,1.6])
   g.beginPath();g.moveTo(0,0);g.lineTo(f.ox,f.oy);g.stroke()
  }
  g.save();g.translate(f.x,f.y);g.rotate(f.a)
  g.fillStyle=color;g.beginPath();g.moveTo(-8,0);g.lineTo(-17,-5)
  g.quadraticCurveTo(-14,0,-17,5);g.fill()
  g.beginPath();g.ellipse(1,0,13,4.6,0,0,2*Math.PI);g.fill()
  circle(g,8,-1.6,1,'#103546');circle(g,8,1.6,1,'#103546')
  g.restore()
  NestView.shell(g,f.ox,f.oy,f.spin||0,3.8,'#ffcf90',stone)
  g.restore()
  g.font='30px Georgia';g.fillStyle='#e6ffed'
  g.fillText(end?(r.delivered?'In the rim':r.contact?'Missed':'No push'):f.pushed?'Sliding':'Swimming',200,435)
  g.restore()
 }
 function draw(){
  const g=$('courses61').getContext('2d'),t=+$('frame61').value
  $('step61').value=t
  g.fillStyle='#3b6470';g.fillRect(0,0,800,470)
  trials.forEach((r,i)=>swim(g,r,i,t,$('piece61').value==='stone'))
  $('finish61').textContent=trials.map((r,i)=>(i?'Learned':'Direct')+' · '+r.stroke+' strokes, '+
   (r.contact?Math.round(r.error/rad)+'° off target, '+(r.delivered?'in the rim.':'missed.'):'no contact.')).join(' ')
 }
 function setup(){
  cancelAnimationFrame(animation)
  const angle=+$('start61').value
  $('angle61').value=angle+'°'
  const c={angle:angle*rad,d:28,heading:.2,reach:14,agility:.26,speed:3,radius:34,stone:$('piece61').value==='stone'}
  trials=[null,AimWeights.motor].map(w=>ApproachTrial.run(w,c,true))
  const slider=$('frame61')
  slider.value=slider.max=Math.max(...trials.map(r=>r.frames.length))-1
  draw()
 }
 function play(){
  cancelAnimationFrame(animation)
  const start=performance.now(),slider=$('frame61')
  function frame(now){
   if(!$('languageLab').open||$('approach61').hidden)return
   slider.value=Math.floor((now-start)/85);draw()
   if(+slider.value<+slider.max)animation=requestAnimationFrame(frame)
  }
  animation=requestAnimationFrame(frame)
 }
 function bank(){
  const g=$('bankView61').getContext('2d'),deg=+$('tilt61').value,a=deg*rad
  $('roll61').value=deg+'°'
  const side=Math.round(Math.abs(Math.sin(a))*100)
  $('force61').textContent=Math.round(Math.cos(a)*100)+'% downward · '+side+'% '+(side?(deg>0?'left':'right'):'sideways')
  g.save();g.fillStyle='#061f2d';g.fillRect(0,0,640,298);g.translate(320,136)
  g.strokeStyle='#4d7e87';g.lineWidth=2;g.setLineDash([6,8])
  g.beginPath();g.moveTo(-285,0);g.lineTo(285,0);g.moveTo(0,-115);g.lineTo(0,146);g.stroke()
  g.setLineDash([]);g.rotate(a)
  for(const sign of [-1,1]){
   g.save();g.scale(sign,1)
   g.fillStyle='#6bbebd';g.beginPath();g.moveTo(10,-2)
   g.quadraticCurveTo(72,-18,119,0);g.quadraticCurveTo(84,25,10,10);g.fill()
   g.strokeStyle='#a4e6da'
   for(let j=-1;j<=1;j++){g.beginPath();g.moveTo(26,4);g.lineTo(98-14*Math.abs(j),j*7);g.stroke()}
   g.restore()
  }
  g.fillStyle='#63aab3';g.beginPath();g.moveTo(-9,-36);g.lineTo(0,-80);g.lineTo(9,-36);g.fill()
  g.fillStyle='#a6f3d8';g.beginPath();g.ellipse(0,0,32,51,0,0,Math.PI*2);g.fill()
  g.fillStyle='#25858c';g.beginPath();g.ellipse(0,-8,17,32,0,0,Math.PI*2);g.fill()
  g.fillStyle='#ffca87';g.fillRect(-3,0,6,115)
  g.beginPath();g.moveTo(-13,110);g.lineTo(0,136);g.lineTo(13,110);g.fill()
  circle(g,0,0,6,'#ffca87');g.restore()
 }
 function show(){
  setup();bank()
  const s=p.nests,k=s?.approach
  $('live61').hidden=!k&&!p.ledges?.bank
  $('state61').textContent=(k?k.strokes+' strokes setting up pushes · '+s.motion.pushes+' pushes · '+s.motion.arrived+' pieces slid in. ':'')+
   (p.ledges?.bank?'Roll enabled.':'Roll off.')
  const fish=p.cells.filter(c=>c.bank||c.nest?.builder).sort((a,b)=>Math.abs(b.roll||0)-Math.abs(a.roll||0))[0]
  $('follow61').hidden=!fish
  $('follow61').onclick=()=>{
   $('languageLab').close();selected=fish
   document.querySelector('[data-mode="inspect"]').click();select(fish)
  }
 }
 function start(tab){
  $('piece61').onchange=$('start61').oninput=setup
  $('frame61').oninput=()=>{cancelAnimationFrame(animation);draw()}
  $('play61').onclick=play
  $('tilt61').oninput=bank
  $('nudge61').onclick=()=>tab('nudge60')
  $('spawn61').onclick=()=>{
   $('languageLab').close();$('reset').click()
   $('regime').value='column';$('system21').value='combined'
   $('regime').dispatchEvent(new Event('change'))
   $('nestRule56').value='angle';$('bank61').checked=$('allow61').checked;$('surge57').checked=true
   options38();$('nestRule56').focus()
  }
 }
 return {show,start}
})()
