'use strict'

// Diagrams read the current state without stepping the simulation or using its RNG.
const positive='#147765', negative='#bb5829'
function drawNetwork(canvas,c,action){
 const g=canvas.getContext('2d')
 g.clearRect(0,0,720,672)
 const labels=INPUTS.slice()
 if(p.predation){
  if(c.hunter){labels[0]='Prey L';labels[2]='Prey R'}
  labels[3]='Hunt L';labels[4]='Hunt R'
 }
 const columns=[action.inputs,action.hidden,[...(action.base||[action.turn,action.thrust]),...action.emit.slice(0,3)]]
 const x=[154,360,558], spacing=[55,125,125]
 function y(col,i){return 336+(i-(columns[col].length-1)/2)*spacing[col]}
 function edges(col,offset){
  for(let i=0;i<columns[col+1].length;i++){
   for(let j=0;j<columns[col].length;j++){
    const contribution=columns[col][j]*c.brain[offset++]
    const strength=Math.min(1,Math.abs(contribution))
    g.strokeStyle=contribution<0?negative:positive
    g.globalAlpha=.1+.88*strength
    g.lineWidth=1.5+5*strength
    g.beginPath()
    g.moveTo(x[col],y(col,j))
    g.lineTo(x[col+1],y(col+1,i))
    g.stroke()
   }
   offset++ // Bias has no incoming edge.
  }
 }
 edges(0,0)
 edges(1,MOTOR_OFFSET)
 g.globalAlpha=1
 columns.forEach((values,col)=>values.forEach((value,i)=>{
  const cx=x[col], cy=y(col,i)
  g.beginPath();g.arc(cx,cy,19,0,TAU)
  g.fillStyle='#f7f6ef';g.fill()
  g.strokeStyle='#8ca99c';g.lineWidth=2;g.stroke()
  g.beginPath();g.arc(cx,cy,16*Math.sqrt(Math.abs(value)),0,TAU)
  g.fillStyle=value<0?negative:positive;g.fill()
  if(col===1)return
  g.font='28px Arial'
  g.fillStyle='#193e36'
  g.textAlign=col===0?'right':'left'
  g.fillText(col===0?labels[i]:OUTPUTS[i],cx+(col===0?-34:34),cy+9)
 }))
 canvas.setAttribute('aria-label',labels.map((name,i)=>name+' '+percent(action.inputs[i])).join(', '))
}

function drawTrend(p){
 const g=$('trend').getContext('2d')
 const data=p.history.filter(d=>d.success!=null&&(!p.brainStart||d.t>p.brainStart))
 const start=data[0]?.t??p.brainStart??p.neuralStart
 const end=p.t
 const x=t=>10+700*(t-start)/Math.max(1000,end-start)
 const y=s=>159-148*s
 g.clearRect(0,0,720,170)
 for(const level of [0,.5,1]){
  g.strokeStyle='#c9d5c8';g.lineWidth=2
  g.beginPath();g.moveTo(0,y(level));g.lineTo(720,y(level));g.stroke()
 }
 if(p.baseline!=null){
  g.strokeStyle='#8f6d49';g.lineWidth=3;g.setLineDash([9,9])
  g.beginPath();g.moveTo(0,y(p.baseline));g.lineTo(720,y(p.baseline));g.stroke()
  g.setLineDash([])
 }
 const rate=successRate(p.cells)
 if(rate!=null)data.push({t:end,success:rate})
 g.strokeStyle=positive;g.lineWidth=5;g.lineJoin='round'
 g.beginPath()
 for(const d of data)g.lineTo(x(d.t),y(d.success))
 g.stroke()
 if(rate!=null){
  g.fillStyle=positive
  g.beginPath();g.arc(x(end),y(rate),8,0,TAU);g.fill()
 }
 $('duration').textContent=Math.floor((end-start)/100)+' days'
 $('baseline').textContent=p.baseline==null?'':'Initial '+percent(p.baseline)
 $('success').textContent=rate==null?'—':percent(rate)
}

function drawPaths(id,specimen,paths,scale){
 const g=$(id).getContext('2d')
 g.clearRect(0,0,440,440)
 $(id+'Name').textContent=(id==='origin'?'Ancestor':'Swimmer')+' #'+specimen.id
 $(id+'Score').textContent=specimen.score+' / 12'
 g.save()
 g.translate(220,220)
 g.beginPath();g.arc(0,0,56*scale,0,TAU)
 g.strokeStyle='#c7d0bf';g.lineWidth=2;g.stroke()
 for(const path of paths){
  g.strokeStyle=path.hit?positive:negative
  g.lineWidth=3;g.globalAlpha=.68
  g.beginPath()
  for(const [x,y] of path.points)g.lineTo(x*scale,y*scale)
  g.stroke()
 }
 g.globalAlpha=1
 for(const path of paths){
  const x=path.x*scale,y=path.y*scale
  g.beginPath();g.arc(x,y,8,0,TAU)
  g.fillStyle=path.hit?positive:'#ecefe4';g.fill()
  g.strokeStyle=path.hit?positive:negative;g.stroke()
 }
 g.beginPath();g.moveTo(13,0);g.lineTo(-9,-9);g.lineTo(-9,9);g.closePath()
 g.fillStyle='#173531';g.fill()
 g.restore()
}

function pathScale(a,b){
 let radius=75
 for(const path of a.concat(b)){
  for(const [x,y] of path.points)radius=Math.max(radius,Math.abs(x),Math.abs(y))
 }
 return 202/radius
}

function compareBrains(p,c){
 const origin=p.origins[c.root]
 const a=[],b=[]
 trial(origin.brain,a,origin.deep)
 trial(c.brain,b,c.deep)
 const scale=pathScale(a,b)
 drawPaths('origin',origin,a,scale)
 drawPaths('sample',c,b,scale)
 const changes=c.brain.filter((w,i)=>w!==origin.brain[i]).length
 $('comparison').textContent=c.id===origin.id
  ? 'This is an original brain. Select a descendant to compare paths.'
  : changes+' of '+WEIGHTS+' classic weights differ.'+(c.deep?' Deep pathway · '+c.build.edges+' links · '+c.deep.edit:'')
}

// Use the recorded paths for replay. The pond stays untouched while the dialog is open.
function setupReplay(){
 const dialog=$('race')
 let paths,scale,target,frame,last
 function drawSide(id,path){
  const g=$(id+'Path').getContext('2d')
  const tick=+$('tick').value
  const points=path.points.slice(0,tick)
  const hit=path.hit&&points.length===path.points.length
  g.clearRect(0,0,440,440)
  g.save()
  g.translate(220,220)
  g.scale(scale,scale)
  g.strokeStyle='#c7d0bf';g.lineWidth=1
  g.beginPath();g.arc(0,0,56,0,TAU);g.stroke()
  g.fillStyle=hit?positive:'#c0de69'
  g.strokeStyle='#386151'
  g.beginPath();g.arc(path.x,path.y,5,0,TAU);g.fill();g.stroke()
  g.strokeStyle=hit?positive:'#b86434';g.lineWidth=1.8
  g.beginPath()
  for(const [x,y] of points)g.lineTo(x,y)
  g.stroke()
  const [x,y]=points.at(-1)
  const [px,py]=points.at(-2)||[0,0]
  g.translate(x,y)
  g.rotate(Math.atan2(y-py,x-px))
  g.fillStyle='#153c34'
  g.beginPath();g.moveTo(6,0);g.lineTo(-5,-4);g.lineTo(-3,0);g.lineTo(-5,4);g.closePath();g.fill()
  g.restore()
  $(id+'Hit').textContent=hit?'Hit · tick '+points.length:tick===60?'Missed':'Swimming'
 }
 function paint(){
  drawSide('left',paths[0][target])
  drawSide('right',paths[1][target])
  $('time').textContent=$('tick').value+' / 60'
 }
 function stop(){
  cancelAnimationFrame(frame)
  frame=null
  $('animate').textContent=$('tick').value==='60'?'Replay':'Play'
 }
 function advance(now){
  const count=Math.floor((now-last)/55)
  if(count>0){
   last+=count*55
   $('tick').value=+$('tick').value+count
   paint()
  }
  if($('tick').value==='60')stop()
  else frame=requestAnimationFrame(advance)
 }
 function play(){
  stop()
  if($('tick').value==='60')$('tick').value=1
  last=performance.now()
  $('animate').textContent='Pause'
  paint()
  frame=requestAnimationFrame(advance)
 }
 function show(index){
  target=(index+12)%12
  $('bearing').textContent='Target '+(target+1)+' of 12'
  $('tick').value=1
  play()
 }
 $('animate').onclick=()=>frame?stop():play()
 $('tick').oninput=()=>{stop();paint()}
 $('prior').onclick=()=>show(target-1)
 $('after').onclick=()=>show(target+1)
 dialog.onclose=stop
 $('replay').onclick=()=>{
  const origin=p.origins[compared.root]
  $('leftName').textContent='Ancestor #'+origin.id
  $('rightName').textContent='Swimmer #'+compared.id
  paths=[[],[]]
  trial(origin.brain,paths[0],origin.deep)
  trial(compared.brain,paths[1],compared.deep)
  scale=pathScale(paths[0],paths[1])
  const different=paths[0].findIndex((path,i)=>path.hit!==paths[1][i].hit)
  dialog.showModal()
  show(different<0?0:different)
 }
}
