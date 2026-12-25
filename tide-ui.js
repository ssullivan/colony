'use strict'
const TideView=(()=>{
 const $=id=>document.getElementById(id),T=TideTrial,N=Anemones,R=Turnover
 const names={learn:'Original',revise:'Touch',witness:'Touch + sight',shifted:'Wrong color'}
 const pct=x=>(100*x).toFixed(1)+'%'
 const color=i=>'rgb('+N.colors[i].map(x=>Math.round(x*255)).join(',')+')'
 let fish,g,kind=0,reveal=false
 function meter(label,risk,decision,tone){
  return '<div class="read44"><span>'+label+'</span><div><b style="width:'+pct(risk)+';background:'+tone+'"></b></div><span>'+pct(risk)+decision+'</span></div>'
 }
 function chart(event){
  const name=N.names[kind],sys=g.copies[0].anemones,sting=sys.sting.includes(kind)
  for(const [i,b] of [...$('flowers44').children].entries())b.setAttribute('aria-pressed',kind===i)
  $('flower44').style.color=color(kind)
  $('name44').textContent=name
  $('rule44').textContent=(g.reversed?'Reversed':'Original')+' reef · '+name+(sting?' stings.':' is safe.')+' Only you can see this key.'
  $('flip44').textContent=g.reversed?'Restore the reef':'Reverse the reef'
  $('signals44').innerHTML=g.copies.map((q,i)=>{
   const r=T.probe(q,kind)
   return meter(names[T.modes[i]],r.risk,r.visit?' · visit':' · skip',r.visit?'#9ff9cf':'#ffc38b')
  }).join('')
  const direct=event&&!event.change&&!event.social,blind=event?.hidden
  const bend=event?.flinch
  $('watcher44').setAttribute('transform',direct?'translate(292 52) scale(1.15)':blind?'translate(58 63) scale(-1.3 1.3)':'translate(105 63) scale(1.3)')
  $('sight44').style.visibility=direct||blind?'hidden':'visible'
  $('guest44').style.visibility=direct?'hidden':'visible'
  $('observer44').style.visibility=direct?'hidden':'visible'
  $('who44').textContent=direct?'Grazer':'Neighbor'
  $('guest44').setAttribute('transform',bend?'translate(273 41) rotate(-27)':'translate(289 52)')
  $('tail44').setAttribute('d',bend?'M-30 0Q-50 5 -39 30L-29 21Z':'M-30 0L-58 -14Q-51 0 -58 14Z')
  $('scene44').setAttribute('aria-label',direct?'Grazer touches '+name:(blind?'Grazer looks away. ':'Grazer watches. ')+(bend?'The neighbor curls.':'The neighbor swims normally.'))
  $('event44').textContent=!event?'The copies are waiting for evidence.':event.change?'The reef changed. Their memories stayed the same.':
   direct?'Direct contact with '+name+(bend?' caused a withdrawal.':' caused no withdrawal.'):
   blind?'The observer missed the reaction. No lesson recorded.':
   'Visit '+g.log.filter(e=>e.kind===kind&&e.social&&!e.hidden).length+' in recent history · '+(bend?'The neighbor curled away from ':'No visible recoil near ')+name+'.'
 }
 function showKey(){
  const sys=p.anemones,h=sys.season
  $('world44').textContent=N.modes[sys.mode]+' · '+(h?.next?'Next change in '+(h.next-p.t)+' ticks':'Stable')+
   ' · '+(h?.count??0)+' changes.'+(reveal?' Stinging now · '+sys.sting.map(k=>N.names[k]).join(' and ')+'.':'')
 }
 function showLive(){
  const sys=p.anemones,h=sys?.season
  $('installed44').hidden=!sys
  $('mode44').value=sys?.mode??'witness'
  $('cycle44').value=!sys||h?.next?'season':'steady'
  $('apply44').textContent=sys?'Apply to all basins':'Add to all basins'
  if(!sys)return
  $('look44').textContent=reveal?'Hide risks':'Reveal risks'
  showKey()
  $('subject44').textContent='Live memory · #'+fish.id
  const ctx=fish.anemone.context,m=ctx.changes
  $('scores44').innerHTML=N.names.map((name,k)=>{
   const x=N.features(fish,k,p.plumes.mode==='blind')
   const risk=N.forecast(sys.mode,ctx,x,fish.age)
   return meter(name,risk,'',color(k))
  }).join('')
  $('counts44').textContent=fish.anemone.visits+' touches · '+(m?.seen??0)+' witnessed reactions · '+
   (m?.relaxed??0)+' warnings lifted by fast learning. Scores use this grazer’s current water.'
  $('lessons44').replaceChildren()
  for(const e of m?.history??[]){
   const div=document.createElement('div')
   div.textContent=N.names[e.k]+' · '+(e.seen?'watched':'felt')+' · '+pct(e.before)+' → '+pct(e.after)
   $('lessons44').append(div)
  }
 }
 function reset(){
  fish=p.cells.find(c=>c.id===+$('fish44').value)
  g=T.group(p,fish);kind=0
  $('hide44').checked=false
  chart();showLive()
 }
 function show(){
  const list=p.cells.filter(c=>!c.hunter)
  const ok=!!(p.pursuit&&p.pain?.mode==='local'&&list.length)
  $('ready44').hidden=!ok;$('early44').hidden=ok
  if(!ok)return
  const el=$('fish44'),rank=c=>c.anemone?.context.changes?.seen??0
  el.replaceChildren()
  for(const c of list.sort((a,b)=>rank(b)-rank(a)))el.add(new Option('Grazer #'+c.id,c.id))
  if(list.includes(selected))el.value=selected.id
  reveal=false;reset()
 }
 function audit(data){
  const all=data.flatMap(r=>r.decisions.map(e=>({...e,seed:r.seed})))
  if(!all.length)return
  let cases
  const select=$('case44')
  const usable=data.reduce((s,r)=>s+r.seen-r.ambiguous,0)
  $('observed44').textContent='In eight other seas we tracked '+usable.toLocaleString('en')+' observations with a single sighting. Undoing one lesson changed both the anemone target and a motor command in '+all.length+' cases within 120 ticks. Only one prompted a new approach. Explore the first change for each lesson.'
  $('type44').onchange=()=>{
   const type=$('type44').value
   cases=all.filter(r=>type==='all'||type===(r.live===r.kind?'approach':r.danger?'avoid':'miss'))
   select.replaceChildren()
   cases.forEach((r,i)=>select.add(new Option((i+1)+' / '+cases.length,i)))
   $('next44').hidden=cases.length<2
   select.onchange()
  }
  select.onchange=()=>{
   const r=cases[+select.value],body=$('motion44')
   const color=N.names[r.kind]
   $('where44').textContent=r.seed+' · Tick '+r.at+'. Grazer #'+r.viewer+' watched #'+r.neighbor+
    (r.bent?' curl near ':' swim on near ')+color+'. Its prediction went from '+pct(r.before)+' to '+pct(r.after)+'.'
   body.replaceChildren()
   for(const [label,target,values] of [['Live',r.live,r.withLesson],['Undone',r.undo,r.without]]){
    const tr=body.insertRow()
    for(const v of [label,N.names[target]??'None',...values.map(x=>x.toFixed(2))])tr.insertCell().textContent=v
   }
   $('decision44').textContent='Tick '+r.t+' · With the lesson, #'+r.viewer+
    (r.live===r.kind?' approached ':' passed up ')+color+'. That color '+(r.danger?'stung':'was safe')+
    ' at the time of the decision.'+(r.harmful!==r.danger?' The colors had switched since the observation.':'')
  }
  $('next44').onclick=()=>{select.value=(+select.value+1)%cases.length;select.onchange()}
  $('type44').onchange();$('audit44').hidden=false
 }
 function evidence(data){
  const seed=$('seed44')
  seed.add(new Option('All seas','all'))
  data.forEach((r,i)=>seed.add(new Option(r.seed,i)))
  function updateStudy(){
   const set=seed.value==='all'?data:[data[+seed.value]]
   const water=$('water44').value,changed=water==='changed'
   const i=+$('step44').value,body=$('rows44')
   const probe=$('probe44').value,wasDanger=probe==='release',base=wasDanger?'blocked':'open'
   body.replaceChildren()
   for(const mode of Object.keys(set[0][water])){
    const groups=set.map(r=>r[water][mode])
    const avg=fn=>groups.reduce((s,g)=>s+fn(g.steps[i])/g.n,0)/groups.length
    const rate=groups.filter(g=>g[base])
    const ratio=rate.reduce((s,g)=>s+g.steps[i][probe]/g[base],0)/rate.length
    const tr=body.insertRow()
    for(const v of [names[mode],rate.length?pct(ratio):'—',avg(r=>10*(r.visits-2*r.stings)).toFixed(2),pct(avg(r=>r.alive))])
     tr.insertCell().textContent=v
   }
   $('release44').textContent=wasDanger?'Accept':'Avoid'
   const target=wasDanger?'Of the grazers that avoided the color at the split, how many now accept it?':
    'Of the grazers that accepted the color at the split, how many now avoid it?'
   $('note44').textContent=target+' The color '+(changed?(wasDanger?'became safe.':'started to sting.'):
    (wasDanger?'still stings.':'stayed safe.'))+' We tested each grazer with its original cue, keeping its last memory if it died.'
  }
  $('probe44').onchange=$('water44').onchange=$('step44').onchange=seed.onchange=updateStudy
  updateStudy();$('study44').hidden=false
 }
 function start(change){
  $('drift44').innerHTML=Array.from({length:36},(_,i)=>'<circle cx="'+(i*71%415)+'" cy="'+(i*37%94)+'" r="'+(.5+i%4*.35)+'"/>').join('')
  $('flower44').innerHTML=Array.from({length:13},(_,i)=>'<path d="M0 0Q-8 -8 -4 -22Q0 -29 3 -22Q-2 -13 0 0" transform="rotate('+i*360/13+')" fill="currentColor" opacity="'+(.6+i%3*.17)+'"/>').join('')+'<circle r="8" fill="#ffefbf"/><circle r="4" fill="#26535c"/>'
  N.names.forEach((name,i)=>{
   const b=document.createElement('button')
   b.textContent=name;b.style.setProperty('--hue',color(i))
   b.onclick=()=>{kind=i;chart()}
   $('flowers44').append(b)
  })
  for(const [key,name] of Object.entries(N.modes))$('mode44').add(new Option(name,key))
  $('fish44').onchange=$('reset44').onclick=reset
  $('flip44').onclick=()=>{T.change(g);chart(g.log[0])}
  $('show44').onclick=()=>chart(T.present(g,kind,true,$('hide44').checked))
  $('touch44').onclick=()=>chart(T.present(g,kind,false))
  $('apply44').onclick=()=>{
   N.enable(strait,$('mode44').value)
   R.cycle(strait,$('cycle44').value==='season')
   showLive();save();render();update()
  }
  $('swap44').onclick=()=>{
   if(!p.anemones.season)R.cycle(strait,false)
   for(const b of strait.basins)R.swap(b.anemones,b.t)
   showLive();save();render();update()
  }
  $('look44').onclick=()=>{
   reveal=!reveal
   $('look44').textContent=reveal?'Hide risks':'Reveal risks'
   showKey()
  }
  $('setup44').onclick=()=>$('restart21').click()
  $('back43').onclick=()=>change('reef43')
  $('back42').onclick=()=>change('curious42')
  if(location.protocol!=='file:')fetch('witness-results.json?v=44').then(r=>r.json()).then(audit).catch(()=>{$('audit44').hidden=true})
  if(location.protocol!=='file:')fetch('turnover-results.json?v=44').then(r=>r.json()).then(evidence).catch(()=>{$('study44').hidden=true})
 }
 return {show,start}
})()
