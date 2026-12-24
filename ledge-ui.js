'use strict'

const LedgeView=(()=>{
 const $=id=>document.getElementById(id)
 const colors=['#ffce89','#85f5c0','#daaffa'],names=['Sight only','Recall','Swapped']
 let c,wall,trials,selectedPath=1
 function draw(){
  const g=$('path35').getContext('2d'),frame=+$('time35').value
  const x=d=>128+(d+90)*7.36,y=d=>20+3.15*d
  const grad=g.createLinearGradient(0,0,0,500)
  grad.addColorStop(0,'#155468');grad.addColorStop(1,'#051728')
  g.fillStyle=grad;g.fillRect(0,0,1080,500)
  g.font='32px Arial';g.textAlign='right'
  for(let d=20;d<=140;d+=30){
   g.fillStyle='#a7cbcf';g.fillText(d+' m',110,y(d)+10)
   g.fillStyle='#96cede26';g.fillRect(120,y(d),960,2)
  }
  const tone=wall.band?'#dd9460':'#6fc2ae'
  for(const [,,,,lo,hi] of wall.boxes.slice(0,2)){
   const left=x(-Ledges.half),width=Ledges.half*14.72
   g.fillStyle='#0e2531';g.fillRect(left,y(lo),width,y(hi)-y(lo))
   g.save()
   g.beginPath();g.rect(left,y(lo),width,y(hi)-y(lo));g.clip()
   for(let j=0;j<28;j++){
    g.beginPath()
    const v=y(lo)+j*28
    g.moveTo(left,v);g.lineTo(left+width,v+14);g.lineTo(left+width,v+39);g.lineTo(left,v+24)
    g.fillStyle=tone+(j%4?'55':'ce');g.fill()
   }
   g.restore()
   g.fillStyle=tone;g.fillRect(left,y(lo),width,5);g.fillRect(left,y(hi)-5,width,5)
  }
  for(const i of [0,1,2].filter(i=>i!==selectedPath).concat(selectedPath)){
   const r=trials[i],selected=i===selectedPath,k=Math.min(frame,r.path.length-1)
   g.save();g.globalAlpha=selected?1:.67
   g.strokeStyle=g.fillStyle=colors[i];g.lineWidth=selected?7:4
   if(!selected)g.setLineDash([10,7])
   g.beginPath()
   for(let j=0;j<=k;j++){
    const [u,v]=r.path[j]
    g.lineTo(x(u),y(v))
   }
   g.stroke()
   const [u,v,pitch]=r.path[k]
   g.translate(x(u),y(v));g.rotate(Math.atan2(3.15*Math.sin(pitch),7.36*Math.cos(pitch)))
   if(selected){
    g.beginPath();g.ellipse(0,0,23,12,0,0,2*Math.PI);g.fill()
    g.beginPath();g.moveTo(-15,0);g.lineTo(-34,-12);g.lineTo(-34,12);g.fill()
    g.fillStyle='#062134';g.beginPath();g.arc(11,-3,4,0,2*Math.PI);g.fill()
   }else{g.beginPath();g.arc(0,0,7,0,2*Math.PI);g.fill()}
   g.restore()
  }
  const r=trials[selectedPath],k=Math.min(frame,r.path.length-1)
  const [,,pitch,thrust,recalled]=r.path[k]
  $('frame35').textContent='Tick '+(k+1)+' / '+r.path.length
  $('detail35').textContent=names[selectedPath]+' · '+(thrust<0?'Reverse':'Forward')+' '+Math.round(100*Math.abs(thrust))+
   '% · Pitch '+Math.round(pitch*180/Math.PI)+'°'+(recalled?' · Using memory':'')+
   '. Whole run · '+r.bumps+' contact ticks and '+r.reverse+' ticks reversing.'
  for(const [i,b] of Array.from($('keys35').children).entries())b.setAttribute('aria-pressed',selectedPath===i)
 }
 function test(){
  const band=+$('arch35').value,depth=+$('depth35').value
  wall=p.ledges.walls[band]
  $('from35').textContent=depth+' m'
  trials=LedgeTrial.compare(p,c,p.ledges.walls,band,depth,true)
  $('keys35').replaceChildren()
  trials.forEach((r,i)=>{
   const el=document.createElement('button')
   el.style.setProperty('--line',colors[i])
   el.textContent=names[i]
   const result=document.createElement('b')
   result.textContent=r.done?r.steps+' ticks':'Miss'
   el.append(result);el.onclick=()=>{selectedPath=i;draw()}
   $('keys35').append(el)
  })
  draw()
 }
 function show(){
  if($('course35').hidden)return
  c=p.cells.find(o=>o.id===+$('fish35').value)
  if(!c)return
  const m=c.rim
  $('history35').textContent='In the pond, this swimmer has seen '+m.memory.filter(v=>v!=null).length+
   ' of 2 openings up close and used recall for '+m.recalls+' ticks. Try a separate training run below.'
  test()
 }
 function refresh(){
  const ready=p.ledges&&p.cells.length
  $('course35').hidden=!ready;$('early35').hidden=!!ready
  $('add35').hidden=!p.column||!!p.ledges
  $('invite35').textContent=!p.column?'Start a water column to try the arches.':p.ledges?'No residents here. Try the other basin.':
   'Add two rock arches per basin, pitch and reverse thrust, and habitat-dependent food coatings. Residents keep their memories. Any fish or food inside the new rock move to its surface.'
  if(!ready)return
  const menu=$('fish35')
  menu.replaceChildren()
  for(const o of p.cells.slice().sort((a,b)=>b.rim.recalls-a.rim.recalls||b.rim.looks-a.rim.looks||Number(a.hunter)-Number(b.hunter)))
   menu.add(new Option((o.hunter?'Hunter':'Grazer')+' #'+o.id,o.id))
  if(p.cells.includes(selected))menu.value=selected.id
  if(!$('rim35').hidden)show()
 }
 function start(refreshAll,tab){
  $('time35').oninput=draw
  $('depth35').oninput=test
  $('arch35').onchange=test
  $('fish35').onchange=show
  $('track35').onclick=()=>PassageView.visit(strait.focus,c)
  $('smell35').onclick=()=>{
   tab('mouth34')
   if(!c.hunter&&!$('live34').hidden){$('fish34').value=c.id;$('fish34').onchange()}
  }
  $('add35').onclick=()=>{
   configureColumn('combined')
   for(const basin of strait.basins){
    basin.fly.mode='full';basin.tasting.mode='learn';basin.waters.mode='local'
   }
   sync();refreshAll();update();render();save()
  }
 }
 return {start,refresh,show}
})()
