'use strict'
const PleasureView=(()=>{
 let swimmer,water
 const percent=x=>Math.round(100*x)+'%'
 const signed=x=>(x>0?'+':'')+x.toFixed(2)
 function meal(kind,good){
  for(let i=0;i<160;i++)Pleasure.tick(water,swimmer)
  Pleasure.digest(water,swimmer,good?.875:-.75,[{kind,share:1}])
 }
 function reset(){
  swimmer={id:15,body:{distress:0,hunger:.85},temporal:{pressure:0}}
  water={memory:true,pleasure:{mode:'full',food:0,meals:0,lessons:0,relief:0,rest:0}}
  Pleasure.hatch(swimmer)
  for(let j=0;j<4;j++)meal(1,true)
  $('hunger63').value=85;$('gap63').value=3;$('memory63').value='keep'
  draw()
 }
 function paint(a,b,gap){
  const g=$('choice63').getContext('2d'),tau=Math.PI*2
  const light=g.createRadialGradient(370,210,5,370,130,390)
  light.addColorStop(0,'#174c55');light.addColorStop(1,'#041927')
  g.fillStyle=light;g.fillRect(0,0,740,322)
  const circle=(x,y,r,color)=>{
   g.beginPath();g.arc(x,y,r,0,tau);g.fillStyle=color;g.fill()
  }
  for(let j=1;j<150;j++)circle(370+363*Math.sin(j*47),161+160*Math.cos(j*13),j%4*.55,'#90cfca47')
  for(const [i,t] of [a,b].entries()){
   const x=i?564:176,y=i?97:97-gap*6,tint=i?'#cbbdff':'#ffca79'
   g.strokeStyle=tint+'84';g.lineWidth=2+17*t.weight
   g.beginPath();g.moveTo(370,225);g.quadraticCurveTo(370,120,x,y);g.stroke()
   for(let j=0;j<4;j++)circle(x,y,41-j*6,tint+'20')
   circle(x,y,19,tint);circle(x-5,y-6,6,'#ffffffc4')
   g.textAlign='center';g.fillStyle=tint;g.font='34px Georgia'
   g.fillText(i?'Pearl':'Amber',x,177)
   g.font='bold 39px Arial';g.fillText(percent(t.weight),x,224)
  }
  g.save();g.translate(370,227);g.rotate(1.32*(b.weight-a.weight))
  g.fillStyle='#6bcbb4';g.beginPath();g.moveTo(0,20);g.lineTo(-27,72)
  g.quadraticCurveTo(0,63,27,72);g.fill()
  for(const side of [-1,1]){
   g.beginPath();g.ellipse(side*24,8,10,25,-side*.96,0,tau);g.fill()
  }
  const sheen=g.createLinearGradient(-23,0,23,0)
  sheen.addColorStop(0,'#4caca5');sheen.addColorStop(.55,'#bcf6cb');sheen.addColorStop(1,'#65c9bc')
  g.fillStyle=sheen;g.beginPath();g.ellipse(0,0,23,49,0,0,tau);g.fill()
  for(const sign of [-1,1])circle(sign*14,-25,5,'#0d2e3c')
  for(let j=0;j<6;j++)circle(0,-4+j*8,4-j*.4,'#19726e96')
  g.restore()
 }
 function meters(id,readings){
  $(id).innerHTML=readings.map(([key,v,color])=>'<div><span>'+key+'</span><div><i style="width:'+percent(Math.abs(v))+';background:'+color+'"></i></div><b>'+
   (key==='Surprise'?signed(v):percent(v))+'</b></div>').join('')
 }
 function draw(){
  const m=swimmer.pleasure,h=+$('hunger63').value/100,gap=+$('gap63').value,edit=$('memory63').value
  $('need63').value=percent(h);$('extra63').value='+'+gap
  const targets=[1,2].map(k=>{
   const dx=24+(k===1?gap:0),d=Math.hypot(dx,16)
   const want=edit==='erase'?0:Pleasure.want({...m,habituation:m.habituation*.986**160},h,edit==='swap'?3-k:k)
   return {want,strength:1-d/70,front:dx/d,side:(k===1?-16:16)/d}
  })
  Cognition.attend(targets,[0,0,0,0,0,h],null)
  const [a,b]=targets
  paint(a,b,gap)
  $('share63').textContent='Attention · Amber '+percent(a.weight)+' · Pearl '+percent(b.weight)
  const r=m.last
  meters('signals63',[['Expected',r.expected,'#a4d3fa'],['Pleasure',r.liking,'#92efc8'],['Surprise',r.error,r.error<0?'#ff947e':'#ffce86']])
  $('last63').textContent='Lesson '+m.learned+' · '+(r.error<-.015?'Less pleasant than expected.':r.error>.015?'More pleasant than expected.':'Close to the prediction.')
 }
 function inspect(){
  const c=p.cells.find(c=>c.id===+$('subject63').value)
  if(!c)return
  const m=c.pleasure,r=m.last,[liking,want]=decide(p,c).affect
  meters('body63',[['Pleasure',liking,'#92efc8'],['Anticipation',want,'#a4d3fa'],['Surprise',m.error,m.error<0?'#ff947e':'#ffce86']])
  $('recent63').textContent=r?'Last gut response · pleasure '+percent(r.liking)+
   (r.error==null?' · no assigned memory.':' · expected '+percent(r.expected)+' · '+m.learned+' lessons.'):'No gut response yet.'
  $('follow63').onclick=()=>{
   $('languageLab').close();selected=c
   document.querySelector('[data-mode="inspect"]').click();select(c)
  }
 }
 function show(){
  if(!swimmer)reset()
  const s=p.pleasure
  $('live63').hidden=!s||!p.cells.length
  if($('live63').hidden)return
  $('basin63').textContent=p.basin.name+' · '+s.meals+' gut responses and '+s.lessons+' preference lessons in this basin.'
  const list=p.cells.slice().sort((a,b)=>b.pleasure.learned-a.pleasure.learned||b.pleasure.liking-a.pleasure.liking)
  const select=$('subject63')
  select.replaceChildren()
  for(const c of list)select.add(new Option('Fish '+c.id+' · '+(c.hunter?'Hunter':'Grazer'),c.id))
  if(list.includes(selected))select.value=selected.id
  inspect()
 }
 function start(tab){
  $('hunger63').oninput=$('gap63').oninput=$('memory63').onchange=draw
  $('reset63').onclick=reset
  $('good63').onclick=()=>{meal(1,true);draw()}
  $('bad63').onclick=()=>{meal(1,false);draw()}
  $('pearl63').onclick=()=>{meal(2,true);draw()}
  $('subject63').onchange=inspect
  $('time63').onclick=()=>{tab('tempo62');$('tempo62').scrollIntoView({block:'start'})}
  $('spawn63').onclick=()=>{
   $('languageLab').close();$('reset').click()
   $('regime').value='column';$('system21').value='combined'
   $('regime').dispatchEvent(new Event('change'))
   $('pleasure63').value='full';options38();$('pleasure63').focus()
  }
 }
 return {show,start}
})()
