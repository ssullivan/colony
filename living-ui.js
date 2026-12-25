'use strict'
const LivingView=(()=>{
 for(const a of document.querySelectorAll('.width70')){
  a.href='?width='+(W===960?1440:960)
  a.textContent=W===960?'Open wide tanks (1,440) ↗':'Open original tanks (960) ↗'
 }
 function summary(m){
  const peak=Math.max(...m.signal)
  return peak?Touch.names[m.signal.indexOf(peak)]+' · '+Math.round(100*peak)+'% touch.':'No touch.'
 }
 function chart(m){
  // Each region appears once. Left and right are anatomical directions.
  const points=[[592,92],[186,92]]
  for(const x of [503,390,279])points.push([x,64],[x,120],[x,211],[x,273])
  const outline='<path fill="#226275" stroke="#66a8aa" stroke-width="2" d="M244 0Q160 -60 131 -52L158 0 131 52Q177 52 244 0M340 -24Q296 -84 395 -46L458 -41M341 24Q296 84 395 46L458 41"/>'+
   '<path fill="url(#hull70)" stroke="#7bb5b6" stroke-width="2" d="M191 0C300 -19 323 -54 436 -54S590 -18 605 0C590 18 555 54 436 54S300 19 191 0Z"/>'+
   '<path d="M518 -39Q495 0 518 39M440 -40Q422 0 440 40" fill="none" stroke="#bae0d350" stroke-width="3"/>'+
   '<circle cx="555" cy="-16" r="9" fill="#d2f8db"/><circle cx="558" cy="-17" r="6" fill="#082731"/>'
  $('skin70').innerHTML='<defs><linearGradient id="hull70" x2="0" y2="1"><stop stop-color="#418d96"/><stop offset=".53" stop-color="#12445b"/><stop offset="1" stop-color="#65a8a1"/></linearGradient></defs>'+
   '<g fill="#a8dedb" font-size="22"><text x="26" y="68">Left</text><text x="26" y="127">Right</text><text x="26" y="215">Back</text><text x="26" y="280">Belly</text></g>'+
   '<g transform="translate(0 92)">'+outline+'</g><g transform="translate(0 242)">'+outline+'</g>'+
   points.map(([x,y],j)=>{
    const v=m.signal[j]
    return '<g transform="translate('+x+' '+y+')"><title>'+Touch.names[j]+' '+Math.round(v*100)+'%</title>'+
     '<circle r="'+(15+v*28)+'" fill="#ffbb5a" opacity="'+(.5*v)+'"/><circle r="'+(11+v*9)+'" stroke="'+(v?'#fff1c7':'#9edbd8')+'" stroke-width="2.5" fill="'+(v?'#ffb858':'#07303f')+'"/></g>'
   }).join('')
 }
 function draw(){
  const fish=p.cells.find(c=>c.id===+$('subject70').value)
  const key=$('probe70').value,live=key==='live',n=+$('hold70').value
  $('ticks70').value=live?'—':n
  $('roll70').disabled=$('hold70').disabled=live
  const c={a:0,pitch:0,roll:+$('roll70').value,hydro:{}}
  Touch.hatch(c,fish,()=>.5)
  const m=live&&fish?fish.hydro.touch:c.hydro.touch
  if(!live){
   const dir={side:[0,1,0],nose:[1,0,0],rear:[-.8,-1,0],above:[0,0,-1]}[key]
   for(let i=0;i<n;i++){Touch.press(c,...dir,.8);Touch.read(m)}
  }
  chart(m)
  const nerves=Array(24).fill(0)
  Touch.project(m,nerves)
  $('report70').textContent=summary(m)+(fish?' '+nerves.filter(x=>x!==0).length+' of 24 neural inputs affected by touch.':' Probe only. Start a new Combined sea with touch enabled to see a swimmer.')+
   (live&&fish?' Contact on '+m.events+' ticks so far.':'')
 }
 function show(){
  const fish=p.cells.filter(c=>c.hydro?.touch)
  const menu=$('subject70')
  menu.replaceChildren(...fish.map(c=>new Option((c.hunter?'Hunter':'Grazer')+' #'+c.id,c.id)))
  menu.hidden=!fish.length
  if(fish.includes(selected))menu.value=selected.id
  $('probe70').lastElementChild.disabled=!fish.length
  if(!fish.length)$('probe70').value='side'
  $('size70').textContent=W.toLocaleString('en-US')+' × 720 × 180'
  $('habitat70').textContent=p.ledges?.relief?.description||'Distinct habitats are available in new Combined seas.'
  $('visits70').replaceChildren(...(strait?.basins||[]).map((b,i)=>{
   const btn=document.createElement('button'),name=document.createElement('small')
   btn.textContent=b.basin.name
   name.textContent=b.ledges?.relief?.name||'Visit basin'
   btn.append(name);btn.setAttribute('aria-pressed',b===p)
   btn.onclick=()=>PassageView.visit(i)
   return btn
  }))
  for(const id of ['subject70','probe70','roll70','hold70'])$(id).oninput=draw
  draw()
 }
 return {show,summary}
})()
