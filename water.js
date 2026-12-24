'use strict'

// All decorative randomness is separate from the simulation.
function landscape(){
 const canvas=document.createElement('canvas')
 canvas.width=W;canvas.height=H
 const g=canvas.getContext('2d'), seed={state:9127}
 function disc(x,y,r,color){
  g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,TAU);g.fill()
 }
 for(const [x,y,r] of world.rocks){
  disc(x+2,y+6,r+5,'#03191e88')
  disc(x,y,r+2,'#8fcfbd33')
 }
 for(const [x,y,r] of world.rocks){
  const shade=g.createRadialGradient(x-.35*r,y-.46*r,1,x,y,r)
  shade.addColorStop(0,'#426d69');shade.addColorStop(.76,'#274d50')
  shade.addColorStop(1,'#132d38')
  disc(x,y,r,shade)
  for(let j=0;j<4;j++){
   g.strokeStyle='#9bc6a62a';g.lineWidth=1.6
   g.beginPath()
   for(let k=0;k<64;k++){
    const a=k*TAU/64,d=r*(.9-j*.17+.035*Math.sin(a*5+x)+.03*Math.sin(a*3+y))
    g.lineTo(x+d*Math.cos(a)-j*1.5,y+d*Math.sin(a)-j*2)
   }
   g.closePath();g.stroke()
  }
  for(let j=0;j<95;j++){
   const a=random(seed)*TAU,d=Math.sqrt(random(seed))*(r-2)
   disc(x+d*Math.cos(a),y+d*Math.sin(a),random(seed)*1.7,j%2?'#c2e8b523':'#03151c38')
  }
  const a=random(seed)*TAU,hue=random(seed)<.55?'#d89676':'#95baa3'
  for(let j=0;j<9;j++){
   const px=x+.61*r*Math.cos(a)+random(seed)*16-8
   const py=y+.61*r*Math.sin(a)+random(seed)*16-8
   const radius=1+random(seed)*3
   disc(px,py,radius,hue);disc(px,py,radius*.68,'#1b3844')
  }
 }
 return canvas
}

function setupWater(){
 const reef=landscape()
 const {cols,rows,N,tiles,patches}=world
 const mist=document.createElement('canvas')
 mist.width=cols;mist.height=rows
 const g=mist.getContext('2d'), image=g.createImageData(cols,rows)
 const colors=[[56,218,255],[255,93,170],[255,184,65],[255,151,136],[152,221,255],[245,223,121]]
 function clouds(p,mode){
  for(let i=0;i<N;i++){
   let r=0,b=0,v=0
   for(let k=0;k<p.field.length/N;k++){
    if(mode!=='all'&&mode!==String(k))continue
    const f=Math.sqrt(p.field[i+k*N])
    r+=colors[k][0]*f;v+=colors[k][1]*f;b+=colors[k][2]*f
   }
   const j=i*4
   image.data[j]=r;image.data[j+1]=v;image.data[j+2]=b;image.data[j+3]=255
  }
  g.putImageData(image,0,0)
  ctx.save()
  ctx.globalCompositeOperation='screen';ctx.globalAlpha=mode==='all' ? .57 : .9
  ctx.drawImage(mist,0,0,W,H)
  ctx.restore()
 }
 function paint(p){
  const climate=world.climate(p)
  ctx.save()
  if(p.regions)paintBiomes(p)
  else patches.forEach(([x,y],i)=>{
   const active=i===(p.seasons?climate.patch:0)
   const bloom=ctx.createRadialGradient(x,y,0,x,y,85)
   bloom.addColorStop(0,active?'#a8d95542':'#99e3791f')
   bloom.addColorStop(1,'#99e37900')
   ctx.fillStyle=bloom;ctx.fillRect(x-85,y-85,170,170)
   ctx.strokeStyle=active?'#d6f79088':'#b5d38644'
   ctx.setLineDash([3,8]);ctx.lineDashOffset=-p.t*.15
   ctx.beginPath();ctx.arc(x,y,65,0,TAU);ctx.stroke()
  })
  ctx.setLineDash([])
  if(p.currents){
   ctx.strokeStyle='#a6edeb48';ctx.lineWidth=1.5
   ctx.beginPath()
   for(let i=0;i<160;i++){
    const x=(i*139+63)%W,y=(i*197+83)%H
    const {u,v}=tiles[world.index(x,y)]
    const t=(p.t+i*19)%110-55
    const X=x+t*u,Y=y+t*v
    ctx.moveTo(X-u*27,Y-v*27);ctx.lineTo(X,Y)
    ctx.lineTo(X-u*8-v*8,Y-v*8+u*8);ctx.moveTo(X,Y)
    ctx.lineTo(X-u*8+v*8,Y-v*8-u*8)
   }
   ctx.stroke()
  }
  ctx.restore()
  if(p.overlay!=='off'&&!p.column)clouds(p,p.overlay??'all')
  if(p.plumes&&p.overlay==='bloom'){
   for(let i=0;i<Sea.S;i++){
    const {x,y}=Sea.cells[i],rgb=Plumes.tint(p.plumes.field.map(v=>v[i+Sea.S])).map(v=>Math.round(255*v))
    const cloud=ctx.createRadialGradient(x,y,0,x,y,84)
    cloud.addColorStop(0,'rgba('+rgb+ ',.5)');cloud.addColorStop(1,'rgba('+rgb+',0)')
    ctx.fillStyle=cloud;ctx.fillRect(x-84,y-84,168,168)
   }
  }else if(p.column&&p.overlay!=='off'){
   // Collapse the vertical stack to one peak per channel before blending.
   const channels=p.language?6:3,projected=Array(N*channels).fill(0)
   for(let i=0;i<N;i++){
    const x=(i%cols+.5)*16,y=(Math.floor(i/cols)+.5)*16
    const base=column.voxel({x,y,z:0})
    for(let k=0;k<channels;k++){
     let peak=0
     for(let j=base;j<column.N;j+=column.N/8)peak=Math.max(peak,p.field[j+k*column.N])
     projected[i+k*N]=peak
    }
   }
   clouds({field:projected},p.overlay??'all')
  }
  if(p.predation){
   ctx.save()
   ctx.strokeStyle='#b5f5e69c';ctx.fillStyle='#90ffe015'
   for(const cave of world.caves){
    ctx.beginPath();ctx.arc(cave.x,cave.y,65,0,TAU);ctx.fill();ctx.stroke()
   }
   ctx.restore()
  }
  ctx.drawImage(reef,0,0)
 }
 return paint
}

function drawCaptures(p){
 const g=$('map').getContext('2d')
 g.save()
 g.scale(352/W,264/H)
 g.fillStyle='#123b3b'
 g.fillRect(0,0,W,H)
 function dot(x,y,r,color){
  g.fillStyle=color
  g.beginPath();g.arc(x,y,r,0,TAU);g.fill()
 }
 for(const cave of world.caves)dot(cave.x,cave.y,65,'#2b7b6b')
 for(const [x,y,r] of world.rocks)dot(x,y,r,'#62827c')
 const count=p.captures.length
 p.captures.forEach(({x,y},i)=>{
  g.globalAlpha=.25+.75*(i+1)/count
  dot(x,y,13,'#ff715c66')
  dot(x,y,8,'#ffa377')
 })
 g.restore()
 $('recent').textContent=count?'Last '+count+(count===1?' capture':' captures')+'. Brighter dots are newer.':'Capture locations will appear here.'
}

function drawClimate(p){
 const w=p.weather
 ctx.save()
 if(w){
  ctx.fillStyle='rgba(6,12,50,'+(.65*(1-w.light))+')'
  ctx.fillRect(0,0,W,H)
  if(w.flash||w.bloom){
   const [x,y]=world.patches[w.patch]
   const tint=w.flash?'#86fffb':'#dfff88'
   const halo=ctx.createRadialGradient(x,y,0,x,y,90)
   halo.addColorStop(0,tint+'6b');halo.addColorStop(1,tint+'00')
   ctx.fillStyle=halo;ctx.fillRect(x-90,y-90,180,180)
   ctx.lineWidth=2;ctx.strokeStyle=tint
   for(let i=0;i<3;i++){
    const r=(p.t*1.6+24*i)%72
    ctx.globalAlpha=1-r/72
    ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.stroke()
   }
   ctx.globalAlpha=1
  }
  ctx.globalAlpha=.5+.5*w.light
 }
 for(const f of p.food){
  const kind=w?.diet?f.kind:0
  const color=f.bud!=null?'#52ffbf':['#dbff89','#ffd078','#ff9ece'][kind]
  ctx.fillStyle=color+'28';ctx.beginPath();ctx.arc(f.x,f.y,8,0,TAU);ctx.fill()
  ctx.fillStyle=ctx.strokeStyle=color
  ctx.beginPath()
  if(f.bud!=null)ctx.ellipse(f.x,f.y,3,5,.65,0,TAU)
  else if(kind===1){
   ctx.moveTo(f.x,f.y-5);ctx.lineTo(f.x+4,f.y);ctx.lineTo(f.x,f.y+5);ctx.lineTo(f.x-4,f.y)
  }else ctx.arc(f.x,f.y,3.4,0,TAU)
  if(kind===2){ctx.lineWidth=2;ctx.stroke()}else ctx.fill()
 }
 ctx.restore()
}

function showWeather(p){
 const w=p.weather
 showBiomes(p)
 $('oldWorld').hidden=!!p.regions
 $('weather').hidden=!w
 $('menu').hidden=!!p.regions||!w?.diet
 if(!w)return
 $('light').textContent=(w.light<.45?'Night':w.light<.8?'Twilight':'Daylight')+' · Sight '+percent(w.light)
 const remaining=w.phase<100?100-w.phase:w.bloom?180-w.phase:400-w.phase
 $('tide').textContent=w.patch<0?changing.profiles[p.regime]:
  (w.flash?'Beacon · Bloom in ':w.bloom?'Bloom ends in ':w.phase<100?'Bloom in ':'Beacon in ')+(remaining/100).toFixed(2)+'d'
 $('expecting').textContent=p.cells.filter(c=>c.due).length+' gestating'
 if(p.regions)$('tide').textContent=p.regions.filter(r=>r.stock).length+' / 6 patches active'
 if(w.diet&&!p.regions)$('menu').innerHTML=w.values.map((v,i)=>'<span class="food'+i+'">'+['●','◆','○'][i]+' '+changing.foods[i]+' '+(v>0?'+':'')+v+'</span>').join('')+'<span>Flip in '+((500-p.t%500)/100).toFixed(1)+'d</span>'
}
