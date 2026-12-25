'use strict'
const CellView=(()=>{
 const $=id=>document.getElementById(id)
 const C=PlaceCells
 function draw(canvas,m,pressure,move,demo){
  const g=canvas.getContext('2d'),w=m?.w,W=canvas.width,H=canvas.height
  const bg=g.createLinearGradient(0,0,W,H)
  bg.addColorStop(0,'#082f3b');bg.addColorStop(1,'#041723')
  g.fillStyle=bg;g.fillRect(0,0,W,H)
  if(!w?.input.length)return
  const s=C.encode(m.x,m.y,180*pressure/(2-pressure)),u=Math.cos(m.yaw),v=Math.sin(m.yaw)
  const points=w.input.map(a=>{
   const [x,y,z]=C.offset(s,a)
   return [x*u+y*v,y*u-x*v,z]
  })
  const size=Math.max(36,...points.map(([x,y])=>Math.max(Math.abs(x),Math.abs(y))))
  const scale=demo?4:.42*W/size,X=demo?305:W/2,Y=demo?H-96:H/2
  const point=([x,y])=>[x*scale+X,y*scale+Y]
  g.strokeStyle='#23505b';g.lineWidth=1
  for(let r=48;r<2*W;r+=84){
   g.beginPath();g.arc(X,Y,r,0,Math.PI*2);g.stroke()
  }
  g.lineCap='round'
  function line(a,b,color,width){
   g.strokeStyle=color;g.lineWidth=width;g.beginPath();g.moveTo(...a);g.lineTo(...b);g.stroke()
  }
  function dot([x,y],r,color){
   g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()
  }
  const value=C.spread(w)
  let links=0,closed=0
  for(const [i,row] of w.link.entries())for(const j in row)if(i<+j){
   links++
   const shut=row[j]<0
   if(shut)closed++
   const strength=Math.max(value[i],value[j])
   line(point(points[i]),point(points[j]),shut?'#ff8b73':strength>.05?'#69d0ba':'#507e93',shut?9:4)
  }
  for(const [i,q] of points.entries()){
   const o=point(q),meal=w.food[i]>.145
   const col=meal?'#ffda87':w.air[i]>.145?'#81bdff':'#94f6db'
   g.globalAlpha=demo?1:Math.max(.35,1-Math.abs(q[2])/80)
   if(meal)dot(o,29,'#ffcf6738')
   dot(o,meal?17:demo?12:8,'#082736');dot(o,meal?12:demo?8:5,col)
  }
  g.globalAlpha=1
  if(demo){
   g.font='bold 23px system-ui';g.textAlign='center'
   g.fillStyle='#ffce82';g.fillText('MEAL',point(points[w.food.findIndex(q=>q>.145)])[0],Y+52)
   g.fillStyle='#ff9277';g.fillText('WALL',X+15*scale,Y+67)
   line([X+15*scale,Y-38],[X+15*scale,Y+34],'#ff9277',8)
   g.fillStyle='#9fcecd';g.fillText('OTHER WAY',W/2,46)
  }
  if(move){
   const a=Math.atan2(move.side,move.front)
   g.save();g.translate(X,Y);g.rotate(a)
   line([0,0],[110,0],'#fff5bf',8)
   line([110,0],[88,-16],'#fff5bf',8);line([110,0],[88,16],'#fff5bf',8)
   g.restore()
  }
  dot([X,Y],25,'#69ffe039');dot([X,Y],16,'#092a32');dot([X,Y],11,'white')
  return w.input.length+' learned place cells · '+links+' connections · '+closed+' inhibited'
 }
 function start(){
  const lesson=PlaceLesson.teach()
  function choose(mode){
   const {twin,move}=PlaceLesson.probe(lesson,mode)
   for(const b of $('probes83').children)b.setAttribute('aria-pressed',b.value===mode)
   $('links83').textContent=draw($('synapse83'),twin,PlaceLesson.pressure,move,true)
   $('choice83').textContent=!move?'No route. The meal signal remains, but it cannot travel between cells.':
    move.front<0?'Back away. The meal signal reaches the fish along the longer path.':
    'Forward. Restoring the connection makes the blocked shortcut attractive again.'
  }
  for(const b of $('probes83').children)b.onclick=()=>choose(b.value)
  choose('normal')
 }
 function live(c,a){
  const m=c.places.cells
  $('test24').hidden=true
  $('records24').replaceChildren()
  const stats=draw($('compass24'),m,c.body.pressure,a.detour,false)
  $('records24').textContent=stats||'No place cells recruited yet.'
  for(const q of m?.w.taste.filter(Boolean)||[]){
   const row=document.createElement('div')
   row.textContent='Meal · '+(q>0?'+':'')+q.toFixed(2)
   row.style.color=q>0?'#b6edb5':'#ffac94'
   $('records24').append(row)
  }
  $('decision24').textContent='White marks the swimmer, facing right. Gold marks learned meals and blue marks breathing relief. Fainter cells lie at other depths. '+
   (a.detour?'The arrow shows the next detour target.':'No detour is steering this stroke.')
 }
 return {start,live}
})()
