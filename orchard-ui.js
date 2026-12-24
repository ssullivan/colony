'use strict'

// Pilot an isolated copy. Let the plants and the real movement integrator
// advance together without running a brain, feeding, or spending pond RNG.
const OrchardView=(()=>{
 const $=id=>document.getElementById(id)
 let original,tank,fish,wall,path
 const controls=['drive','pitch','yaw']
 const value=k=>+$(k+'36').value/100
 function labels(){
  for(const [i,k] of controls.entries()){
   const u=value(k)
   $(k+'Out36').textContent=u?Math.round(100*Math.abs(u))+'% '+(u>0?['ahead','down','right']:['back','up','left'])[i]:'Neutral'
  }
 }
 function draw(){
  const g=$('chart36').getContext('2d'),color=wall.band?'#f0a275':'#79cfb8'
  const grad=g.createLinearGradient(0,0,0,650)
  grad.addColorStop(0,'#14475a');grad.addColorStop(1,'#051625')
  g.fillStyle=grad;g.fillRect(0,0,1000,650)
  const X=o=>500+3.8*(o.x-wall.x)
  const dot=(x,y,r,c)=>{g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=c;g.fill()}
  for(const top of [false,true]){
   const mid=top?490:160,scale=top?1.38:3.8
   const Y=o=>mid+scale*(top?o.y-wall.y:o.z-wall.z)
   g.save()
   g.beginPath();g.rect(0,mid-160,1000,320);g.clip()
   g.fillStyle='#87c0cc23'
   for(let x=44;x<1000;x+=76)g.fillRect(x,mid-160,2,320)
   for(let y=mid-128;y<=mid+128;y+=64)g.fillRect(0,y,1000,2)
   for(const side of [-1,1]){
    const y=mid+side*scale*(top?Ledges.opening:Ledges.lip)
    g.fillStyle='#081e2c';g.fillRect(451,y,98,side*160)
    g.fillStyle=color;g.fillRect(451,y,98,side*7)
    for(let n=0;n<4;n++)g.fillRect(462+n*20,y+side*13,7,side*11)
   }
   for(const b of tank.orchard.beds){
    if(b.band!==wall.band)continue
    const x=X(b),y=Y(b),halo=g.createRadialGradient(x,y,0,x,y,132)
    halo.addColorStop(0,'rgba(255,188,73,'+b.scent*.82+')');halo.addColorStop(1,'rgba(255,170,68,0)')
    g.fillStyle=halo;g.fillRect(x-132,y-132,264,264)
    g.strokeStyle='#ce9075';g.lineWidth=4
    for(const k of [-1,0,1]){
     g.beginPath();g.moveTo(500+b.side*49,mid+(top?0:68))
     g.quadraticCurveTo(x-b.side*50,mid+(top?0:68),x,y+k*24);g.stroke()
    }
   }
   for(const bud of tank.food)if(tank.orchard.beds[bud.orchard].band===wall.band)dot(X(bud),Y(bud),10,'#ffda7e')
   g.beginPath()
   for(const o of path)g.lineTo(X(o),Y(o))
   g.lineWidth=4;g.strokeStyle='#c5fff2bb';g.stroke()
   g.save();g.translate(X(fish),Y(fish))
   const angle=top?Math.atan2(scale*Math.sin(fish.a),3.8*Math.cos(fish.a)):Math.atan2(Math.tan(fish.pitch),Math.cos(fish.a))
   g.rotate(angle)
   g.fillStyle='#86f2cb'
   g.beginPath();g.moveTo(-16,0);g.lineTo(-43,-17);g.lineTo(-39,0);g.lineTo(-43,17);g.fill()
   g.beginPath();g.ellipse(0,0,29,15,0,0,Math.PI*2);g.fill()
   dot(16,-4,5,'#093341');g.restore()
   g.fillStyle='#e7fffb';g.font='bold 33px system-ui'
   g.fillText(top?'From above':'From the side',26,mid-104)
   g.restore()
  }
  const yaw=Math.atan2(Math.sin(fish.a),Math.cos(fish.a))
  $('motion36').textContent='Tick +'+(tank.t-p.t)+' · '+fish.z.toFixed(1)+' m · Pitch '+Math.round(57.296*fish.pitch)+
   '° · Heading '+Math.round(57.296*yaw)+'° · '+fish.rim.bumps+' contact ticks'+(fish.voyage.passed?' · Crossed '+fish.voyage.passed+'×':'')
 }
 function step(reverse){
  if(reverse)for(const k of controls)$(k+'36').value=k==='drive'?-62:0
  labels()
  for(let j=0;j<10;j++){
   tank.t++;Orchards.tick(tank)
   const x=fish.x
   move(fish,{turn:value('yaw'),pitch:value('pitch'),thrust:value('drive'),dive:0},tank)
   Orchards.track(tank,fish,x)
   path.push({x:fish.x,y:fish.y,z:fish.z})
   if(Math.abs(fish.x-wall.x)>119||Math.abs(fish.y-wall.y)>104||Math.abs(fish.z-wall.z)>37){
    $('step36').disabled=$('back36').disabled=true
    break
   }
  }
  draw()
  if($('step36').disabled)$('motion36').textContent+=' · Edge of trial. Reset to swim again.'
 }
 function show(){
  if($('course36').hidden)return
  original=p.cells.find(o=>o.id===+$('fish36').value)
  if(!original)return
  wall=p.ledges.walls[+$('arch36').value]
  tank={t:p.t,supply:p.supply,column:true,currents:false,ledges:structuredClone(p.ledges),
   food:structuredClone(p.food.filter(f=>f.orchard!=null)),orchard:structuredClone(p.orchard),
   sea:{oxygen:p.sea.oxygen,demand:p.sea.oxygen.map(()=>0),respiration:0,
    nutrients:p.sea.nutrients.slice(),debris:p.sea.debris.slice()},physiology:{pumping:0,strain:0,ticks:0}}
  fish={id:original.id,g:original.g,diving:original.diving,hunter:original.hunter,
   x:wall.x-65,y:wall.y,z:wall.z,a:0,vz:0,e:85,air:1,body:{...original.body,vx:0,vy:0,pressure:Body.pressure(wall.z)}}
  Ledges.hatch(fish);Orchards.hatch(fish)
  path=[{x:fish.x,y:fish.y,z:fish.z}]
  const m=original.voyage
  $('record36').textContent='In the pond · '+m.buds+' buds eaten · '+m.passed+' crossings · '+m.returns+' returns · '+original.foraging.homing+' ticks steering from garden memory'
  for(const k of controls)$(k+'36').value=k==='drive'?75:0
  $('step36').disabled=$('back36').disabled=false
  labels();draw()
 }
 function refresh(){
  const ready=p.orchard&&p.cells.length
  $('course36').hidden=!ready;$('early36').hidden=!!ready
  $('add36').hidden=!p.column||!!p.orchard
  $('invite36').textContent=!p.column?'Start a water column to pilot a fish.':p.orchard?'Try the other basin for residents.':
   'Add the reef and gardens to both basins. This enables the full sparse layer, learned taste, local scent and arch recall. Your residents stay. The new garden memories start empty.'
  if(!ready)return
  const m=p.orchard
  $('stats36').textContent=p.basin.name+' · '+Orchards.names[m.mode]+' · '+m.passed+' crossings · '+m.returns+' returns, including '+m.roundTrips+' with two or more crossings'
  const menu=$('fish36')
  menu.replaceChildren()
  for(const c of p.cells.slice().sort((a,b)=>b.voyage.returns-a.voyage.returns||b.voyage.buds-a.voyage.buds||Number(a.hunter)-Number(b.hunter)))
   menu.add(new Option((c.hunter?'Hunter':'Grazer')+' #'+c.id,c.id))
  if(p.cells.includes(selected))menu.value=selected.id
  if(!$('garden36').hidden)show()
 }
 function start(refreshAll,tab){
  for(const k of controls)$(k+'36').oninput=labels
  $('arch36').onchange=$('fish36').onchange=$('again36').onclick=show
  $('step36').onclick=()=>step(false)
  $('back36').onclick=()=>step(true)
  $('track36').onclick=()=>PassageView.visit(strait.focus,original)
  $('auto36').onclick=()=>{tab('rim35');$('fish35').value=original.id;LedgeView.show()}
  $('add36').onclick=()=>{
   configureColumn('combined')
   for(const b of strait.basins){
    b.fly.mode='full';b.tasting.mode='learn';b.waters.mode='local';b.ledges.mode='recall'
   }
   sync();refreshAll();update();render();save()
  }
 }
 return {start,refresh,show}
})()
