'use strict'
// One detached basin. The lab never advances the main world or changes
// its random streams. The only live modification is an explicit opt-in.
const LiquidView=(()=>{
 let pool,last,raf,paused,start,depth,pointer,probe
 const canvas=()=>$('currents82')
 const sample=(x,y)=>Liquid.sample(pool,{x,y,z:depth})
 function stir(x,y,dx,dy){
  const v=pool.liquid.v,dist=Math.hypot(dx,dy)
  if(!dist)return
  const force=Math.min(1.25,dist/26)/dist
  for(const k of [0,1])Liquid.component(v[k],k,x,y,depth,force*(k?dy:dx))
  probe={x,y}
 }
 function settle(){
  const s=pool.liquid
  s.residual=Liquid.project(s.v,Liquid.grid(pool),20)
  draw()
 }
 function swirl(){
  for(let j=0;j<24;j++){
   const a=j*Math.PI/12,u=Math.cos(a),v=Math.sin(a)
   stir(W*.5+85*u,360+85*v,-28*v,28*u)
  }
  settle()
 }
 function draw(){
  const screen=canvas(),g=screen.getContext('2d'),scale=screen.width/W
  g.setTransform(scale,0,0,scale,0,0)
  const sea=g.createLinearGradient(0,0,W,720)
  sea.addColorStop(0,'#06475a');sea.addColorStop(.52,'#062b41');sea.addColorStop(1,'#062132')
  g.fillStyle=sea;g.fillRect(0,0,W,720)
  let seed=219
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  g.lineCap='round'
  // Short streamlines are rebuilt from the current depth slice. The
  // travelling highlights visualize direction without replaying history.
  for(let i=0;i<1050;i++){
   let x=random()*W,y=random()*720
   const u=sample(x,y),speed=Math.hypot(u.x,u.y)
   if(speed<.015)continue
   const offset=(pool.t+random()*90)%90-45
   x+=u.x*offset;y+=u.y*offset
   const color=u.z<0?'111,255,205':'134,188,255'
   const a=Math.min(.8,.11+.72*speed+.45*Math.abs(u.z))
   g.strokeStyle='rgba('+color+','+a+')';g.lineWidth=1.9
   g.beginPath();g.moveTo(x,y)
   for(let k=0;k<4;k++){
    const q=sample(x,y)
    x+=q.x*18;y+=q.y*18;g.lineTo(x,y)
   }
   g.stroke();g.fillStyle='rgba('+color+','+Math.min(1,a+.25)+')'
   g.beginPath();g.arc(x,y,2.5,0,Math.PI*2);g.fill()
  }
  g.fillStyle='#071b27';g.lineWidth=2;g.strokeStyle='#427282'
  function rock(x,y,a,b){
   if(a<=0||b<=0)return
   g.beginPath();g.ellipse(x,y,a,b,0,0,Math.PI*2);g.fill();g.stroke()
  }
  if(depth>=120)for(const [x,y,r] of Habitat.rocks)rock(x,y,r,r)
  for(const [x,y,z,a,b,h] of pool.ledges?.relief?.forms||[]){
   const size=Math.sqrt(Math.max(0,1-((z-depth)/h)**2))
   rock(x,y,a*size,b*size)
  }
  for(const wall of pool.ledges?.walls||[])for(const [x,X,y,Y,z,Z] of wall.boxes)if(depth>=z&&depth<=Z){
   g.fillRect(x,y,X-x,Y-y);g.strokeRect(x,y,X-x,Y-y)
  }
  let n=0
  for(const c of pool.cells){
   if(Math.abs(c.z-depth)>15)continue
   n++
   g.save();g.translate(c.x,c.y);g.rotate(c.a)
   g.fillStyle=c.hunter?'#ffad81':'#ffe7a6'
   g.beginPath();g.ellipse(0,0,c.hunter?19:15,7,0,0,2*Math.PI);g.fill()
   g.beginPath();g.moveTo(-9,0);g.lineTo(-23,-8);g.lineTo(-23,8);g.fill()
   g.fillStyle='#15313c';g.beginPath();g.arc(8,-1,2.3,0,2*Math.PI);g.fill();g.restore()
  }
  if(probe){
   g.strokeStyle='#fff1b7';g.beginPath();g.arc(probe.x,probe.y,14,0,Math.PI*2);g.stroke()
  }
  const {x,y}=probe||{x:W/2,y:360},u=sample(x,y)
  $('depthLabel82').textContent=depth+' m'
  $('clock82').textContent='Stroke '+(pool.t-start)
  $('reading82').textContent=(probe?'At the ring':'At center')+' · '+Math.hypot(u.x,u.y,u.z).toFixed(2)+
   ' units per stroke · '+n+' fish in this slice.'
 }
 function animate(now){
  if(!$('languageLab').open||$('water82').hidden)return
  if(!paused&&now-last>49&&!document.hidden){
   last=now
   if(pool.hydro&&pool.basin)step(pool)
   else {pool.t++;Liquid.tick(pool)}
   draw()
  }
  raf=requestAnimationFrame(animate)
 }
 function reset(){
  pool=structuredClone(p)
  pool.currents=true
  if(!pool.liquid)Liquid.initialize(pool)
  if(!pool.hydro||!pool.basin)pool.cells=[]
  start=pool.t;probe=pointer=null
  $('basin82').textContent=(p.basin?.name||'Water')+' · Copy'
  $('wakes82').checked=pool.liquid.wakes
  $('wakes82').disabled=!pool.cells.length
  $('use82').hidden=!p.hydro||!strait||!p.currents
  $('use82').textContent=p.liquid?'Use lighter currents in my sea':'Use 3D currents in my sea'
  $('setting82').textContent=(!p.currents?'Currents are off in your sea. ':p.liquid?'3D currents are on. ':'')+
   'Drag across the water or add a swirl. Only the copy changes.'
  draw()
 }
 function show(){
  cancelAnimationFrame(raf)
  paused=matchMedia('(prefers-reduced-motion: reduce)').matches
  const status=()=>{$('pause82').textContent=paused?'Play':'Pause'}
  status()
  const screen=canvas(),pos=e=>{
   const rect=screen.getBoundingClientRect()
   return {x:(e.clientX-rect.left)*W/rect.width,y:(e.clientY-rect.top)*720/rect.height}
  }
  screen.onpointerdown=e=>{screen.setPointerCapture(e.pointerId);probe=pointer=pos(e);draw()}
  screen.onpointermove=e=>{
   if(!pointer||!screen.hasPointerCapture(e.pointerId))return
   const {x,y}=pos(e)
   if(Math.hypot(x-pointer.x,y-pointer.y)<5)return
   stir(x,y,x-pointer.x,y-pointer.y);pointer={x,y};settle()
  }
  screen.onpointerup=screen.onpointercancel=()=>{pointer=null}
  $('depth82').oninput=()=>{depth=+$('depth82').value;draw()}
  $('pause82').onclick=()=>{paused=!paused;status()}
  $('wakes82').onchange=()=>{pool.liquid.wakes=$('wakes82').checked;pool.liquid.kicks.length=0}
  $('swirl82').onclick=swirl
  $('reset82').onclick=reset
  $('use82').onclick=()=>{
   if(p.liquid){
    for(const basin of strait.basins)delete basin.liquid
   }else Liquid.enable(strait)
   sync();save();reset()
  }
  // Open on a populated layer, even if the school is close to the surface.
  const levels=p.cells.map(c=>Math.round(c.z)).filter(Number.isFinite)
  if(levels.length){
   const count=z=>levels.filter(h=>Math.abs(h-z)<=15).length
   $('depth82').value=levels.reduce((a,b)=>count(b)>count(a)?b:a)
  }
  depth=+$('depth82').value;last=0;reset();raf=requestAnimationFrame(animate)
 }
 return {show}
})()
