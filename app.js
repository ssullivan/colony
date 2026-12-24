'use strict'
const $=id=>document.getElementById(id),ctx=$('water').getContext('2d')
const key='colony.pond.v1', names=['Speed','Sight','Agility']
let p,selected,paused=false,speed=1,previous=0,remainder=0,lastUI=0,lastSave=0
try{p=JSON.parse(localStorage.getItem(key))}catch{}
if(!p)p=pond('delta')
paused=!!p.paused
speed=p.speed||1
function save(){
 p.paused=paused;p.speed=speed
 try{
  localStorage.setItem(key,JSON.stringify(p))
  $('status').textContent='Saved on this device'
 }catch{$('status').textContent='Storage unavailable'}
}
function sync(){
 $('seed').textContent=p.seed
 $('supply').value=p.supply
 $('rate').textContent=p.supply+'%'
 $('play').textContent=paused?'▶  Run':'Ⅱ  Pause'
 $('play').disabled=!p.cells.length
 if(!p.cells.length)$('play').textContent='Extinct'
}
const bg=document.createElement('canvas')
bg.width=W;bg.height=H
const b=bg.getContext('2d'),light=b.createRadialGradient(360,245,20,400,280,640)
light.addColorStop(0,'#174948')
light.addColorStop(1,'#061d23')
b.fillStyle=light;b.fillRect(0,0,W,H)
const dust={state:791}
for(let j=0;j<4800;j++){
 b.fillStyle=j%4?'#adf3df16':'#001b2340'
 b.beginPath();b.arc(random(dust)*W,random(dust)*H,random(dust)*1.6,0,TAU);b.fill()
}
for(let j=0;j<18;j++){
 const x=random(dust)*W,y=random(dust)*H
 b.strokeStyle='#92e0ca0b'
 for(let r=12;r<110;r+=14){
  b.beginPath();b.ellipse(x,y,r,r*.74,j,0,TAU);b.stroke()
 }
}
function swimmer(c){
 const [s,v,a]=c.g
 const color='hsl('+(170+150*s-135*v-92*a)+' 83% 76%)'
 const wave=Math.sin(p.t*.52+c.id)
 ctx.save()
 ctx.translate(c.x,c.y)
 if(c.id===selected){
  ctx.strokeStyle='#ffffff70';ctx.lineWidth=1
  ctx.beginPath();ctx.arc(0,0,32+128*v,0,TAU);ctx.stroke()
  ctx.strokeStyle='white';ctx.beginPath();ctx.arc(0,0,20,0,TAU);ctx.stroke()
 }
 ctx.rotate(c.a)
 ctx.globalAlpha=.55+.45*Math.min(1,c.e/45)
 ctx.fillStyle=ctx.strokeStyle=color
 ctx.lineWidth=2
 ctx.beginPath();ctx.moveTo(-6,0)
 ctx.bezierCurveTo(-14,wave*9,-18,-wave*10,-18-14*s,wave*6);ctx.stroke()
 for(const side of [-1,1]){
  ctx.beginPath();ctx.moveTo(5,side*3);ctx.lineTo(11+v*9,side*(5+v*5))
  ctx.lineWidth=1;ctx.stroke()
  ctx.beginPath();ctx.moveTo(3,0)
  ctx.quadraticCurveTo(-5,side*(10+a*12),-11,side*(6+wave*2))
  ctx.lineTo(-6,0);ctx.fill()
 }
 ctx.beginPath();ctx.ellipse(0,0,11,6.5,0,0,TAU);ctx.fill()
 ctx.fillStyle='#123235'
 for(const y of [-2.6,2.6]){
  ctx.beginPath();ctx.arc(6,y,1.55,0,TAU);ctx.fill()
 }
 ctx.fillStyle='#ffffffa8'
 ctx.beginPath();ctx.ellipse(-2,0,4,3,0,0,TAU);ctx.fill()
 ctx.restore()
}
function render(){
 ctx.drawImage(bg,0,0)
 for(const f of p.food){
  ctx.fillStyle='#caf76523';ctx.beginPath();ctx.arc(f.x,f.y,8,0,TAU);ctx.fill()
  ctx.fillStyle='#dbff89';ctx.beginPath();ctx.arc(f.x,f.y,3.4,0,TAU);ctx.fill()
 }
 p.cells.forEach(swimmer)
}
function chart(){
 const g=$('chart').getContext('2d'),data=p.history
 const peak=Math.max(80,...data.map(d=>d.n),p.cells.length)
 g.clearRect(0,0,660,184)
 g.strokeStyle='#d5dbce';g.lineWidth=1
 for(let y=12;y<=172;y+=40){g.beginPath();g.moveTo(0,y);g.lineTo(660,y);g.stroke()}
 const x=t=>6+648*(t-data[0].t)/Math.max(1000,p.t-data[0].t)
 const y=n=>172-160*n/peak
 const end=x(p.t),height=y(p.cells.length)
 g.beginPath()
 for(const d of data)g.lineTo(x(d.t),y(d.n))
 g.lineTo(end,height);g.strokeStyle='#236750';g.lineWidth=4;g.stroke()
 g.lineTo(end,172);g.lineTo(6,172);g.fillStyle='#6fbb8936';g.fill()
 g.beginPath();g.arc(end,height,6,0,TAU);g.fillStyle='#236750';g.fill()
 $('span').textContent=Math.floor((p.t-data[0].t)/100)+' days'
}
names.forEach((name,i)=>{
 const color=['#368d78','#d7894c','#7776a8'][i]
 $('traits').insertAdjacentHTML('beforeend','<div class="row">'+name+'<output id="val'+i+'"></output></div><div class="track"><div id="bar'+i+'" style="--color:'+color+'"></div><em id="mark'+i+'"></em></div>')
})
const percent=n=>Math.round(n*100)+'%'
function update(){
 $('day').textContent='Day '+Math.floor(p.t/100)
 $('alive').textContent=p.cells.length
 $('generation').textContent=p.cells.length?Math.max(...p.cells.map(c=>c.gen)):'—'
 $('families').textContent=new Set(p.cells.map(c=>c.family)).size
 names.forEach((_,i)=>{
  const mean=p.cells.reduce((sum,c)=>sum+c.g[i],0)/(p.cells.length||1)
  $('val'+i).textContent=p.cells.length?percent(mean):'—'
  $('bar'+i).style.width=percent(mean)
  $('mark'+i).style.left=percent(p.start.g[i])
 })
 chart()
 $('inspect').hidden=!selected
 $('hint').hidden=!!selected
 const c=p.cells.find(c=>c.id===selected)
 $('details').innerText=c?'#'+c.id+' · Family '+(c.family+1)+' · Gen '+c.gen+'\nEnergy '+Math.ceil(c.e)+' · Age '+(c.age/100).toFixed(1)+' days\n'+names.map((name,i)=>name+' '+percent(c.g[i])).join('  '):'Swimmer #'+selected+' has died.'
 if(!p.cells.length){
  $('hint').textContent='Extinct · Restart to begin again'
  sync()
 }else $('hint').textContent='Tap to feed or inspect'
}
$('water').onclick=e=>{
 const box=e.target.getBoundingClientRect()
 const x=(e.clientX-box.left)*W/box.width,y=(e.clientY-box.top)*H/box.height
 let best=24**2
 selected=null
 for(const c of p.cells){
  const d=(x-c.x)**2+(y-c.y)**2
  if(d<best){selected=c.id;best=d}
 }
 if(!selected&&p.cells.length){
  for(let j=0;j<8;j++){
   const a=random(p)*TAU,r=random(p)*35
   p.food.push({x:(x+Math.cos(a)*r+W)%W,y:(y+Math.sin(a)*r+H)%H})
  }
  if(p.food.length>300)p.food.splice(0,p.food.length-300)
 }
 update();render()
}
$('close').onclick=()=>{selected=null;update();render()}
$('play').onclick=()=>{paused=!paused;sync();save()}
for(const button of $('speeds').children){
 button.setAttribute("aria-pressed",parseInt(button.textContent)===speed)
 button.onclick=()=>{
  speed=parseInt(button.textContent)
  save()
  for(const other of $('speeds').children)other.setAttribute('aria-pressed',other===button)
 }
}
$('supply').oninput=e=>{p.supply=+e.target.value;sync()}
$('help').onclick=()=>$('guide').showModal()
$('reset').onclick=()=>{
 $('newseed').value=p.seed
 $('restart').showModal()
}
$('shuffle').onclick=()=>$('newseed').value=Math.random().toString(36).slice(2,9)
$('cancel').onclick=()=>$('restart').close()
$('newpond').onsubmit=e=>{
 e.preventDefault()
 p=pond($('newseed').value.trim())
 selected=null;paused=false;remainder=0
 $('restart').close()
 sync();render();update();save()
}
function loop(now){
 const dt=Math.min(200,now-previous)
 previous=now
 if(!paused&&p.cells.length&&!document.hidden&&!document.querySelector('dialog[open]')){
  remainder+=dt*speed
  if(remainder>=50){
   while(remainder>=50){step(p);remainder-=50}
   render()
   if(now-lastUI>=150||!p.cells.length){update();lastUI=now}
   if(now-lastSave>5000||!p.cells.length){save();lastSave=now}
  }
 }
 requestAnimationFrame(loop)
}
document.addEventListener('visibilitychange',()=>{
 previous=performance.now()
 if(document.hidden)save()
})
window.addEventListener('pagehide',save)
sync();render();update();save();requestAnimationFrame(loop)
