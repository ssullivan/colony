'use strict'
const ReleaseView=(()=>{
 let example,plan,erased,shown,move
 const percent=x=>x<.005?'<1%':x>.995?'>99%':Math.round(100*x)+'%'
 function body(){
  const signals=example.x.slice(0,14)
  const sites=[[24,84],[212,84]]
  for(const [x,h] of [[77,23],[125,21],[173,11]])sites.push([x,84+h],[x,84-h],[x+270,84-h-6],[x+270,84+h+6])
  const peak=signals.indexOf(Math.max(...signals))
  const label=Touch.names[peak]+' · '+percent(signals[peak])+' signal'
  const fish=(dx,side)=>`<g transform="translate(${dx},84)">
   <path d="M193 0 Q220 -13 243 -31 Q249 -20 234 0 Q249 20 243 31 Q221 13 193 0Z" fill="#3b7c82" stroke="#9ad1c7"/>
   <path d="${side?'M85 -23Q92 -57 142 -50L133 -16M121 20Q120 44 158 45L151 16':'M85 -14Q100 -49 132 -43L121 -12M85 14Q100 49 132 43L121 12'}" fill="#3d8886" stroke="#91ddd1"/>
   <g transform="scale(1 ${side?1.25:1})">
    <path d="M23 0C32 -32 87 -36 121 -27S178 -8 212 -7V7C178 8 154 20 121 27S32 32 23 0Z" fill="url(#scale81)" stroke="#97dad2" stroke-width="1.3"/>
    <path d="M73 -23Q92 0 73 23M92 0Q145 0 209 0" fill="none" stroke="#9aeedb" opacity=".46"/>
    <circle cx="49" cy="-10" r="5" fill="#051e28" stroke="#d5f8ea"/>
    ${side?'':'<circle cx="49" cy="10" r="5" fill="#051e28" stroke="#d5f8ea"/>'}
   </g></g>`
  const dot=([x,y],i)=>{
   const value=signals[i],r=5+9*Math.sqrt(value)
   return `<g transform="translate(${x} ${y})"><title>${Touch.names[i]} · ${percent(value)}</title>
   <circle r="${r+5}" opacity="${Math.min(.57,value)}" fill="#ffaa50"/>
   <circle r="${r}" fill="${value?'#ffb463':'#154755'}" stroke="${value?'#fff3c9':'#a6d9d3'}" stroke-width="${value?2:1}"/></g>`
  }
  $('body81').innerHTML=`<defs><linearGradient id="scale81" x2="0" y2="1">
   <stop stop-color="#346478"/><stop offset=".65" stop-color="#3eaaa3"/><stop offset="1" stop-color="#95c9b9"/></linearGradient></defs>
   <g fill="#b4d9df" font-size="19" text-anchor="middle">
    <text x="133" y="21">From above</text><text x="403" y="21">From the side</text>
    <text x="133" y="156">Left flank</text><text x="403" y="156">Belly</text></g>
   ${fish(0,false)}${fish(270,true)}${sites.map(dot).join('')}`
  $('body81').setAttribute('aria-label','Strongest touch on '+label)
  $('feel81').textContent=label
 }
 function draw(){
  Array.from($('moves81').children).forEach((button,i)=>button.setAttribute('aria-pressed',i===move))
  const v=plan.views[move],name=ReleaseTouch.names[move]
  $('chosen81').textContent=(erased?'School alone':example.prior+' personal lessons')+' · Chose '+ReleaseTouch.names[plan.pick]
  $('reveal81').textContent=shown?'Hide outcome':'Try one stroke'
  $('reveal81').setAttribute('aria-pressed',shown)
  const [pressure,pain,reef]=example.y[move]
  $('answer81').textContent=name+' · '+(shown?
   (pressure?'Fresh pressure. ':'No new pressure. ')+(reef?'Reef contact. ':'No reef contact. ')+(pain?'Painful strike.':'No painful strike.'):
   percent(v.pressure)+' chance of fresh pressure. '+percent(v.pain)+' chance of pain.')
 }
 function compare(){
  $('erase81').setAttribute('aria-pressed',erased)
  $('erase81').textContent=erased?'Restore lessons':'Erase lessons'
  plan=ReleaseTouch.compare(example.x,example.cmd,erased?null:example.delta)
  move=plan.pick
  $('moves81').replaceChildren(...ReleaseTouch.names.map((name,i)=>{
   const button=document.createElement('button'),value=document.createElement('strong')
   const pressure=plan.views[i].pressure
   button.textContent=name;value.textContent=percent(pressure);button.append(value)
   value.style.color=pressure>.5?'#ffb38d':pressure>.2?'#ffdc94':'#86ffda'
   button.onclick=()=>{move=i;draw()}
   return button
  }))
  draw()
 }
 function choose(){
  example=ReleaseExamples[+$('case81').value]
  erased=false;shown=false
  body();compare()
 }
 function show(){
  if(!example){
   ReleaseExamples.forEach((e,i)=>$('case81').add(new Option('Fish '+e.id+' · Stroke '+e.t,i)))
   $('case81').onchange=choose
   $('erase81').onclick=()=>{erased=!erased;compare()}
   $('select81').onclick=()=>{move=plan.pick;draw()}
   $('reveal81').onclick=()=>{shown=!shown;draw()}
   $('setup81').onclick=()=>{
    GrazeView.setup('recall')
    $('eyes67').value='split';$('spurs76').checked=true
    $('size65').value='5';$('nestRule56').value='tracks'
    $('bank61').checked=$('trail70').checked=$('surge57').checked=true
    options38();$('travel75').value='skin';$('travel75').focus()
   }
  }
  choose()
  const r=p.release
  $('live81').textContent=r?p.basin.name+' · '+r.counts.reduce((s,v)=>s+v)+' comparisons, '+r.counts[2]+
   ' reversals and '+r.lessons+' private lessons. '+r.felt+' strokes led to fresh pressure.':
   'Release swimmers sets up a new sea with the touch model and personal learning. Review the settings before starting.'
 }
 return {show}
})()
