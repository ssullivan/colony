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
 function probe(){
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
   (p.nests?'Shell reading is active on visible shelves.':'For live shells, choose Set up a pond → Nest building → Under kelp.')+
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
  $('empty91').hidden=!!readers.length
  $('experiment91').hidden=!readers.length
  if(!readers.length)return
  const menu=$('reader91')
  menu.replaceChildren(...readers.map((c,i)=>new Option('Grazer #'+c.id,i)))
  menu.selectedIndex=Math.max(0,readers.indexOf(selected))
  select()
 }
 function start(){
  $('reader91').onchange=select
  for(const id of ['control91','angle91','mapping91','channel91','caller91'])$(id).onchange=probe
 }
 return {start,show}
})()
