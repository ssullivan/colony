'use strict'

// Only the swimming bodies and suspended particles need repainting.
const GymWater=(()=>{
 const tau=2*Math.PI,W=860,H=500
 const colors={writer:'#ffb078',reader:'#88f9da',hunter:'#ff8976',prey:'#bcdeff',A:'#ffce79',B:'#aabbff'}
 const water=document.createElement('canvas')
 water.width=W;water.height=H
 let x=water.getContext('2d'),bits=733
 const rand=()=>((bits=Math.imul(bits,1664525)+1013904223>>>0)/4294967296)
 function oval(cx,cy,w,h,color,angle=0){
  x.beginPath();x.ellipse(cx,cy,w,h,angle,0,tau);x.fillStyle=color;x.fill()
 }
 function glow(cx,cy,r,color){
  const g=x.createRadialGradient(cx,cy,0,cx,cy,r)
  g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00')
  oval(cx,cy,r,r,g)
 }
 function path(data,fill,stroke,width=1){
  const p=new Path2D(data)
  if(fill){x.fillStyle=fill;x.fill(p)}
  if(stroke){x.strokeStyle=stroke;x.lineWidth=width;x.stroke(p)}
 }
 function reef(cx,cy,r){
  oval(cx+8,cy+14,r*1.3,r,'#061d2f80')
  const g=x.createRadialGradient(cx-r*.35,cy-r*.52,2,cx,cy,r)
  g.addColorStop(0,'#35636a');g.addColorStop(.65,'#194658');g.addColorStop(1,'#0b293c')
  oval(cx,cy,r,r*.84,g)
  for(let i=0;i<17;i++){
   const a=rand()*tau,d=r*rand()*.77
   oval(cx+d*Math.cos(a),cy+d*Math.sin(a)*.72,rand()*3,rand()*2,'#86cdc12a')
  }
  for(let j=0;j<9;j++){
   x.save();x.translate(cx-r*.8+rand()*r*1.6,cy)
   x.rotate((cy<250?Math.PI:0)+(rand()-.5)*2)
   const l=14+rand()*57,w=2+rand()*8
   x.scale(w,l)
   path('M0 0 Q-1 -.4 .5 -1 Q1 -.65 0 0',rand()<.5?'#368a8280':'#49b19560')
   x.restore()
  }
 }
 function bed(){
  const g=x.createLinearGradient(0,0,200,H)
  g.addColorStop(0,'#145461');g.addColorStop(1,'#092438');x.fillStyle=g;x.fillRect(0,0,W,H)
  glow(406,240,392,'#369b9980');glow(201,13,297,'#4db69950')
  for(let i=0;i<135;i++){
   const px=rand()*1130
   path('M'+px+' 0 l-195 375 l'+(2+rand()*25)+' -25 L'+(px+rand()*54)+' 0','#a3fbe905')
  }
  for(let i=0;i<4000;i++)oval(rand()*W,rand()*H,rand()*1.5,rand(),'#b0ead922')
  for(let j=0;j<28;j++){
   const y=rand()*H,x0=rand()*W
   path('M'+x0+' '+y+'q70 -22 126 0t132 0','#00000000','#b7f3f212',1.4)
  }
  for(let i=0;i<46;i++){
   const px=rand()*W
   reef(px,(rand()<.5?0:H)+(rand()-.5)*(60+Math.abs(px-430)*.35),9+rand()*37)
  }
  for(let i=0;i<12;i++)reef(rand()<.5?0:W,rand()*H,8+rand()*24)
 }
 bed()
 const dust=Array.from({length:50},()=>[rand()*W,rand()*H,rand()*1.5+.35])
 function fish(pos,color,size,time){
  const [cx,cy,angle]=pos
  x.save();x.translate(cx,cy);x.rotate(angle);x.scale(size,size)
  const beat=Math.sin(time*.012+cy*.003)
  glow(-2,0,52,color+'47')
  oval(-4,9,35,10,'#061d2b78')
  for(const sign of [1,-1]){
   x.save();x.scale(1,sign);x.rotate(beat*.11)
   path('M9 5 Q8 20 -10 22 Q-7 11 0 6',color+'b8',color+'cc')
   path('M5 9 Q2 16 -8 20',null,'#cfffff80')
   x.restore()
  }
  const fin=beat*9
  path('M-20 0 Q-29 '+(fin-8)+' -43 '+(fin-14)+' Q-37 '+fin+' -43 '+(fin+14)+' Q-29 '+(fin+9)+' -20 0',color+'dd',color)
  const g=x.createLinearGradient(0,-13,0,13)
  g.addColorStop(0,'#eaffed');g.addColorStop(.28,color);g.addColorStop(.7,color);g.addColorStop(1,'#196d7b')
  path('M30 0 C22 -18 -2 -16 -24 '+(fin*.38-3)+' L-24 '+(fin*.38+3)+' C-2 16 22 18 30 0',g,'#dcffea88',.8)
  for(let i=0;i<4;i++)path('M'+(-16+i*7)+' -8 q-4 7 0 16',null,'#1d455945',2)
  path('M-21 0 Q-4 -3 10 0',null,'#ffffff99',2)
  for(const sign of [-1,1]){
   oval(17,sign*7,3.8,3.8,'#f9fff4')
   oval(18,sign*7,2.6,2.7,'#082438')
   oval(19,sign*7-1,.8,.8,'#fff')
  }
  x.restore()
 }
 function shell(x0,y0){
  x.save();x.translate(x0,y0)
  oval(1,5,12,8,'#0619298a')
  path('M-3 9 Q-16 -3 -7 -9 Q0 -14 7 -9 Q16 -3 3 9Z','#ffdbad','#fff5dd',1.6)
  for(const dx of [-7,-3,1,5,8])path('M0 8L'+dx+' -7',null,'#ba775caa',1.25)
  x.restore()
 }
 function draw(canvas,kind,frames,fraction,time){
  const scale=Math.min(1.6,window.devicePixelRatio||1)
  const w=Math.round(canvas.clientWidth*scale),h=Math.round(canvas.clientHeight*scale)
  if(!w||!h)return
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  x=canvas.getContext('2d');x.setTransform(w/W,0,0,h/H,0,0)
  x.drawImage(water,0,0)
  for(const [a,b,r] of dust)oval((a+time*.004*r)%W,b+6*Math.sin(a+time*.001),r,r,'#e9fff870')
  const t=fraction*(frames.length-1),i=Math.floor(t),f=frames[i],after=frames[i+1]||f
  function position(k){
   const a=f[k],b=after[k]||a
   return a.map((v,j)=>v+(b[j]-v)*(t-i))
  }
  const xy=([a,b,r])=>kind==='hunt'?[153+a*14,250+b*10,r]:[430+(a-609)*4.65,250+(b-160)*4.65,r]
  if(kind==='shell'){
   glow(430,250,141,'#edce8c42')
   for(let j=0;j<3;j++)oval(430,250,109-j*6,92-j*7,'#e3cc8612',-.5)
   for(const [j,o] of f.shells.entries()){
    const dest=after.shells?.[j]??o
    shell(...xy(o.map((v,k)=>v+(dest[k]-v)*(t-i))))
   }
  }
  if(kind==='memory'){
   if(f.flash){glow(430,152,170,f.flash+'cf');oval(430,152,17,17,f.flash)}
   if(f.foodSide){
    const x0=430+f.foodSide*213
    glow(x0,265,70,'#ffe780af')
    for(let i=0;i<6;i++)oval(x0+16*Math.cos(i*2),265+16*Math.sin(i*2),6,6,'#ffdd7f')
   }
  }
  if(kind==='calls'){
   const color=f.caller?colors.B:colors.A
   for(let j=0;j<3;j++){
    const k=(time/2000+j/3)%1
    x.beginPath();x.arc(430,250,32+k*229,0,tau);x.strokeStyle=color;x.globalAlpha=.65*(1-k);x.lineWidth=2;x.stroke();x.globalAlpha=1
   }
   fish([430,250,0],color,1.35,time)
  }
  for(const k of ['writer','reader','hunter','prey'])if(f[k]){
   const color=colors[k],pt=xy(position(k))
   x.beginPath()
   for(let j=Math.max(0,i-24);j<=i;j++)if(frames[j][k]){const p=xy(frames[j][k]);x.lineTo(p[0],p[1])}
   x.lineTo(pt[0],pt[1]);x.lineWidth=2;x.strokeStyle=color+'af';x.setLineDash([4,6]);x.stroke();x.setLineDash([])
   const size=k==='hunter'?1.7:k==='prey'?.84:k==='writer'?1.68:1.35
   fish(pt,color,size,time)
  }
  return f.stage
 }
 return {draw,colors}
})()
