'use strict'
const DetourView=(()=>{
 let pool,runs,animation,frames,eye
 const green='#86f8c5',amber='#ffab72',tau=Math.PI*2
 function dot(g,x,y,r,fill){
  g.fillStyle=fill;g.beginPath();g.arc(x,y,r,0,tau);g.fill()
 }
 function path(g,pts,color,width,dash=[]){
  g.strokeStyle=color;g.lineWidth=width;g.setLineDash(dash);g.beginPath()
  for(const [x,y] of pts)g.lineTo(x,y)
  g.stroke();g.setLineDash([])
 }
 function sea(g){
  const grad=g.createRadialGradient(380,200,10,500,250,545)
  grad.addColorStop(0,'#11515d');grad.addColorStop(1,'#061c2c')
  g.fillStyle=grad;g.fillRect(0,0,1000,542)
  for(let i=1;i<=230;i++)dot(g,i*713%1000,i*i*31%541,.6+i%3*.55,'#bbfeea35')
 }
 function draw(){
  const t=+$('frame75').value,canvas=$('map75'),g=canvas.getContext('2d')
  const {goal,rock}=runs[0]
  const at=r=>r.frames[Math.min(t,r.frames.length-1)]
  const f=at(runs[0]),q=f.q
  sea(g)
  g.save();g.translate(500,271);g.scale(4.7,4.7);g.translate(-340,-350)
  if(rock){
   const [x,y,z,rx,ry,h]=rock,r=Math.sqrt(1-((f.z-z)/h)**2)
   g.save();g.translate(x,y);g.scale(rx*r,ry*r)
   const stone=g.createRadialGradient(-.4,-.55,0,.1,0,1.18)
   stone.addColorStop(0,'#558589');stone.addColorStop(.6,'#29495f');stone.addColorStop(1,'#0b202f')
   dot(g,0,0,1,stone);g.lineWidth=.025;g.strokeStyle='#89e0ce7a';g.stroke()
   for(let j=0;j<35;j++)dot(g,.76*Math.cos(5*j),.73*Math.sin(3*j),.02+j%4*.009,'#caffdd36')
   g.restore()
  }
  dot(g,goal.x,goal.y,18,'#b6f78815');g.strokeStyle='#c3ffa690';g.lineWidth=.45;g.stroke()
  for(let j=0;j<10;j++)dot(g,goal.x+Math.cos(j*2)*j*.76,goal.y+Math.sin(j*2)*j*.76,1.15,'#cef889')
  if(q){
   g.save();g.translate(f.x,f.y);g.rotate(f.a)
   for(const option of q.options)path(g,[[0,0],...option.path],'#dcfff82f',.42)
   path(g,[[0,0],...q.selected.path],green,.8,[1.5,1.2])
   for(const v of q.view)dot(g,v.front,v.side,.91,'#ffd17a')
   g.restore()
  }
  for(const i of [1,0]){
   const r=runs[i],s=at(r),color=i?amber:green
   path(g,r.frames.slice(0,t+1).map(x=>[x.x,x.y]),color,1)
   g.save();g.translate(s.x,s.y);g.rotate(s.a)
   const tail=1.4*Math.sin(t*.78)
   g.fillStyle=color;g.beginPath();g.moveTo(-4,0);g.lineTo(-10,tail-3);g.lineTo(-9,tail);g.lineTo(-10,tail+3);g.fill()
   g.beginPath();g.ellipse(0,0,7,2.8,0,0,tau);g.fill()
   for(const y of [-1.3,1.3])dot(g,3.7,y,.85,'#082636')
   g.restore()
   const label=i?$('twin75').selectedOptions[0].text:'40 strokes'
   const status=t<r.ticks?s.bumps+' contacts':r.arrived?'Arrived in '+r.ticks:'Timed out'
   $(i?'other75':'own75').textContent=label+' · '+status+' · Depth '+Math.round(s.z)
  }
  g.restore()
  $('time75').textContent=t+' / '+$('frame75').max
  $('pick75').textContent=q?'Green aims '+(q.offset?Math.round(Math.abs(q.offset)*180/Math.PI)+'° '+(q.offset<0?'left':'right')+' of the meal':'toward the meal')+
   '. It expects to finish this path '+Math.round(q.left)+' units away.':t>=runs[0].ticks?
   'The green fish changed its command on '+runs[0].changes+' strokes to avoid the reef.':'The fish has stopped steering from its memory.'
 }
 function stop(){cancelAnimationFrame(animation);$('play75').textContent='Replay'}
 function play(){
  if($('play75').textContent==='Pause'){stop();return}
  const slider=$('frame75')
  if(+slider.value>=+slider.max)slider.value=0
  const start=performance.now()-Number(slider.value)*70
  $('play75').textContent='Pause'
  function step(now){
   if(!$('languageLab').open||$('detour75').hidden)return stop()
   slider.value=Math.floor((now-start)/70);draw()
   if(+slider.value>=+slider.max)return stop()
   animation=requestAnimationFrame(step)
  }
  animation=requestAnimationFrame(step)
 }
 function compare(){
  stop()
  const c=pool.cells[+$('fish75').value]
  const opts={trim:$('trim75').checked,side:+$('reef75').value,clear:$('reef75').value==='0',size:+$('size75').value,
   flow:+$('flow75').value,heading:+$('angle75').value,record:true,practice:WayfindingTrial.practice(pool,c)}
  runs=['plan',$('twin75').value].map(mode=>WayfindingTrial.swim(pool,c,mode,opts))
  const slider=$('frame75')
  slider.max=Math.max(...runs.map(r=>r.ticks))
  slider.value=0;draw()
 }
 function shelf(){
  const t=+$('kelp75').value,f=frames[t],g=$('shelf75').getContext('2d')
  sea(g);g.save();g.translate(260,260);g.scale(5.4,5.4)
  dot(g,0,0,15,'#aad6c52e');g.strokeStyle='#d5deb4';g.lineWidth=.5;g.stroke()
  g.rotate(Builder.gate(t))
  g.beginPath();g.arc(0,0,47,-Math.acos(.12),Math.acos(.12));g.arc(0,0,18,Math.acos(.12),-Math.acos(.12),true)
  g.fillStyle='#175241';g.fill()
  for(let j=-15;j<=15;j++){
   g.save();g.rotate(.091*j)
   path(g,[[18,0],[29,Math.sin(j+t/7)],[45,0]],'#69b5936e',.7);g.restore()
  }
  g.rotate(f.a-Builder.gate(t))
  for(const x of f.state.slots)if(x.age&&!x.miss){
   g.setLineDash([1,1]);dot(g,x.front,x.side,4,'#ffffff0c');g.stroke();g.setLineDash([])
  }
  for(const x of f.view){
   if(x.stone){g.fillStyle='#afcad9';g.fillRect(x.front-3,x.side-2,6,4)}
   else{dot(g,x.front,x.side,3,'#ffe1ad');dot(g,x.front,x.side,1.5,'#b38d66')}
  }
  path(g,[[-4,0],[4,0],[0,2],[4,0],[0,-2]],green,.9)
  g.restore()
  const amount=ShellMemory.estimate(eye,f.state)
  const glance=ShellMemory.estimate(eye,{slots:f.view})
  $('age75').textContent=t+' / 98'
  $('count75').textContent='Estimated from memory '+amount.toFixed(1)+' · This glance '+glance.toFixed(1)+' · Actual '+f.truth+
   ($('gone75').checked&&t>=54?' · One taken at 54':'')
 }
 function shells(){
  eye??=Sequence.train().eye
  frames=ShellTrial.run(+$('n75').value,+$('limit75').value,$('gone75').checked)
  shelf()
 }
 function show(){
  if(!pool){
   pool=GrazingTrial.pool('compass')
   pool.cells.forEach((c,i)=>$('fish75').add(new Option('#'+c.id,i)))
   for(let n=1;n<=10;n++)$('n75').add(new Option(n,n,false,n===7))
   for(const id of ['fish75','reef75','twin75','flow75','size75','angle75','trim75'])$(id).onchange=compare
   for(const id of ['n75','limit75','gone75'])$(id).onchange=shells
   $('shell75').ontoggle=()=>{if($('shell75').open)shells()}
   $('kelp75').oninput=shelf
   $('frame75').oninput=()=>{stop();draw()}
   $('play75').onclick=play
   $('setup75').onclick=()=>{
    GrazeView.setup('recall')
    $('travel75').value='plan';$('nestRule56').value='tracks'
    $('bank61').checked=$('trail70').checked=$('surge57').checked=true
    options38();$('travel75').focus()
   }
  }
  compare()
  const m=p.imagination?.travel,k=p.nests?.tracks
  $('live75').textContent=(m?p.basin.name+' · '+m.mode+' · '+m.looks+' route decisions, '+m.blocked+' predicted obstacles, '+m.changes+(m.mode==='watch'?' proposed changes to straight pursuit. ':' commands different from straight pursuit. ')+m.reranked+' choices changed after considering predicted sensations.':
   'Set up a planning sea to track how often a remembered meal prompts a detour. You can still change the settings before starting.')+
   (k?' Builders chose hidden pieces on '+k.hidden+' strokes.':'')
  if(location.hash==='#under-kelp'){
   $('shell75').open=true
   requestAnimationFrame(()=>$('shell75').scrollIntoView())
  }
 }
 return {show}
})()
