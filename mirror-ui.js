'use strict'
const LookView=(()=>{
 const $=id=>document.getElementById(id),I=Mirror
 const labels={off:'Instant',delay:'Wait only',body:'Any curl',pulse:'Ripple only',motion:'Second look',both:'Both cues'}
 let fish,hurt=false,swapped=false
 function pose(i,held){
  const name=!i?'First curl':held==null?'Out of view':held?'Still curled':'Relaxing'
  const angle=held?62:15
  return '<section><svg role="img" aria-label="'+name+'" viewBox="0 0 184 92">'+
   '<defs><linearGradient id="scales47'+i+'" x2="0" y2="1"><stop stop-color="#95f6cb"/><stop offset=".53" stop-color="#288999"/><stop offset="1" stop-color="#ffe596"/></linearGradient></defs>'+
   '<g transform="translate(150 49)">'+Array.from({length:13},(_,j)=>'<path d="M0 0Q-6 -12 -2 -22Q2 -26 3 -20Q0 -12 0 0" fill="'+['#79cfff','#28beb1','#89e8fa'][j%3]+'" transform="rotate('+j*360/13+')"/>').join('')+
   '<circle r="8" fill="#c6fff0"/><circle r="4" fill="#167398"/></g>'+
   (held==null?'<path d="M28 43H105" stroke="#93cdd0" stroke-linecap="round" stroke-dasharray="1 6" stroke-width="3"/>':
   '<g transform="translate(88 38) rotate('+(held?-29:-10)+')">'+
   '<g transform="translate(-10 0) rotate('+(-angle)+')"><path d="M-15 -3Q-33 -11 -49 -21Q-39 0 -49 21Q-33 11 -15 3" fill="#ef974e"/>'+
   '<path d="M9 -10Q-12 -11 -27 -2L-27 3Q-8 10 6 10" fill="url(#scales47'+i+')"/></g>'+
   '<path d="M-14 -4Q-23 -24 -8 -22Q7 -20 11 -10" fill="#f3af58"/>'+
   '<path d="M-18 -6Q9 -26 32 -4Q38 2 29 7Q-2 21 -17 7Z" fill="url(#scales47'+i+')"/>'+
   '<path d="M-12 -3L12 -6" fill="none" stroke="#fff1a2" stroke-dasharray="1 6" stroke-width="4" stroke-linecap="round"/>'+
   '<path d="M14 0Q-4 4 -6 16Q10 13 14 0" fill="#92d4b5"/>'+
   '<circle cx="22" cy="-4" r="5" fill="#ffe9b3"/><circle cx="23" cy="-4" r="3.5" fill="#061734"/><circle cx="24" cy="-5" r="1.2" fill="white"/></g>')+
   '</svg>'+name+'</section>'
 }
 function bar(name,v,output,color='#77eac9',line=false){
  return '<div class="meter47"><span>'+name+'</span><div><b style="width:'+100*v+'%;background:'+color+'"></b>'+(line?'<i></i>':'')+'</div><span>'+output+'</span></div>'
 }
 function chart(){
  const n=+$('count47').value
  const data=LookTrial.compare(p,fish,n,hurt,$('blind47').checked,$('mask47').checked,swapped)
  const m=data.find(x=>x.mode==='motion')
  $('quick47').setAttribute('aria-pressed',!hurt)
  $('slow47').setAttribute('aria-pressed',hurt)
  $('swap47').setAttribute('aria-pressed',swapped)
  $('frames47').innerHTML=pose(0,true)+pose(1,m.held)
  $('result47').textContent=m.held==null?'The curl is the last thing the grazer saw.':
   !n?'No personal examples. All five copies agree.':
   'Second look · '+m.n+' matching '+(m.n===1?'memory':'memories')+' · '+(m.visit?'Approach Ice':'Pass up Ice')
  $('bars47').innerHTML=data.map(r=>bar(labels[r.mode],r.risk,r.risk.toFixed(2)+(r.visit?' visit':' skip'),r.visit?'#77eac9':'#ffbe83',true)).join('')
  $('note47').textContent='Predicted skin pain from Ice. Scores above the white line at 0.18 veto an approach. '+
   (swapped?'Brief and sustained memories have traded places.':!m.ripple?'The observer felt no snap.':'The observer felt the snap in both scenarios.')
 }
 function describe(){
  const s=p.anemones,mode=s?.mirror,m=fish.anemone?.context.mirror
  $('mode47').value=mode||'motion'
  $('setupNote47').textContent='This turns on recognition and keeps your current ripple sense, adding one if needed. '+
   (s?'Existing colonies and their timing stay in place.':'It also adds 12 gardens per basin with stinging colors that change every 450 ticks.')+
   (s?.fins?' Two tail types are active. Choosing another rule here turns them off.':'')
  $('status47').textContent=mode?I.modes[mode]+' · Grazer #'+fish.id+' has '+(m?.samples??0)+' personal examples and '+
   (m?.watched??0)+' observed curls. It missed '+(m?.lost??0)+' follow-up views.':'Second looks are off.'
  $('learned47').replaceChildren();$('last47').textContent=''
  if(!mode||!m)return
  const keys=['Brief','Held']
  $('learned47').innerHTML=keys.map((key,i)=>{
   const b=m.bins.slice(i*2,i*2+2),n=b[0].n+b[1].n,h=b[0].hits+b[1].hits
   return bar(key+' · pain',n?h/n:0,h+' of '+n,'#ffbe83')
  }).join('')
  if(m.last){
   const e=m.last,r=e.scores[e.mode]
   $('last47').textContent='Last sighting · '+Anemones.names[e.k]+' · '+(e.held==null?'Lost sight':e.held?'Held curl':'Brief curl')+
    (e.ripple?' with a snap.':' without a snap.')+' The body memory estimated '+r.value.toFixed(2)+(s.fins?' before the tail rule.':' before updating the color memory.')
  }
 }
 function select(){
  fish=p.cells.find(c=>c.id===+$('fish47').value)
  chart();describe()
 }
 function show(){
  const list=p.cells.filter(c=>!c.hunter)
  const ok=!!(p.pursuit&&p.pain?.mode==='local'&&p.social&&list.length)
  $('ready47').hidden=!ok;$('early47').hidden=ok
  if(!ok)return
  const rank=c=>c.anemone?.context.mirror?.watched??0,el=$('fish47')
  el.replaceChildren()
  for(const c of list.sort((a,b)=>rank(b)-rank(a)))el.add(new Option('Grazer #'+c.id,c.id))
  if(list.includes(selected))el.value=selected.id
  select()
 }
 function study(data){
  const el=$('seed47')
  el.add(new Option('All seas','all'))
  for(const seed of new Set(data.map(r=>r.seed)))el.add(new Option(seed,seed))
  el.onchange=()=>{
   const body=$('rows47')
   body.replaceChildren()
   for(const mode of ['off','delay','motion','both']){
    const rows=data.filter(r=>r.arm===mode&&(el.value==='all'||r.seed===el.value))
    const sum=f=>rows.reduce((t,r)=>t+f(r),0),n=sum(r=>r.n)
    if(mode==='delay'){
     const reference=sum(r=>((r.held[1]+r.released[0])*.04+(r.held[0]+r.released[1])*.64)/(r.watched-r.lost))/rows.length
     $('accuracy47').innerHTML=Object.keys(I.modes).map(k=>{
      const error=sum(r=>r.loss[k]/(r.watched-r.lost))/rows.length
      return bar(labels[k],error,error.toFixed(3))
     }).join('')+bar('Shortcut',reference,reference.toFixed(3),'#ffbe83')
    }
    const tr=body.insertRow()
    for(const v of [labels[mode],(sum(r=>r.stings)/n).toFixed(2),(sum(r=>10*(r.visits-2*r.stings))/n).toFixed(2),
     (100*sum(r=>r.alive)/n).toFixed(1)+'%'])tr.insertCell().textContent=v
   }
  }
  el.onchange();$('study47').hidden=false
 }
 function start(change){
  for(const [k,name] of Object.entries(I.modes))for(const id of ['mode47','policy47'])$(id).add(new Option(name,k))
  $('fish47').onchange=select
  $('quick47').onclick=()=>{hurt=false;chart()}
  $('slow47').onclick=()=>{hurt=true;chart()}
  $('count47').onchange=$('blind47').onchange=$('mask47').onchange=chart
  $('swap47').onclick=()=>{swapped=!swapped;chart()}
  $('setup47').onclick=()=>$('restart21').click()
  $('prior46').onclick=()=>change('ripple46')
  $('facesLink47').onclick=()=>change('faces45')
  $('apply47').onclick=()=>{
   const added=!p.anemones
   Anemones.enable(strait,'faces')
   if(added){Thickets.plant(strait);Turnover.cycle(strait)}
   if(!p.lateral)Lateral.enable(strait)
   Mirror.enable(strait,$('mode47').value)
   describe();save();render();update()
  }
  if(location.protocol!=='file:')fetch('mirror-results.json?v=47').then(r=>r.json()).then(study).catch(()=>{$('study47').hidden=true})
 }
 return {start,show}
})()
