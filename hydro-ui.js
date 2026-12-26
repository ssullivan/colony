'use strict'
const HydroView=(()=>{
 const percent=q=>Math.round(q*100)+'%'
 function bar(label,v,color){
  return '<div><span>'+label+'</span><div><i style="background:'+color+';width:'+percent(v)+'"></i></div><b>'+percent(v)+'</b></div>'
 }
 function profile(){
  const z=+$('level64').value,t=+$('day64').value,haze=+$('cloud64').value/100
  $('z64').value=z+' m';$('t64').value=t;$('haze64').value=percent(haze)
  const c={x:160,y:240,z,diving:[0,0,0,0,0,.5]}
  const sun=.6+.4*Math.cos(t*Math.PI/200)
  const layer=Sea.index(c),algae=.48*haze
  const sea={transmission:[],algae:[],debris:[]}
  sea.transmission[layer]=Math.exp(-.55*algae*(1+Math.floor(z/30)))
  sea.algae[layer]=algae;sea.debris[layer]=0
  const env={hydro:{senses:true},sea,t,weather:{light:sun}}
  const temp=Column.temperature(c,env),light=Column.light(env,c)
  const skin=Hydro.receptors(null,temp,light)
  c.hydro={skin}
  const range=Column.sight(env,c,112),food=[26,45,66,87,108]
  $('seen64').textContent=food.filter(r=>r<range).length+' of 5 in sight · Range '+range.toFixed(1)+' · '+temp.toFixed(1)+' °C'
  $('profile64').innerHTML=bar('Pressure',Body.pressure(z),'#9acbff')+bar('Light',skin.light,'#ffdb8d')+bar('Contrast',skin.contrast,'#88ebce')
  const g=$('depth64').getContext('2d'),tau=2*Math.PI,cx=330,cy=26+2*z
  function dot(x,y,r,color){
   g.beginPath();g.arc(x,y,r,0,tau);g.fillStyle=color;g.fill()
  }
  const water=g.createLinearGradient(0,0,0,414)
  water.addColorStop(0,'#328f93');water.addColorStop(.38,'#114b61');water.addColorStop(1,'#051724')
  g.fillStyle=water;g.fillRect(0,0,760,414)
  for(let j=0;j<6;j++){
   g.fillStyle='#c9fff413';g.beginPath();g.moveTo(130*j,0);g.lineTo(70+130*j,0)
   g.lineTo(-35+130*j,282);g.lineTo(-180+130*j,282);g.fill()
  }
  g.fillStyle='rgba(0,12,28,'+(.7*(1-sun)+.24*haze)+')';g.fillRect(0,0,760,414)
  for(let j=0;j<130+450*haze;j++)dot(380+375*Math.sin(j*13),207+202*Math.cos(j*31),.6+j%3*.54,'#c0efec50')
  g.font='23px Arial';g.fillStyle='#bee8e9'
  for(let j=0;j<=180;j+=60)g.fillText(j+' m',15,33+2*j)
  dot(cx,cy,2*range,'#72ecc018')
  g.strokeStyle='#acffdf';g.lineWidth=2;g.setLineDash([6,8]);g.stroke();g.setLineDash([])
  for(const [j,r] of food.entries()){
   const x=cx+(j%2?-2:2)*r
   if(r<range)dot(x,cy,16,'#ffdc8750')
   dot(x,cy,8,r<range?'#ffdc86':'#97aabb')
   dot(x-2,cy-2,3,r<range?'#fffae2':'#cfe2e6')
  }
  g.save();g.translate(cx,cy)
  g.fillStyle='#68c7a7';g.beginPath();g.moveTo(-16,0);g.lineTo(-41,-16)
  g.quadraticCurveTo(-35,0,-41,16);g.fill()
  g.beginPath();g.moveTo(-13,0);g.lineTo(-5,-21);g.lineTo(12,-8);g.fill()
  const sheen=g.createLinearGradient(0,-13,0,13)
  sheen.addColorStop(0,'#45a7a2');sheen.addColorStop(.7,'#a5ffcb');sheen.addColorStop(1,'#e8ffe6')
  g.fillStyle=sheen;g.beginPath();g.ellipse(2,0,28,13,0,0,tau);g.fill()
  dot(19,-3,4.5,'#092c3c');dot(20,-4,1.6,'#fff')
  for(let i=0;i<5;i++)dot(8-5*i,-5,2,'#2b7679')
  g.restore()
 }
 function glide(){
  const t=+$('glide64').value
  $('elapsed64').value=t
  function run(angle){
   const current={x:1,y:0,z:0}
   let v={x:0,y:0,z:0}
   for(let i=0;i<t;i++)v=Hydro.integrate(v,current,angle,0,0,0,0,0)
   return v.x
  }
  $('drift64').innerHTML=bar('Side-on',run(Math.PI/2),'#91efc8')+bar('Nose-first',run(0),'#9acbff')
  $('force64').textContent='Speed as a fraction of the current. Neither fish makes a stroke. Water pushes more strongly on the broad flank.'
 }
 function describe(pool,c){
  const k=c.hydro.skin
  const text=(c.hydro.touch?LivingView.summary(c.hydro.touch)+' ':'')+'Pressure '+percent(c.body.pressure)+' · Flow across flank '+percent(Math.abs(c.hydro.flow[1]))+'.'
  if(!k)return text
  const range=c.hydro.range??Column.sight(pool,c,32+128*c.g[1],pool.race&&pool.predation&&c.hunter?38:0)
  return text+' Light '+percent(k.light)+' · Sight '+range.toFixed(1)+' · '+(k.change>.025?'Warming':k.change<-.025?'Cooling':'Steady temperature')+'.'
 }
 function show(){
  profile();glide()
  const c=p.cells.includes(selected)?selected:p.cells[0]
  $('live64').hidden=!c?.hydro
  if(!c?.hydro)return
  $('state64').textContent='Fish '+c.id+' · '+describe(p,c)
  $('follow64').onclick=()=>{
   $('languageLab').close();selected=c
   document.querySelector('[data-mode="inspect"]').click();select(c)
  }
 }
 function start(tab){
  $('level64').oninput=$('day64').oninput=$('cloud64').oninput=profile
  $('glide64').oninput=glide
  $('pleasure64').onclick=()=>{tab('joy63');$('joy63').scrollIntoView({block:'start'})}
  $('spawn64').onclick=()=>{
   $('languageLab').close();$('reset').click()
   $('regime').value='column';$('system21').value='combined'
   $('regime').dispatchEvent(new Event('change'))
   $('physics64').value='water';options38();$('physics64').focus()
  }
 }
 return {show,start,describe}
})()
