'use strict'
const NestView=(()=>{
 const $=id=>document.getElementById(id),tau=Math.PI*2
 let replay,frame=0,playing=false,last=0,animation
 function shell(g,x,y,angle,size,color){
  g.save();g.translate(x,y);g.rotate(angle);g.scale(size,size)
  g.fillStyle=color;g.strokeStyle='#092b37';g.lineWidth=.12
  g.beginPath();g.moveTo(0,.8)
  g.lineTo(-.92,-.25)
  for(let k=0;k<5;k++)g.quadraticCurveTo(-.75+.38*k,-1.22+.18*Math.abs(k-2),-.57+.38*k,-.78+.17*Math.abs(k-1.5))
  g.lineTo(.96,-.23);g.closePath();g.fill();g.stroke()
  g.strokeStyle='#58362e80';g.lineWidth=.1
  for(let i=-2;i<=2;i++){
   g.beginPath();g.moveTo(0,.65);g.lineTo(i*.32,-.63+.11*Math.abs(i));g.stroke()
  }
  g.restore()
 }
 function draw(){
  const f=replay.frames[frame],g=$('nestTank56').getContext('2d')
  const bg=g.createRadialGradient(365,260,44,365,260,447)
  bg.addColorStop(0,'#216260');bg.addColorStop(.5,'#0b4147');bg.addColorStop(1,'#051d2b')
  g.fillStyle=bg;g.fillRect(0,0,740,510)
  g.save();g.translate(370,255);g.scale(5.2,5.2)
  for(let i=0;i<180;i++){
   const x=72*Math.sin(185*i),y=50*Math.cos(314*i)
   g.fillStyle=i%2?'#a6f1c641':'#a8fff31f'
   g.beginPath();g.arc(x,y,.13+.09*(i%4),0,tau);g.fill()
  }
  for(let i=0;i<45;i++){
   g.save();g.rotate(i*2.4)
   g.translate(18+i%5,0)
   g.fillStyle=i%2?'#327c6990':'#51926966'
   g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(7,-2,9,6);g.quadraticCurveTo(2,4,0,0);g.fill();g.restore()
  }
  g.beginPath();g.arc(0,0,15,0,tau)
  g.fillStyle=f.secure?'#438e67':'#0b343a';g.fill()
  g.strokeStyle=f.secure?'#c4ffbd':'#95c9ad';g.lineWidth=.85;g.setLineDash([1.6,.85]);g.stroke();g.setLineDash([])
  for(const [j,[x,y,inNest]] of f.shells.entries()){
   if(j!==f.load)shell(g,x,y,j*2.4,3.65,inNest?'#c2f9de':'#ffcf90')
  }
  g.beginPath();g.setLineDash([.65,1.4]);g.lineWidth=.5;g.strokeStyle='#cefff290'
  for(const pt of replay.frames.slice(Math.max(0,frame-25),frame+1))g.lineTo(pt.x,pt.y)
  g.stroke();g.setLineDash([])
  g.save();g.translate(f.x,f.y);g.rotate(f.a)
  const flap=3*Math.sin(f.t*.58)
  g.fillStyle='#77b5d9'
  g.beginPath();g.moveTo(-6,0);g.lineTo(-17,-5+flap);g.lineTo(-14,flap);g.lineTo(-17,5+flap);g.fill()
  for(const sign of [-1,1]){
   g.beginPath();g.moveTo(3,0);g.quadraticCurveTo(1,sign*8,-6,sign*(8+.35*flap));g.lineTo(-3,0);g.fill()
  }
  const body=g.createLinearGradient(0,-5,0,5)
  body.addColorStop(0,'#bfffee');body.addColorStop(.5,'#459bce');body.addColorStop(1,'#77c5dc')
  g.fillStyle=body;g.beginPath();g.moveTo(12,0)
  g.bezierCurveTo(8,-8,-2,-5,-12,flap*.5);g.bezierCurveTo(-2,5,8,8,12,0);g.fill()
  g.fillStyle='#062c44'
  for(const sign of [-1,1]){g.beginPath();g.arc(7,sign*2,1.15,0,tau);g.fill()}
  g.restore()
  if(f.load!=null){
   const [x,y]=f.shells[f.load]
   shell(g,x,y,f.a+1.57,3.6,'#ffe0a0')
  }
  g.restore()
  // Show an observer's tally separately so a fish swimming over the
  // nest cannot hide a delivery. Nothing here feeds back into the brain.
  for(let k=0;k<f.placed;k++)shell(g,32+34*k,35,0,14,'#c2f9de')
  $('tick56').value=frame
  $('placed56').textContent=f.placed+' placed'
  $('action56').textContent=f.load!=null?'Carrying a shell':f.secure?'Shelter complete':f.what==='tested a loose rim'?'Rim slipped':f.placed?'Collecting again':'Looking for a shell'
  $('event56').style.width=(f.signal*100)+'%'
  $('bias56').style.left=(f.bias*100)+'%'
  $('memory56').textContent='Tick '+f.t+' · Signal '+Math.round(100*f.signal)+'% · Threshold '+Math.round(100*f.bias)+'%'
 }
 function stop(){
  playing=false;cancelAnimationFrame(animation);$('play56').textContent=frame===replay.frames.length-1?'Replay':'Play'
 }
 function play(){
  if(playing)return stop()
  if(frame===replay.frames.length-1){frame=0;draw()}
  playing=true;last=performance.now();$('play56').textContent='Pause'
  function step(now){
   if(!$('languageLab').open||$('nest56').hidden||frame===replay.frames.length-1)return stop()
   if(now-last>95){last=now;frame++;draw()}
   animation=requestAnimationFrame(step)
  }
  animation=requestAnimationFrame(step)
 }
 function practice(){
  const n=+$('need56').value,v=+$('pace56').value,mode=$('policy56').value
  const lesson=NestPractice.bout(n,mode)
  const test=NestPractice.bout(n,mode,v,lesson.bias,.4)
  replay=$('phase56').value==='lesson'?lesson:test
  frame=0;stop()
  $('tick56').max=replay.frames.length-1
  const at=x=>x.first==null?'never':'shell '+x.first
  $('result56').textContent='First brace in practice at '+at(lesson)+'. On the new shelf, '+at(test)+'. '+
   (!test.secure?'The rim never held.':test.first===n?'Just enough to hold.':test.first<n?'It tried too early.':'It used extra shells.')
  draw()
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)play()
 }
 function show(){
  const s=p.nests
  $('live56').hidden=!s
  if(s){
   const carriers=p.cells.filter(c=>c.nest.load!=null)
   $('census56').textContent=p.basin.name+' · '+carriers.length+' carrying now · '+s.placed+' placed · '+s.finished+' shelters built · '+s.sites.filter(b=>b.until>p.t).length+' active.'
   $('log56').replaceChildren()
   for(const e of s.log.slice(0,4)){
    const li=document.createElement('li')
    li.textContent=e.t+' · Fish '+e.id+' '+e.what
    $('log56').append(li)
   }
   const c=carriers[0]||p.cells.filter(c=>c.nest.placed).sort((a,b)=>b.nest.placed-a.nest.placed)[0]
   $('follow56').hidden=!c
   if(c){
    $('follow56').textContent='Follow fish '+c.id+' →'
    $('follow56').onclick=()=>{
     $('languageLab').close()
     selected=c
     document.querySelector('[data-mode="inspect"]').click()
     select(c)
    }
   }
  }
  practice()
 }
 function start(){
  for(const id of ['need56','pace56','policy56','phase56'])$(id).onchange=practice
  $('tick56').oninput=e=>{frame=+e.target.value;stop();draw()}
  $('play56').onclick=play
  $('build56').onclick=()=>{
   $('languageLab').close();$('reset').click()
   $('regime').value='column';$('system21').value='combined'
   $('regime').dispatchEvent(new Event('change'))
   $('nestRule56').value=$('policy56').value
   options38();$('nestRule56').focus()
  }
 }
 return {start,show,shell}
})()
