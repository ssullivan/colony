'use strict'
const FinView=(()=>{
 const $=id=>document.getElementById(id),D=Dialect
 const labels={shortcut:'Fixed',neutral:'Neutral',pooled:'Pooled',local:'By tail',swapped:'Swapped',body:'Own curls'}
 let fish,held=true,quick=1,swap=false,reveal=false
 function portrait(tail){
  const name=tail?'Fan':'Fork',fin=tail?
   'M2 -2Q-32 -39 -43 -13Q-51 0 -43 13Q-32 39 2 2Z':
   'M2 -2Q-29 -26 -48 -28L-21 0L-48 28Q-27 25 2 2Z'
  const mark=Markings.pattern(-5-tail)
  const dots=Array.from({length:5},(_,i)=>{
   const rgb=Markings.colors[Markings.pigment(mark,i)].map(x=>Math.round(255*x))
   return '<circle cx="'+(13-8*i)+'" cy="'+(-7+i*i*.3)+'" r="2.35" fill="rgb('+rgb.join(',')+')" stroke="#153f5b"/>'
  }).join('')
  const rays=[-1,1].map(sign=>'<path d="M-5 0L-39 '+sign*16+' M-6 0L-26 '+sign*14+' M-5 0L'+(tail?-42:-28)+' '+sign*7+'" stroke="#ffdf94" stroke-width="1.4" opacity=".6"/>').join('')
  return '<svg role="img" aria-label="'+name+' tail, '+(held?'held':'brief')+' curl" viewBox="0 0 180 114">'+
   '<defs><linearGradient id="coat48'+tail+'" x2="0" y2="1"><stop stop-color="#b5ffe5"/><stop offset=".38" stop-color="#53cebb"/><stop offset=".63" stop-color="#388595"/><stop offset="1" stop-color="#ffea9c"/></linearGradient></defs>'+
   '<g transform="translate(116 45) rotate('+(held?-16:0)+')">'+
   '<g transform="translate(-29 4) rotate('+(held?-42:-12)+')"><path d="'+fin+'" fill="#f59458"/>'+rays+
   '<path d="M-8 -4Q2 -9 24 -13L24 13Q2 9 -8 4Z" fill="url(#coat48'+tail+')"/></g>'+
   '<path d="M-26 -4Q-25 -33 -6 -28Q8 -24 17 -11M7 10Q-20 38 -26 12" fill="#db7e4d"/>'+
   '<path d="M-32 -4Q-22 -17 0 -18Q26 -22 41 -3Q48 6 35 10Q7 26 -26 12Q-37 8 -32 -4" fill="url(#coat48'+tail+')"/>'+
   dots+
   '<path d="M16 1Q14 18 -12 21Q-5 7 16 1" fill="#98ebcf"/><path d="M24 -10Q17 -1 23 12" fill="none" stroke="#266a72" stroke-width="2"/>'+
   '<circle cx="31" cy="-4" r="6" fill="#fff1b2"/><circle cx="32" cy="-4" r="4.2" fill="#0d2138"/><circle cx="33" cy="-5" r="1.2" fill="white"/></g></svg>'
 }
 function chart(){
  const mode=$('rule48').value,checked=!$('unchecked48').checked
  const result=FinTrial.compare(p,fish,mode,held,quick,checked,swap)
  $('held48').setAttribute('aria-pressed',held)
  $('brief48').setAttribute('aria-pressed',!held)
  $('swap48').setAttribute('aria-pressed',swap)
  $('change48').setAttribute('aria-pressed',quick===0)
  $('reveal48').textContent=reveal?'Hide':'Reveal'
  $('lesson48').textContent='On Rose, '+D.tails[1-quick]+' stayed curled. '+D.tails[quick]+' relaxed. '+(checked?'Both checks hurt.':'No checks.')
  $('pair48').innerHTML=result.map(r=>'<article style="--tone:'+(r.visit?'#9ff8d0':'#ffc28e')+'">'+
   D.tails[r.tail]+' tail'+portrait(r.tail)+'<strong>'+r.risk.toFixed(2)+' · '+(r.visit?'visit':'skip')+'</strong>'+
   '<div><b style="width:'+100*r.risk+'%"></b></div>'+(reveal?'<span>Ice '+(r.hurt?'stings':'is safe')+'</span>':'')+'</article>').join('')
  $('note48').textContent='Predicted pain from Ice. White marks the 0.18 cutoff. '+
   (!checked?'The pupil has no checked examples.':mode!=='local'?'This rule ignores the shape of the tail.':
    swap?'The lessons are attached to the opposite tails.':'The two tails now lead to different choices.')
 }
 function bar(name,value,output){
  return '<div class="meter47"><span>'+name+'</span><div><b style="width:'+value*100+'%;background:#79dbca"></b></div><span>'+output+'</span></div>'
 }
 function live(){
  const s=p.anemones,m=fish.anemone?.context.dialect
  $('mode48').value=s?.fins?.mode??'local'
  $('setupNote48').textContent='This enables two inherited tail shapes, recognition, second looks and the ripple sense. '+
   (s?'Your existing reef stays in place.':'New seas get 12 anemone gardens per basin with seasonal stings.')
  $('learning48').replaceChildren();$('last48').textContent=''
  $('status48').textContent='The two populations are off.'
  if(!s?.fins)return
  $('status48').textContent=D.tails[fish.anemone.fin.tail]+' tail · Grazer #'+fish.id+' learned from '+(m?.self??0)+
   ' of its own curls and '+((m?.prior??0)+(m?.later??0))+' checked sightings. '+D.modes[s.fins.mode]+' is active.'
  $('learning48').innerHTML=D.tails.map((name,i)=>{
   const cell=m?.by[i]??{n:0,weight:0},v=D.predict(cell,true)
   return bar(name+' held',v,cell.n?v.toFixed(2):'Unseen')
  }).join('')
  $('last48').textContent='Bars show the learned warning for a held curl before any trust adjustment. '+
   (m?.last?'Last seen · '+D.tails[m.last.tail]+' tail by '+Anemones.names[m.last.k]+(m.last.held?' held.':' relaxed.'):'')
 }
 function select(){
  fish=p.cells.find(c=>c.id===+$('fish48').value)
  chart();live()
 }
 function show(){
  const list=p.cells.filter(c=>!c.hunter)
  const ok=!!(p.pursuit&&p.pain?.mode==='local'&&p.social&&list.length)
  $('ready48').hidden=!ok;$('early48').hidden=ok
  if(!ok)return
  const rank=c=>c.anemone?.context.dialect?.watched??0,el=$('fish48')
  el.replaceChildren()
  for(const c of list.sort((a,b)=>rank(b)-rank(a)))el.add(new Option('Grazer #'+c.id,c.id))
  if(list.includes(selected))el.value=selected.id
  select()
 }
 function study(data){
  const el=$('seed48')
  el.add(new Option('All seas','all'))
  for(const seed of new Set(data.map(r=>r.seed)))el.add(new Option(seed,seed))
  el.onchange=$('group48').onchange=()=>{
   const body=$('rows48'),key=$('group48').value
   body.replaceChildren()
   for(const mode of Object.keys(D.modes)){
    const rows=data.filter(r=>r.arm===mode&&(el.value==='all'||r.seed===el.value))
    const sum=f=>rows.reduce((t,r)=>t+f(r),0),n=sum(r=>r.n)
    if(mode==='neutral'){
     $('loss48').innerHTML=Object.keys(labels).map(k=>{
      const error=sum(r=>r[key].loss[k]/r[key].n)/rows.length
      return bar(labels[k],error,error.toFixed(3))
     }).join('')
     $('caption48').textContent='Mean squared error on '+sum(r=>r[key].n)+' sightings in the neutral seas. '+
      sum(r=>r[key].known)+' had a matching example in memory. Shorter bars mean better predictions. Swapped reads the opposite tail’s history. Own curls uses the previous body memory.'
    }
    const tr=body.insertRow()
    for(const v of [labels[mode],(sum(r=>r.stings)/n).toFixed(2),(sum(r=>10*(r.visits-2*r.stings))/n).toFixed(2),
     (100*sum(r=>r.alive)/n).toFixed(1)+'%'])tr.insertCell().textContent=v
   }
  }
  el.onchange();$('study48').hidden=false
 }
 function start(change){
  for(const [k,label] of Object.entries(D.modes))for(const id of ['mode48','rule48','tailsRule48'])$(id).add(new Option(label,k))
  $('rule48').value='local'
  $('fish48').onchange=select
  $('held48').onclick=()=>{held=true;chart()}
  $('brief48').onclick=()=>{held=false;chart()}
  $('swap48').onclick=()=>{swap=!swap;chart()}
  $('change48').onclick=()=>{quick=1-quick;chart()}
  $('reveal48').onclick=()=>{reveal=!reveal;chart()}
  $('rule48').onchange=$('unchecked48').onchange=chart
  $('setup48').onclick=()=>$('restart21').click()
  $('prior47').onclick=()=>change('look47')
  $('rippleLink48').onclick=()=>change('ripple46')
  $('apply48').onclick=()=>{
   const added=!p.anemones
   Anemones.enable(strait,'faces')
   if(added){Thickets.plant(strait);Turnover.cycle(strait)}
   if(!p.lateral)Lateral.enable(strait)
   Mirror.enable(strait,'motion')
   D.enable(strait,$('mode48').value)
   live();save();render();update()
  }
  if(location.protocol!=='file:')fetch('dialect-results.json?v=48').then(r=>r.json()).then(study).catch(()=>{$('study48').hidden=true})
 }
 return {start,show}
})()
