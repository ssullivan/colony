'use strict'
const GrazeView=(()=>{
 const T=GrazingTrial,G=Grazing,pct=v=>Math.round(v*100)+'%'
 let tank,rows,animation,live
 const labels={erase:'Erased',swap:'Swapped',tuned:'Fixed',direct:'Full thrust'}
 const outcome=q=>q.bite?'Meal collected':q.scattered?'Algae scattered':q.hit?'Missed patch':'Out of time'
 function swimmer(g,q,t,tint){
  g.save()
  g.rotate(q.pitch)
  const wave=Math.sin(.66*t)*9*q.thrust
  const grad=g.createLinearGradient(0,-25,0,25)
  grad.addColorStop(0,'#155265');grad.addColorStop(.36,tint);grad.addColorStop(1,'#d0ffe9')
  g.fillStyle=tint;g.globalAlpha=.75
  g.beginPath();g.moveTo(-30,0);g.quadraticCurveTo(-60,-21+wave,-84,-23+wave)
  g.lineTo(-71,wave);g.lineTo(-85,24+wave);g.quadraticCurveTo(-57,22+wave,-30,0);g.fill()
  g.beginPath();g.moveTo(-34,-12);g.lineTo(-42,-36);g.quadraticCurveTo(-6,-33,6,-15);g.fill()
  g.globalAlpha=1;g.fillStyle=grad
  g.beginPath();g.moveTo(-58,0);g.bezierCurveTo(-5,-24,-4,-34,50,-12)
  g.quadraticCurveTo(74,1,49,11);g.bezierCurveTo(4,34,-13,14,-58,0);g.fill()
  g.fillStyle='#115567'
  g.beginPath();g.moveTo(5,3);g.quadraticCurveTo(-16,10,-24,28);g.quadraticCurveTo(1,25,5,3);g.fill()
  for(const [x,y,r,color] of [[39,-6,9,'#faffde'],[40,-6,6,'#102c43'],[43,-9,2,'white']]){
   g.beginPath();g.arc(x,y,r,0,7);g.fillStyle=color;g.fill()
  }
  g.strokeStyle='#103d54';g.lineWidth=2
  g.beginPath();g.moveTo(21,-14);g.quadraticCurveTo(8,0,21,13);g.stroke()
  g.restore()
 }
 function lane(g,row,t,i){
  const tint=i?'#ffbe83':'#8df1d2',step=Math.min(row.tick,t)
  const frame=row.frames[step-1],done=t>=row.tick
  const X=x=>795+(x-row.bed.x)*10,Y=z=>130+(z-row.bed.z)*9
  g.save();g.translate(0,245*i);g.beginPath();g.rect(0,0,940,243);g.clip()
  const water=g.createLinearGradient(0,0,0,250)
  water.addColorStop(0,'#164859');water.addColorStop(1,'#031c2d')
  g.fillStyle=water;g.fillRect(0,0,940,243)
  for(let k=0;k<84;k++){
   g.fillStyle='rgba(166,245,233,'+(.12+k%4*.05)+')'
   g.beginPath();g.arc((k*197+t*+$('flow71').value*8+940)%940,k*83%243,1+k%3,0,7);g.fill()
  }
  const [cx,,cz,r,,h]=row.form
  function edge(z,offset=0){return X(cx-(r+offset)*Math.sqrt(1-((z-cz)/(h+offset))**2))}
  for(const [dist,tone] of [[0,'#519483'],[-1,'#396874'],[-4,'#21445e'],[-7,'#17354a']]){
   g.fillStyle=tone;g.beginPath();g.moveTo(940,0)
   for(let j=-16;j<=16;j++)g.lineTo(edge(row.bed.z+j,dist),Y(row.bed.z+j))
   g.lineTo(940,243);g.fill()
  }
  if(!done||!row.scattered&&!row.bite){
   for(let j=-6;j<=6;j++){
    const z=row.bed.z+j*.52,x=edge(z),y=Y(z),k=8*Math.sin(j*2.1+.13*t)
    g.lineWidth=5;g.strokeStyle=j%2?'#cbf084':'#81cc73'
    g.beginPath();g.moveTo(x+4,y);g.quadraticCurveTo(x-18,y-6+k,x-29+k,y-12);g.stroke()
   }
  }else if(row.scattered){
   for(let j=0;j<32;j++){
    const a=j*2.4,d=23+(j%8)*8
    g.fillStyle=j%2?'#deeb83':'#84cd7d'
    g.beginPath();g.arc(783-Math.abs(d*Math.sin(a)),118+d*Math.cos(a),2+j%4,0,7);g.fill()
   }
  }
  for(let j=0;j<step-1;j+=2){
   const f=row.frames[j]
   g.beginPath();g.arc(X(f.x),Y(f.z),2.7,0,7);g.fillStyle=tint+'77';g.fill()
  }
  g.save();g.translate(X(frame.x),Y(frame.z))
  swimmer(g,frame,step,tint);g.restore()
  g.font='bold 33px Arial';g.fillStyle=tint
  g.fillText(i?labels[$('compare71').value]:'Own memory',28,45)
  g.font='30px Arial';g.fillStyle='#effef8'
  g.fillText(done?outcome(row):'Approaching',372,45)
  g.font='28px Arial';g.fillStyle='#cce8ec'
  g.fillText('Final drive '+pct(row.drive)+'     ·     Snout pain '+pct(frame.pain)+'     ·     Tick '+step,28,221)
  g.restore()
 }
 function draw(){
  const t=+$('frame71').value,g=$('flank71').getContext('2d')
  g.fillStyle='#518481';g.fillRect(0,0,940,488)
  rows.forEach((r,i)=>lane(g,r,t,i))
  $('stroke71').value=t+' / '+$('frame71').max
 }
 function stop(){
  cancelAnimationFrame(animation);animation=null;$('play71').textContent='Replay'
 }
 function play(){
  if(animation){stop();return}
  const clock=performance.now(),slider=$('frame71')
  $('play71').textContent='Pause'
  function next(now){
   if($('land71').hidden||!$('languageLab').open){stop();return}
   slider.value=Math.min(+slider.max,1+Math.floor((now-clock)/85))
   draw()
   if(+slider.value>=+slider.max)stop()
   else animation=requestAnimationFrame(next)
  }
  animation=requestAnimationFrame(next)
 }
 function compare(){
  stop()
  const id=+$('body71').value,n=+$('practice71').value
  const mode=$('compare71').value
  const fromSea=id===-1&&live
  $('practice71').disabled=!!fromSea
  const fish=fromSea?structuredClone(tank.cells[0]):tank.cells[id]
  if(fromSea){
   fish.g=live.g.slice();fish.diving=live.diving.slice()
   fish.rim.genes=live.rim.genes.slice()
   if(live.bank){fish.bank={genes:live.bank.genes.slice(),rate:0};fish.roll=0}
  }
  function train(i){
   let gain=G.prior
   for(let j=0;j<n;j++)gain=T.swim(tank,tank.cells[i],gain,'learn',{train:true}).gain
   return gain
  }
  const gain=fromSea?live.graze.gain:train(id)
  const other=mode==='swap'?train(id===2?3:2):mode==='tuned'?G.goal/.27:G.prior
  const swim=(g,key)=>T.swim(tank,fish,g,key,{surge:+$('flow71').value,z:88,radius:72,record:true})
  rows=[swim(gain,'learn'),swim(other,mode==='direct'?'direct':'learn')]
  $('lessons71').value=fromSea?'—':n
  const slider=$('frame71')
  slider.max=Math.max(...rows.map(q=>q.tick));slider.value=slider.max
  $('result71').textContent=rows.map((q,i)=>(i?labels[mode]:'Own memory')+' · '+outcome(q).toLowerCase()+' in '+q.tick+' ticks.').join(' ')
  $('learned71').textContent=(fromSea?'Using the body and calibration of #'+live.id:'After '+n+' practice '+(n===1?'swim':'swims'))+', this fish expects '+pct(Math.min(1,gain*.5))+' contact intensity at half power. It requests '+pct(rows[0].drive)+' drive near the rock.'+
   (mode==='swap'?' Its twin uses a different body’s calibration.':'')
  draw()
 }
 function inspect(){
  live=p.cells.find(c=>c.id===+$('fish71').value)
  if(!live)return
  const m=live.graze,q=m.last
  $('trace71').textContent=m.lessons+' lessons · '+m.bites+' meals · '+m.scattered+' scattered. '+
   (q?'Last lesson at age '+q.age+'. Snout pressure '+pct(q.pressure)+', new pain '+pct(q.pain)+'. Learned drive changed from '+pct(G.command(q.old))+' to '+pct(G.command(m.gain))+'.':
   'No fresh snout pulse recorded during an approach yet.')
  if(+$('body71').value===-1)compare()
 }
 function show(){
  if(!tank){
   tank=T.pool('practice')
   $('fish71').onchange=inspect
   $('copy71').onclick=()=>{
    $('body71').value='-1';$('compare71').value='erase'
    compare();$('flank71').scrollIntoView({block:'center'})
   }
   for(const [id,name] of [[2,'Strong'],[0,'Medium'],[3,'Light']])$('body71').add(new Option(name,id))
   $('body71').onchange=$('compare71').onchange=$('flow71').onchange=$('practice71').oninput=compare
   $('frame71').oninput=()=>{stop();draw()}
   $('play71').onclick=play
   $('setup71').onclick=()=>{
    $('languageLab').close();$('reset').click()
    $('regime').value='column';$('system21').value='combined'
    $('regime').dispatchEvent(new Event('change'))
    $('physics64').value='water';$('feel70').checked=$('land70').checked=true
    $('pain38').value='local';$('webRule54').value='pods';$('graze71').value='learn'
    options38();$('graze71').focus()
   }
  }
  const s=p.film
  const school=s&&s.mode!=='off'?p.cells.filter(c=>!c.hunter).sort((a,b)=>b.graze.lessons-a.graze.lessons):[]
  $('personal71').hidden=!school.length
  if($('body71').length>3)$('body71').remove(3)
  if(school.length){
   $('fish71').replaceChildren(...school.map(c=>new Option('#'+c.id+' · '+c.graze.lessons+' lessons',c.id)))
   $('body71').add(new Option('Live copy',-1))
   inspect()
  }
  compare()
  $('live71').textContent=!s||s.mode==='off'?'Grazing is off. Set up a grazing reef to start a new Combined sea with a food web and tactile learning.':
   p.basin.name+' · '+s.beds.filter(o=>G.ripe(p,o)).length+' ripe patches · '+s.bites+' meals · '+s.scattered+' scattered · '+s.lessons+' lessons.'
 }
 return {show}
})()
if(typeof module!=='undefined')module.exports=GrazeView
