'use strict'

const SocialView=(()=>{
 const $=id=>document.getElementById(id)
 const memory=c=>c.temporal.mind.social
 const signed=x=>(x>0?'+':'')+x.toFixed(3)
 const name=k=>Language.names[k+6]+(k<3?' call':' flash')
 function difference(c,r){
  const prediction=Social.predict(c,r.id,r.k,world.t,true)
  return Math.abs(prediction.value-prediction.anonymous)
 }
 const count=n=>n.toLocaleString('en-US')
 let world
 // Observer-only probes on a common channel. The swimmer never sees a roster.
 function candidates(c){
  if(!c||world.social.mode!=='individual')return []
  const k=1
  return world.cells.filter(peer=>peer!==c)
   .map(({id})=>({id,k,...Social.predict(c,id,k,world.t,true)}))
   .filter(r=>r.known).sort((a,b)=>b.confidence-a.confidence).slice(0,8)
 }
 function inspect(c,a){
  const s=c.temporal?.mind.social
  $('inspect22').hidden=$('summary22').hidden=!s
  if(!s)return
  $('summary22').textContent=(p.social.mode==='individual'?s.w.voice.filter(Boolean).length+' active voice weights':'Anonymous learning')+
   ' · '+s.completed+' observations'+(a.contact?.known?' · Recognizes #'+a.contact.id:'')
 }
 function probe(c,r){
  // Same world, copied signal, same receiver. Only the signature differs.
  const side=+$('side22').value,angle=c.a+side*Math.PI/2
  const e={id:r.id,t:world.t-1,kind:r.k<3?'sound':'light',band:r.k%3,power:.7,duration:3,
   x:(c.x+24*Math.cos(angle)+W)%W,y:(c.y+24*Math.sin(angle)+720)%720,z:c.z}
  const test={...world,language:{...world.language,waves:[e]},probeScent:Array(6).fill(0)}
  const familiar=decide(test,c)
  e.id=-1
  const stranger=decide(test,c)
  $('evidence22').textContent='#'+r.id+' · '+name(r.k)+' · familiarity '+Math.round(r.confidence*100)+'% · predicted value '+signed(r.value)
  const blocked=!world.memory||!world.signals||world.language.deaf||!world.language.listen[e.kind]
  const note=blocked?'Memory or reception is disabled.':familiar.integration.next.asleep?'This swimmer is asleep.':
   !familiar.contact?'The reef blocks this flash. Try a different direction.':''
  const forecast=familiar.contact?.forecast
  $('forecast23').textContent=!note&&forecast?'Next 24 ticks · '+['meal','threat','hard breathing'].map((label,i)=>label+' '+Math.round(forecast[i]*100)+'%').join(' · ')+
   (familiar.contact.weight==null?'':' · Forecast influence '+Math.round(100*familiar.contact.weight)+'%')+'. Hard breathing measures the predicted share of time.':''
  $('response22').hidden=!!note
  if(!note){
   const cells=a=>[a.contact.value,a.turn,a.thrust,a.dive].map(n=>'<td>'+signed(n)+'</td>').join('')
   $('response22').innerHTML='<table><thead><tr><th>Sender</th><th>Score</th><th>Turn</th><th>Thrust</th><th>Dive</th></tr></thead>'+
    '<tbody><tr><th>#'+r.id+'</th>'+cells(familiar)+'</tr><tr><th>Stranger</th>'+cells(stranger)+'</tr></tbody></table>'
  }
  $('note22').textContent=note||'Two copies receive one pulse 24 units away. Only the sender’s signature changes. The score blends channel and caller history. Movement shows the next decision.'
 }
 function show(){
  const c=world.cells.find(c=>c.id===+$('animal22').value)
  const s=c&&memory(c),sys=world.social
  const signals=candidates(c)
  $('experiment22').hidden=!signals.length
  $('preview22').hidden=!c||world!==p||sys.mode!=='individual'||!!sys.completed||!world.memory||!world.signals||!world.reinforce
  const badge=world===p?'':'Preview · '+(world.t-p.t)+' ticks ahead in a copy. '
  const status=$('status22')
  if(!c){status.textContent=badge+'No living swimmers.';return}
  const genes=Social.traits(c)
  status.textContent=badge+count(s.completed)+' observations · '+s.repeat+' repeat encounters · Memory half-life '+Math.round(genes.half)+' ticks. '
  if(sys.mode==='anonymous'){
   status.textContent+='This control learns about signal types only. Set up a combined social pond for individual recognition.'
   return
  }
  if(!signals.length){
   status.textContent+=!world.memory||!world.signals||world.language.deaf||!world.reinforce?
    'Enable memory, signaling, reception and reward for new observations.':
    'No strong response to a living sender here. A call or flash takes 24 awake ticks to score.'
   return
  }
  const list=$('contacts22')
  list.replaceChildren()
  let best=-1,choice
  for(const r of signals){
   const button=document.createElement('button'),v=r.value
   button.style.setProperty('--tone',Language.colors[6+r.k])
   button.style.setProperty('--offset',50+49*v+'%')
   button.innerHTML='<span>#'+r.id+'<b>'+signed(v)+'</b></span><i></i><small>'+name(r.k)+' · '+Math.round(r.confidence*100)+'%'+'</small>'
   button.onclick=()=>{
    for(const item of list.children)item.setAttribute('aria-pressed',item===button)
    probe(c,r)
   }
   const change=difference(c,r)
   if(change>best){best=change;choice=button}
   list.append(button)
  }
  choice.click()
 }
 function populate(){
  const el=$('animal22')
  el.replaceChildren()
  const swimmers=world.cells.slice().sort((a,b)=>memory(b).completed-memory(a).completed)
  for(const c of swimmers)el.add(new Option('#'+c.id+' · '+(world.predation&&c.hunter?'Hunter':'Grazer')+' · '+memory(c).completed+' observations',c.id))
  if(world===p&&selected&&p.cells.includes(selected))el.value=selected.id
  else if(world!==p){
   // Highlight the strongest recognition effect in the short preview.
   let best=0
   for(const c of swimmers)if(!c.temporal.asleep)for(const r of candidates(c)){
    const change=difference(c,r)
    if(change>best){best=change;el.value=c.id}
   }
  }
  show()
 }
 function refresh(){
  world=p
  $('animal22').hidden=!p.social
  $('add22').hidden=!p.column||!!p.social
  $('preview22').hidden=$('experiment22').hidden=true
  if(p.social)populate()
  else $('status22').textContent=p.column?'This pond has no social memory. Add it in place to keep the current population and its learned behavior.':'Choose Set up a pond to try the combined brain in 3D.'
 }
 function start(){
  $('languageLab').addEventListener('close',()=>{world=null})
  $('animal22').onchange=show
  $('side22').onchange=()=>$('contacts22').querySelector('[aria-pressed=true]')?.click()
  $('preview22').onclick=()=>{
   world=structuredClone(p)
   for(let i=0;i<96&&world.cells.length;i++)step(world)
   populate()
  }
 }
 return {start,refresh,inspect}
})()
