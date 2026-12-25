'use strict'
const NudgeView=(()=>{
 const $=id=>document.getElementById(id),tau=2*Math.PI
 let seed=55,animation
 function draw(record,t,ready=false){
  const g=$('tray60').getContext('2d'),angle=record.angle
  const water=g.createRadialGradient(410,185,45,402,245,410)
  water.addColorStop(0,'#33726c');water.addColorStop(.65,'#134453');water.addColorStop(1,'#051c2b')
  g.fillStyle=water;g.fillRect(0,0,760,436)
  g.save();g.translate(428,218);g.scale(4.6,4.6)
  function circle(x,y,r,col){
   g.beginPath();g.arc(x,y,r,0,tau)
   if(col){g.fillStyle=col;g.fill()}else g.stroke()
  }
  circle(0,0,46,'#74d6b51b')
  g.lineWidth=.4;g.strokeStyle='#a7ecbc55';circle(0,0,46)
  for(let j=0;j<430;j++)circle(84*Math.sin(j*45)-7,46*Math.sin(j*57),.11+(j%6)*.04,j%2?'#cbe6c358':'#00323955')
  for(let j=0;j<90;j++){
   const a=2.4*j
   if(Math.cos(a)<-.2&&Math.abs(Math.sin(a))<.5)continue
   g.save();g.rotate(a);g.translate(46+(j%6),0);g.rotate(-.25+.78*Math.sin(j*127))
   g.fillStyle=['#528f74','#286d65','#468977','#2d6b5c'][j%4]
   g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(-2,9,6+j%7,12);g.quadraticCurveTo(6,1,0,0);g.fill()
   g.restore()
  }
  const tray=record.frames[t],hit=tray.some(v=>v.inside)
  circle(0,0,15,hit?'#9ef4ac45':'#062b384a')
  for(let j=0;j<44;j++){
   g.save();g.rotate(tau*j/44)
   g.fillStyle=hit?(j%2?'#caffde':'#75d7b6'):(j%2?'#a8c5a0':'#6c997f')
   g.beginPath();g.ellipse(15,0,.87,1.7,.57,0,tau);g.fill();g.restore()
  }
  g.save();g.translate(-36,0);g.rotate(angle)
  if(ready){
   g.strokeStyle='#ffdf9d';g.lineWidth=.5;g.setLineDash([1,1.4])
   g.beginPath();g.moveTo(5,0);g.lineTo(15,0);g.stroke()
   g.setLineDash([]);g.beginPath();g.moveTo(13,-1.7);g.lineTo(15,0);g.lineTo(13,1.7);g.stroke()
  }
  g.translate(-15-(ready?2:Math.min(3,t*.38)),0)
  g.fillStyle='#68d8c2';g.beginPath();g.moveTo(-6,0);g.lineTo(-15,-6);g.lineTo(-14,0);g.lineTo(-15,6);g.fill()
  const skin=g.createLinearGradient(0,-5,0,5)
  skin.addColorStop(0,'#4de9c8');skin.addColorStop(.47,'#3ca79d');skin.addColorStop(1,'#e4f4ca')
  g.fillStyle=skin;g.beginPath();g.ellipse(0,0,12,4.8,0,0,tau);g.fill()
  for(let i=0;i<5;i++)circle(3-i*2.4,-1.65,.82,'#1a6d6a')
  circle(7.4,-1.2,1.55,'#072431');circle(7.8,-1.56,.53,'#fff7cd')
  g.restore()
  for(const [j,o] of tray.entries()){
   for(let i=0;i<t;i+=2){
    const a=record.frames[i][j]
    if(Math.hypot(a.x-o.x,a.y-o.y)>3)circle(a.x,a.y,.45,'#f6ffda98')
   }
   g.globalAlpha=Math.max(.14,1-o.z/20)
   const size=o.stone?3.3:3.6
   circle(o.x+1,o.y+1,size,'#001d2968')
   NestView.shell(g,o.x,o.y,o.spin,size,o.inside?'#c2f9de':'#ffcf90',o.stone)
   g.globalAlpha=1
  }
  g.restore()
 }
 function odds(){
  const m=Nudge.hatch(0)
  if($('trained60').checked)m.w[1]=PushWeights.slice()
  const cue=Nudge.cue(+$('aim60').value*Math.PI/180,$('piece60').value==='stone',36)
  const chance=Nudge.probability(m,cue)
  $('odds60').textContent='At this angle a new fish would nudge about '+Math.round(100*chance)+'% of the time and carry otherwise.'
 }
 function play(push=null){
  odds()
  cancelAnimationFrame(animation)
  const aim=+$('aim60').value,effort=+$('effort60').value,stone=$('piece60').value==='stone'
  const r=NudgeTrial.run(stone,aim,effort/100,$('second60').checked,push===true)
  $('degrees60').value=aim+'°';$('power60').value=effort+'%'
  const response=$('result60')
  if(push==null){
   draw(r,0,true);response.textContent='The arrow shows the push direction. Aim for the centre of the rim.'
   return
  }
  const last=r.frames.length-1
  function finish(){
   draw(r,last)
   const end=r.frames[last],d=Math.hypot(end[0].x+36,end[0].y)
   response.textContent=push?(r.impacts?'The pieces collided. ':'')+
    (r.arrived?(end[0].inside?'The first piece reached the rim.':'The second piece reached the rim.'):
     r.falls?'A piece slipped off the shelf.':'The rim stayed empty.')+' First piece moved '+d.toFixed(1)+' units.':
     'Without contact both the water and the pieces stay still on this practice shelf.'
  }
  if(!push||matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return}
  const start=performance.now()
  response.textContent='Following the push…'
  function frame(now){
   const t=Math.max(0,Math.floor((now-start)/30))
   if(t>=last||!$('languageLab').open||$('nudge60').hidden){finish();return}
   draw(r,t);animation=requestAnimationFrame(frame)
  }
  animation=requestAnimationFrame(frame)
 }
 function twins(){
  const n=+$('rounds60').value,delay=+$('delay60').value,mode=$('course60').value
  $('roundCount60').value=n;$('gap60').value=delay
  const box=$('copies60')
  box.replaceChildren()
  const first=[2,4].map(need=>{
   const {m}=BraceLab.practice(seed,need,n,mode,delay)
   const {rows,first}=BraceLab.exam($('erase60').checked?CreditWeights:m.w)
   const row=document.createElement('div'),b=document.createElement('b')
   b.textContent='Practised with '+need+' · '+(first?'press at '+first:'keeps waiting')
   const strip=document.createElement('div')
   for(const [i,x] of rows.entries()){
    const mark=document.createElement('span')
    mark.textContent=i+1
    mark.className=i+1===first?'press60':i+1>first&&first?'after60':''
    mark.title='Press '+x.push.toFixed(2)+' · Wait '+x.wait.toFixed(2)
    strip.append(mark)
   }
   row.append(b,strip);box.append(row)
   return first
  })
  $('comparison60').textContent=first[0]===first[1]?'Both copies make the same first choice. Try changing the practice rule or the time between deliveries.':
   'The copies make different choices on identical pieces. Erase the weights to test what carries that difference.'
 }
 function show(){
  play();twins()
  const s=p.nests,k=s?.learning
  $('live60').hidden=!k
  if(!k)return
  const m=s.motion
  $('water60').textContent=p.basin.name+' · '+s.finished+' shelters. '+(m?m.pushes+' nudges and '+m.arrived+' pieces slid into a rim. '+m.observed+' outcomes observed. ':'')+
   k.press+' presses and '+k.wait+' waits.'
  const fish=p.cells.filter(c=>c.nest?.credit||c.nest?.touch).sort((a,b)=>(b.nest.touch?.lessons||0)-(a.nest.touch?.lessons||0))[0]
  $('find60').hidden=!fish
  $('lesson60').textContent=fish?'Fish '+fish.id+' · '+(fish.nest.touch?.lessons||0)+' handling lessons and '+(fish.nest.credit?.updates||0)+' changes to its brace estimates.':'No builder has touched a piece yet.'
  $('find60').onclick=()=>{
   $('languageLab').close();selected=fish
   document.querySelector('[data-mode="inspect"]').click();select(fish)
  }
 }
 function start(tab){
  $('push60').onclick=()=>play(true);$('still60').onclick=()=>play(false)
  $('reset60').onclick=()=>{
   $('piece60').value='shell';$('aim60').value=0;$('effort60').value=100;$('second60').checked=false;play()
  }
  $('aim60').oninput=$('effort60').oninput=$('piece60').onchange=$('second60').onchange=()=>play()
  $('rounds60').oninput=$('delay60').oninput=$('course60').onchange=$('erase60').onchange=twins
  $('trained60').onchange=odds
  $('again60').onclick=()=>{seed++;twins()}
  $('brain60').onclick=()=>{tab('sequence59');$('map59').scrollIntoView({block:'center'})}
  $('spawn60').onclick=()=>{
   $('languageLab').close();$('reset').click()
   $('regime').value='column';$('system21').value='combined'
   $('regime').dispatchEvent(new Event('change'))
   $('nestRule56').value=$('trained60').checked?'practised':'nudge';$('surge57').checked=true
   options38();$('nestRule56').focus()
  }
 }
 return {show,start}
})()
