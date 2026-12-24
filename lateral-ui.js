'use strict'

const RippleView=(()=>{
 const $=id=>document.getElementById(id),L=Lateral,T=RippleTrial
 const names={original:'Off',adaptive:'Separate',shared:'Shared',fixed:'Fixed'}
 const pct=x=>(100*x).toFixed(1)+'%'
 let fish,group,counts
 function meter(label,x,right,threshold){
  const line=threshold==null?'':'<i style="left:'+pct(threshold)+'"></i>'
  return '<div class="meter46"><span>'+label+'</span><div><b style="width:'+pct(x)+
   ';background:'+(x>=threshold&&threshold!=null?'#ffc18e':'#77eac9')+'"></b>'+line+'</div><span>'+right+'</span></div>'
 }
 function showEvent(band,kind,results){
  const fire=results[0].fired,hurt=kind==='paired',rest=kind==='wait',demo=kind==='test'
  const t=group[0].cells[0].age-1,move=hurt||demo&&fire
  $('petals46').style.display=band?'':'none'
  $('fluke46').style.display=band?'none':''
  $('ache46').style.display=hurt?'':'none'
  $('press46').style.opacity=demo||hurt?'.9':'.23'
  $('body46').setAttribute('transform',move?'translate(-20 -9) rotate(-19)':'translate(0 0)')
  $('tail46').setAttribute('d',move?'M-42 -2Q-63 4 -73 29L-38 22L-42 2':'M-42 -2Q-64 -7 -89 -28Q-73 0 -89 28Q-64 7 -42 2')
  if((demo||hurt)&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
   $('press46').animate([{transform:'translateX(25px)',opacity:0},{opacity:1},{transform:'translateX(-18px)',opacity:.2}],{duration:520})
  const message=hurt?'The sting caused a withdrawal. Next snap':rest?'After quiet water · Next snap':
   demo?T.names[band]+' '+counts[band]+' · '+(fire?'The grazer flinched':'The grazer stayed calm'):'First snap · Predicted response'
  $('scene46').setAttribute('aria-label',message)
  $('prompt46').textContent=message
  $('chart46').innerHTML=results.map((r,i)=>meter(names[group[i].lateral.mode],r.signal,
   r.fired?'Flinch':'Calm',r.threshold)).join('')
  $('hint46').textContent='Tick '+t+' · The white line marks this grazer’s threshold of '+results[0].threshold.toFixed(2)+'. '+
   (hurt?'The bars predict its next harmless snap.':rest?'Quiet time lets the response recover.':
   results[0].threshold>results[0].amp?'Both pulses are too weak to startle this grazer. Try another.':
   demo&&!band&&results[0].fired&&!results[1].fired?'Only the shared memory carried the lesson from snap to surge.':
   'Separate learns each rhythm. Shared quiets both. Fixed keeps its original reflex.')
 }
 function send(band,hurt=false){
  counts[band]++
  const response=group.map(q=>T.present(q,band,hurt))
  showEvent(band,hurt?'paired':'test',hurt?group.map(q=>T.probe(q,1)):response)
 }
 function live(){
  const m=fish.lateral
  $('mode46').value=p.lateral?.mode??'adaptive'
  $('apply46').textContent=m?'Apply to all basins':'Enable in all basins'
  $('observed46').hidden=!m
  $('current46').textContent=m?L.modes[p.lateral.mode]+' · Grazer #'+fish.id+
   ' felt '+m.felt+' ripples, startled '+m.flinches+' times and quieted '+m.muted+' responses.':
   'Ripple sense is off. You can turn it off again when starting a new sea.'
  if(!m)return
  const g=L.traits(fish),mode=p.lateral.mode
  $('memory46').innerHTML=(mode==='shared'?['Both']:T.names).map((name,i)=>{
   const x=L.level(m,i,fish.age,g.half)
   return meter(name,x,pct(x),null)
  }).join('')
  $('record46').textContent='Inhibition · Half fades in '+Math.round(g.half)+' ticks. Threshold '+g.threshold.toFixed(2)+
   '. '+(m.last?'Last ripple '+(fish.age-m.last.age)+' ticks ago · '+T.names[m.last.band]+
   (m.last.hurt?' with skin pain.':m.last.flinch?' caused a startle.':m.last.muted?' was quieted by experience.':' without a startle.'):'No ripples yet.')+
   ' Switching rules clears these filters.'
 }
 function reset(){
  fish=p.cells.find(c=>c.id===+$('fish46').value)
  group=T.group(p,fish);counts=[0,0]
  showEvent(1,'start',group.map(q=>T.probe(q,1)))
  live()
 }
 function show(){
  const list=p.cells.filter(c=>!c.hunter)
  const ok=!!(p.pursuit&&p.pain?.mode==='local'&&p.social&&list.length)
  $('ready46').hidden=!ok;$('early46').hidden=ok
  if(!ok)return
  const el=$('fish46')
  el.replaceChildren()
  const graded=list.map(c=>{
   const subject=c.lateral?c:T.tank(p,c,'adaptive').cells[0]
   return {c,rank:Math.abs(L.traits(subject).threshold-.56)}
  })
  for(const {c} of graded.sort((a,b)=>a.rank-b.rank))el.add(new Option('Grazer #'+c.id,c.id))
  if(list.includes(selected))el.value=selected.id
  reset()
 }
 function study(data){
  const el=$('seed46')
  el.add(new Option('All seas','all'))
  for(const seed of new Set(data.map(r=>r.seed)))el.add(new Option(seed,seed))
  el.onchange=()=>{
   const body=$('rows46')
   body.replaceChildren()
   $('errors46').replaceChildren()
   for(const mode of ['original','fixed','shared','adaptive']){
    const rows=data.filter(r=>r.arm===mode&&(el.value==='all'||r.seed===el.value))
    const sum=f=>rows.reduce((t,r)=>t+f(r),0),n=sum(r=>r.n)
    const error=sum(r=>(r.falseAlarms+r.misses)/r.events)/rows.length
    $('errors46').insertAdjacentHTML('beforeend',meter(names[mode],error,pct(error),null))
    const tr=body.insertRow()
    for(const v of [names[mode],(sum(r=>r.flinches)/n).toFixed(2),(sum(r=>r.stings)/n).toFixed(2),
     (sum(r=>10*(r.visits-2*r.stings))/n).toFixed(2),pct(sum(r=>r.alive)/n)])
     tr.insertCell().textContent=v
   }
  }
  el.onchange();$('study46').hidden=false
 }
 function start(change){
  $('drift46').innerHTML=Array.from({length:50},(_,i)=>'<circle cx="'+((i*67+i*i*17)%400)+'" cy="'+((i*37+i*i*9)%112)+'" r="'+(.33+i%5*.24)+'"/>').join('')
  $('petals46').innerHTML=Array.from({length:17},(_,i)=>'<path d="M0 0Q-12 -14 -4 -29Q6 -38 3 -26Q-2 -14 0 0" transform="rotate('+i*360/17+')" fill="'+['#ff937c','#f86770','#ffbd91'][i%3]+'"/>').join('')+'<circle r="14" fill="#ffcf90"/><circle r="8" fill="#d55855"/><circle r="4" fill="#632c49"/>'
  for(const [k,name] of Object.entries(L.modes))for(const id of ['mode46','sense46'])$(id).add(new Option(name,k))
  $('fish46').onchange=$('clear46').onclick=reset
  $('snap46').onclick=()=>send(1)
  $('surge46').onclick=()=>send(0)
  $('pair46').onclick=()=>send(1,true)
  $('wait46').onclick=()=>{T.wait(group);showEvent(1,'wait',group.map(q=>T.probe(q,1)))}
  $('setup46').onclick=()=>$('restart21').click()
  $('prior45').onclick=()=>change('faces45')
  $('body46link').onclick=()=>change('body38')
  $('apply46').onclick=()=>{
   L.enable(strait,$('mode46').value)
   live();save();render();update()
  }
  if(location.protocol!=='file:')fetch('temperament-results.json?v=46').then(r=>r.json()).then(study).catch(()=>{$('study46').hidden=true})
 }
 return {start,show}
})()
