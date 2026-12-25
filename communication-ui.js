'use strict'

const ListeningView=(()=>{
 const $=id=>document.getElementById(id),C=Communication
 let readers=[]
 const titles=['Low sound','Mid sound','High sound','Blue light','Green light','Violet light','Shell row','Shell triangle']
 const signed=x=>(x>0?'+':'')+x.toFixed(2)
 const outcome=v=>Math.abs(v)<=C.threshold?'Undecided':v>0?'Approach':'Avoid'
 function draw(q,i){
  const color=q.seek==null?'#b4d3dc':q.seek?'#82f4bf':'#ffac85'
  const shells=q.points.map(([x,y])=>'<g transform="translate('+(108+3*x)+' '+(37+3*y)+')">'+
   '<path d="M-3 8Q-16 -4 -6 -9Q0 -13 6 -9Q16 -4 3 8Z" fill="#ffe6bc" stroke="#ffbc87"/>'+
   '<path d="M0 6L-6 -6M0 6V-9M0 6L6 -6" stroke="#b17655" fill="none"/></g>').join('')
  const arrow=q.seek==null?'':'<path d="M108 114V81M100 90L108 81L116 90" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round" transform="rotate('+(q.seek?0:180)+' 108 114)"/>'
  return '<section style="color:'+color+'"><strong>'+(i?'Triangle':'Row')+'</strong>'+
   '<svg viewBox="0 0 216 156" aria-hidden="true">'+shells+arrow+
   '<path d="M122 114Q111 103 99 112L90 108V120L99 116Q111 125 122 114" fill="currentColor"/><circle cx="116" cy="113" r="1.5" fill="#072830"/></svg>'+
   '<b>'+(q.mark==null?'No mark':outcome(q.value))+'</b><span>Weight '+signed(q.value)+'</span></section>'
 }
 function photograph(b){
  const delta=(x,w)=>x-Math.round(x/w)*w
  return p.nests.objects.filter(o=>o.held==null&&o.settled&&Math.abs(o.z-b.z)<=3)
   .map(o=>({front:delta(o.x-b.x,TankWidth),side:delta(o.y-b.y,720),author:o.author,at:o.at}))
   .filter(o=>Math.hypot(o.front,o.side)<=44).sort((a,b)=>(b.at??-1)-(a.at??-1))
 }
 function scene(){
  if(!p.nests?.free||!$('site93').value)return
  const s=p.nests,points=photograph(s.sites[+$('site93').value]),recent=points[0]
  const c=readers[+$('reader91').value]
  $('bed93').innerHTML='<circle r="43" fill="none" stroke="#498184" stroke-width=".55" stroke-dasharray="1 3"/>'+
   points.map(o=>'<g transform="translate('+o.front+' '+o.side+')"><path d="M0 4Q-8 -1 -3 -4Q0 -6 3 -4Q8 -1 0 4Z" fill="'+
    (o.author==null?'#ffd598':'#9bffda')+'" stroke="#073949" stroke-width=".6"/><path d="M0 3L-2 -2M0 3V-3M0 3L2 -2" fill="none" stroke="#174c58" stroke-width=".5"/></g>').join('')
  $('name93').textContent=p.basin.name+' · Tick '+p.t
  $('who93').textContent=recent?.author!=null?'Latest release by #'+recent.author+' at tick '+recent.at:'No released shells here yet'
  $('value93').textContent=c&&points.length>=2?'Grazer #'+c.id:'Waiting for a grazer and two shells'
  $('control93').textContent=''
  if(c&&points.length>=2){
   const score=ps=>signed(FreeMarks.value(c.temporal.mind.social.w.layout,FreeMarks.encode(ps)))
   const test=[{front:-recent.side,side:recent.front},...points.slice(1)]
   $('control93').textContent='As seen '+score(points)+' · One shell moved '+score(test)
  }
 }
 function shelves(){
  const s=p.nests,menu=$('site93')
  menu.hidden=$('marks93').hidden=!s?.free
  $('empty93').hidden=!!s?.free
  if(!s?.free)return
  const choices=s.sites.map((b,i)=>({i,t:photograph(b)[0]?.at??-1})).sort((a,b)=>b.t-a.t)
  menu.replaceChildren(...choices.map(({i,t})=>new Option('Bed '+(i+1)+(t<0?'':' · moved'),i)))
  const f=s.free
  $('totals93').textContent='This basin · '+(s.drops-s.spills)+' releases · '+f.others+' of '+f.looks+' glimpses included a shell moved by another swimmer. Learned weights changed the first candidate on '+f.changed+' of '+f.choices+' pickups.'
  scene()
 }
 function probe(){
  scene()
  const c=readers[+$('reader91').value]
  if(!c)return
  const rows=ShellReading.trial(c,{band:+$('channel91').value,reverse:$('mapping91').value==='reverse',
   rotation:+$('angle91').value*Math.PI/180,control:$('control91').value,side:-1})
  $('plates91').innerHTML=rows.map(draw).join('')
  const id=+$('caller91').value,g=Social.traits(c)
  $('weights91').innerHTML=titles.map((title,k)=>{
   const v=C.meaning(p,c,k<6?id:-1,k,g)
   return '<div><span>'+title+'</span><b>'+signed(v)+'</b><span>'+outcome(v)+'</span></div>'
  }).join('')
  const m=c.temporal.mind.social
  $('actual91').textContent='Grazer #'+c.id+' · '+m.completed+' completed call windows. '+
   (m.orient?(m.orient.seek?'Approaching':'Avoiding')+' a call. ':'')+
   (p.nests?.free?'Free placement uses separate layout weights. Rows and triangles below belong to the controlled lesson.':p.nests?'Shell reading is active on visible shelves.':'For live shells, choose Set up a pond → Shells → Free placement.')+
   ' The numbers show learned associations before safety checks. A magnitude above 0.12 can steer.'
 }
 function select(){
  const c=readers[+$('reader91').value],menu=$('caller91')
  menu.replaceChildren(new Option('Unfamiliar voice','-1'))
  for(const o of p.cells)if(o!==c)menu.add(new Option('Caller #'+o.id,o.id))
  probe()
 }
 function show(){
  readers=p.cells.filter(c=>p.social&&Communication.listening(p,c)&&c.voice)
  shelves()
  $('empty91').hidden=!!readers.length
  $('experiment91').hidden=!readers.length
  if(!readers.length)return
  const menu=$('reader91')
  menu.replaceChildren(...readers.map((c,i)=>new Option('Grazer #'+c.id,i)))
  menu.selectedIndex=Math.max(0,readers.indexOf(selected))
  select()
 }
 function start(){
  $('site93').onchange=scene
  $('reader91').onchange=select
  for(const id of ['control91','angle91','mapping91','channel91','caller91'])$(id).onchange=probe
 }
 return {start,show}
})()
