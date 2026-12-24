'use strict'
const SequenceView=(()=>{
 const $=id=>document.getElementById(id),T=SequenceTrial
 let brain,frames
 function replay(){
  frames=Permanence.test($('track59').value,$('take59').checked)
  $('time59').max=frames.length-1
  draw()
 }
 function draw(){
  const t=+$('time59').value,f=frames[t],g=$('shelf59').getContext('2d')
  $('tick59').value=t
  $('next59').disabled=t===frames.length-1
  const sea=g.createRadialGradient(380,200,10,380,200,395)
  sea.addColorStop(0,'#125562');sea.addColorStop(1,'#051c2a')
  g.fillStyle=sea;g.fillRect(0,0,760,396)
  g.save();g.translate(294,200);g.scale(8,8);g.rotate(-1.48)
  function circle(x,y,r,fill){
   g.beginPath();g.arc(x,y,r,0,2*Math.PI)
   if(fill){g.fillStyle=fill;g.fill()}else g.stroke()
  }
  for(let i=0;i<240;i++)circle(25*Math.sin(i*93),64*Math.cos(i*13)-10,.09+(i%4)*.03,'#afdcd950')
  g.strokeStyle='#8cdcbf77';g.lineWidth=.35
  circle(0,0,15)
  const [x,y]=f.target
  if(!f.absent&&!f.covered)NestView.shell(g,x,y,1.28,3.2,'',true)
  for(let j=0;j<32;j++){
   const a=f.phase-1.42+j*2.84/31,h=35+6*Math.sin(j*73)
   g.save();g.rotate(a)
   g.beginPath();g.moveTo(18,-1)
   g.bezierCurveTo(26,3,h-3,-4,h+4,2)
   g.bezierCurveTo(h,0,30,4,18,-1)
   g.fillStyle=['#308576','#216861','#448f72','#4f9d7f'][j%4];g.fill()
   g.strokeStyle='#9ae6ad55';g.lineWidth=.16;g.stroke()
   g.restore()
  }
  if(f.hidden){
   g.setLineDash([1,.75]);g.lineWidth=.4;g.strokeStyle='#ffdfa0'
   circle(...f.point,4.2)
   g.beginPath();g.moveTo(f.x,f.y);g.lineTo(...f.point);g.stroke();g.setLineDash([])
  }
  g.translate(f.x,f.y);g.rotate(f.angle)
  g.fillStyle='#85ddcb'
  g.beginPath();g.moveTo(-5,0);g.lineTo(-10,3.6);g.lineTo(-9,0);g.lineTo(-10,-3.6);g.fill()
  g.beginPath();g.ellipse(0,0,7.2,2.85,0,0,Math.PI*2)
  const tint=g.createLinearGradient(0,-3,0,3)
  tint.addColorStop(0,'#7cf9de');tint.addColorStop(.47,'#48b8b6');tint.addColorStop(1,'#dafae4')
  g.fillStyle=tint;g.fill()
  circle(4.4,-1,.84,'#062332');circle(4.6,-1.18,.22,'#ecffff')
  g.restore()
  const msg=f.grip?'The fish found the pebble and picked it up.':f.empty?'The fish saw an empty spot and stopped searching.':
   f.hidden?'The dashed ring marks where the fish remembers the pebble.':f.covered?'The pebble’s location is hidden. This fish has no target.':'The fish can see the pebble.'
  $('outcome59').textContent=msg
  $('shelf59').setAttribute('aria-label',msg)
 }
 function count(){
  const n=+$('size59').value
  $('n59').value=n
  const events=T.trial(brain,271828,n,$('way59').value,$('erase59').checked)
  const box=$('events59')
  box.replaceChildren()
  function pick(i){
   const e=events[i]
   for(const [j,b] of Array.from(box.children).entries())b.setAttribute('aria-pressed',i===j)
   $('event59').textContent='Event '+(i+1)+' of '+events.length+' · '+e.label+'.'
   $('estimate59').textContent='Fish estimate '+e.amount.toFixed(2)+' · Actual group '+e.truth
  }
  events.forEach((e,i)=>{
   const b=document.createElement('button')
   b.textContent=i+1;b.setAttribute('aria-label','Event '+(i+1))
   b.onclick=()=>pick(i);box.append(b)
  })
  pick(events.length-1)
 }
 function show(){
  brain??=Sequence.train()
  replay();count()
  const k=p.nests?.kelp
  $('live59').hidden=!k
  if(!k)return
  const fish=p.cells.filter(c=>c.nest.builder).sort((a,b)=>b.nest.builder.searches-a.nest.builder.searches)[0]
  $('story59').textContent=p.basin.name+' · '+p.nests.finished+' shelters · '+k.searches+' strokes searching from memory · '+k.seenAgain+' possible matches · '+k.empty+' empty spots.'
  $('inspect59').hidden=!fish
  $('inspect59').onclick=()=>{
   $('languageLab').close();selected=fish
   document.querySelector('[data-mode="inspect"]').click();select(fish)
  }
 }
 function start(tab){
  for(const [k,title] of Object.entries(T.ways))$('way59').add(new Option(title,k))
  $('way59').value='take'
  $('way59').onchange=$('size59').oninput=$('erase59').onchange=count
  $('track59').onchange=$('take59').onchange=replay
  $('time59').oninput=draw
  $('next59').onclick=()=>{$('time59').stepUp();draw()}
  $('first59').onclick=()=>{$('time59').value=0;draw()}
  $('end59').onclick=()=>{$('time59').value=frames.length-1;draw()}
  $('school59').onclick=()=>{tab('school58');$('school58').scrollIntoView({block:'start'})}
  $('mind59').onclick=()=>{$('languageLab').close();$('openLab').click()}
  $('spawn59').onclick=()=>{
   $('languageLab').close();$('reset').click()
   $('regime').value='column';$('system21').value='combined'
   $('regime').dispatchEvent(new Event('change'))
   $('nestRule56').value=$('track59').value;$('surge57').checked=true
   options38();$('nestRule56').focus()
  }
 }
 return {start,show}
})()
