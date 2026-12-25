'use strict'
const RecallView=(()=>{
 let tank,rows,jumps,animation,scale
 const labels=['Own memory','Comparison']
 const colors=['#8df1d2','#ffc48a']
 const round=x=>Math.round(x*10)/10
 function dot(g,x,y,r,color){
  g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()
 }
 function swimmer(g,q,color,t){
  g.save();g.rotate(q.a)
  const wave=Math.sin(.7*t)*13*(.3+q.thrust),grad=g.createLinearGradient(0,-22,0,22)
  grad.addColorStop(0,'#377285');grad.addColorStop(.43,color);grad.addColorStop(1,'#30858e')
  g.fillStyle=grad;g.strokeStyle=color;g.lineWidth=2
  g.beginPath();g.moveTo(-28,0);g.lineTo(-57,-19+wave);g.lineTo(-50,wave);g.lineTo(-57,19+wave);g.closePath();g.fill()
  for(const sign of [-1,1]){
   g.beginPath();g.moveTo(15,sign*9);g.quadraticCurveTo(6,sign*30,-10,sign*26)
   g.lineTo(0,sign*11);g.fill();g.stroke()
  }
  g.beginPath();g.moveTo(-39,0);g.bezierCurveTo(5,-29,35,-12,38,0)
  g.bezierCurveTo(35,12,5,29,-39,0);g.fill();g.stroke()
  for(const i of [-1,1]){
   dot(g,23,i*8,5.5,'#feffdd');dot(g,24,i*8,3.8,'#091c31')
  }
  g.restore()
 }
 function render(i,t){
  const r=rows[i],end=t>=r.frames.length-1,j=Math.min(t,r.frames.length-1),q=r.frames[j]
  const g=$(i?'other74':'own74').getContext('2d'),hue=colors[i]
  const X=x=>472+(x-r.bed.x)*scale,Y=y=>260+(y-350)*scale
  const fx=X(q.x),fy=Y(q.y)
  const water=g.createRadialGradient(120,0,0,260,120,530)
  water.addColorStop(0,'#225f70');water.addColorStop(.62,'#0a354c');water.addColorStop(1,'#041c2d')
  g.fillStyle=water;g.fillRect(0,0,600,520)
  for(let k=0;k<116;k++)dot(g,(k*181+600+3*t*+$('water74').value)%600,k*k*29%520,1+k%3,'#bdf0ed33')
  if(!q.escape){
   g.beginPath();g.arc(fx,fy,80*scale,q.a-Math.PI/2,q.a+Math.PI/2);g.closePath()
   g.fillStyle=hue+'18';g.fill();g.strokeStyle=hue+'33';g.lineWidth=2;g.stroke()
  }
  // Horizontal section through the target. All distances in this panel
  // share the same scale, including the predicted position behind the fish.
  const [cx,cy,cz,a,b,h]=r.form,k=Math.sqrt(1-((r.bed.z-cz)/h)**2)
  for(const [inset,tone] of [[0,'#58867a'],[3,'#356562'],[9,'#234755'],[13,'#153448']]){
   g.beginPath();g.ellipse(X(cx),Y(cy),(k*a-inset)*scale,(k*b-inset)*scale,0,0,Math.PI*2)
   g.fillStyle=tone;g.fill()
  }
  if(!q.removed&&!(end&&r.bite)){
   const x=X(r.bed.x),y=Y(r.bed.y)
   g.save();g.shadowColor='#daff6e';g.shadowBlur=19
   for(let n=0;n<10;n++)dot(g,x+12*Math.cos(2.4*n),y+15*Math.sin(2.4*n),5+n%4,n%2?'#8ec766':'#e4ff82')
   dot(g,x,y,10,'#f1ffbe');g.restore()
  }
  g.lineWidth=3;g.strokeStyle=hue+'b0';g.beginPath()
  for(let n=0;n<=j;n++)g.lineTo(X(r.frames[n].x),Y(r.frames[n].y))
  g.stroke()
  if(q.predicted&&!q.visible&&!q.empty){
   const x=X(q.predicted.x),y=Y(q.predicted.y)
   g.strokeStyle='#fff0bb';g.lineWidth=3;g.setLineDash([8,7])
   g.beginPath();g.moveTo(fx,fy);g.lineTo(x,y);g.stroke()
   g.beginPath();g.arc(x,y,24+.45*q.age,0,7);g.stroke();g.setLineDash([])
  }
  g.save();g.translate(fx,fy)
  swimmer(g,q,hue,j)
  if(!end&&Math.abs(q.turn)>.2){
   const sign=Math.sign(q.turn),a=q.a+sign*1.55
   g.strokeStyle=hue;g.lineWidth=6;g.lineCap='round';g.beginPath()
   g.arc(0,0,62,q.a,a,sign<0);g.stroke()
   g.rotate(a);g.fillStyle=hue;g.beginPath();g.moveTo(62,19*sign);g.lineTo(51,-3*sign);g.lineTo(73,-3*sign);g.fill()
  }
  g.restore()
  const text=end?(r.bite?'Meal collected':r.lost?'Algae scattered':r.rejected!=null?'Gave up':'Missed the meal'):
   !j?'First glimpse':q.escape?'Escaping':q.visible?'Patch in sight':q.search?'Searching':q.empty?'Gave up':'No sighting'
  $(i?'statusOther74':'statusOwn74').textContent=text
 }
 function draw(){
  const t=+$('frame74').value,r=rows[0]
  render(0,t);render(1,t)
  $('tick74').value=t+' / '+$('frame74').max
  const end=t===jumps[3]
  $('explain74').textContent=t===0?'Both fish see the same patch. Neither can steer until the escape is over.':
   t<r.release?'The fish are busy escaping. The rings show what each expects as its body rotates.':
   end?($('gone74').checked?r.rejected!=null?'After three empty looks, the first fish dropped its prediction.':'The first fish lost the search before it could confirm an empty view.':
    rows.map((q,i)=>labels[i]+' · '+(q.seen==null?'no second sighting':'saw the patch after '+q.seen+' strokes')).join('. ')+'.'):
   r.error==null?'The memory expired during the escape.':
   'At release, the first estimate was '+round(r.error)+' units from the patch’s original position. '+
    (rows[1].error==null?'The other fish had no position estimate.':'The other estimate was '+round(rows[1].error)+' units away.')
  Array.from($('jumps74').children).forEach((b,i)=>b.setAttribute('aria-pressed',t===jumps[i]))
 }
 function stop(){cancelAnimationFrame(animation);animation=null;$('play74').textContent='Replay'}
 function play(){
  if(animation){stop();return}
  const start=performance.now()
  $('play74').textContent='Pause'
  function tick(now){
   if(!$('languageLab').open||$('return74').hidden){stop();return}
   $('frame74').value=Math.min(jumps[3],Math.floor((now-start)/110))
   draw()
   if(+$('frame74').value===jumps[3])stop()
   else animation=requestAnimationFrame(tick)
  }
  animation=requestAnimationFrame(tick)
 }
 function compare(){
  stop()
  const c=tank.cells[+$('body74').value],cruise=GrazingTrial.cruise(tank,c).memory
  const cfg={side:+$('patch74').value,turn:+$('turn74').value,surge:+$('water74').value,taken:$('gone74').checked,record:true}
  const past=$('past74').value
  const lessons=past==='none'?[]:RecallTrial.teach(tank,c,cruise,past==='lost',-cfg.turn)
  const trust=lessons.at(-1)??.75
  rows=['own',$('twin74').value].map(mode=>RecallTrial.swim(tank,c,cruise,mode,
   {...cfg,trust:mode==='resetTrust'?.75:trust}))
  $('lesson74').textContent='Search budget in strokes · '+[.75,...lessons].map(t=>Math.round(4+20*t)).join(' → ')+
   '. The first fish searched for '+rows[0].turns+' strokes. Its twin searched for '+rows[1].turns+'.'
  $('label74').textContent=labels[1]=$('twin74').selectedOptions[0].textContent
  const first=rows[0].release
  jumps=[0,Math.floor(first/2),first,Math.max(...rows.map(r=>r.frames.length))-1]
  scale=Math.min(6.3,...rows.flatMap(r=>r.frames.map(q=>Math.min(395/Math.max(1,r.bed.x-q.x),190/Math.max(1,Math.abs(q.y-350)),415/Math.max(1,r.bed.x-(q.predicted?.x??q.x))))))
  $('frame74').max=jumps[3];$('frame74').value=first
  draw()
 }
 function inspect(){
  const c=p.cells.find(v=>v.id===+$('fish74').value),m=c?.graze?.recall
  $('trace74').textContent=m?m.searches+' searches · '+m.returns+' matches · '+m.empty+
   ' empty views. This fish will spend up to '+Math.round(4+20*m.trust)+' strokes looking again. '+
   (m.file?'Last sighting '+m.file.age+' strokes ago.':'No active prediction.'):'No patch memory yet.'
 }
 function show(){
  if(!tank){
   tank=GrazingTrial.pool('practice')
   tank.cells.forEach((c,i)=>$('body74').add(new Option('Swimmer '+(i+1),i)))
   for(const key of ['body74','twin74','patch74','gone74','water74','turn74','past74'])$(key).onchange=compare
   $('frame74').oninput=()=>{stop();draw()}
   $('play74').onclick=play
   Array.from($('jumps74').children).forEach((b,i)=>b.onclick=()=>{stop();$('frame74').value=jumps[i];draw()})
   $('fish74').onchange=inspect
   $('setup74').onclick=()=>GrazeView.setup('recall')
  }
  compare()
  const school=p.film?.mode==='recall'?p.cells.filter(c=>!c.hunter).sort((a,b)=>(b.graze.recall?.turns||0)-(a.graze.recall?.turns||0)):[]
  $('inspect74').hidden=!school.length
  $('live74').textContent=school.length?p.basin.name+' · '+school.filter(c=>c.graze.recall?.searches).length+' of '+school.length+' living grazers have searched for a lost patch.':
   'Choose Set up a memory reef to try this in a new sea. Your existing save stays in place until you start it.'
  if(school.length){
   $('fish74').replaceChildren(...school.map(c=>new Option('#'+c.id+' · '+(c.graze.recall?.searches||0)+' searches',c.id)))
   inspect()
  }
 }
 return {show}
})()
if(typeof module!=='undefined')module.exports=RecallView
