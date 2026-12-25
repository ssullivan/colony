'use strict'

const TastingView=(()=>{
 const $=id=>document.getElementById(id),M=Tasting
 // Observer data only. Regenerate with tasting-probe.cjs and check
 // against the recorded encounters with tasting-report.cjs.
 const observed=[[0,266],[19,688],[226,710],[490,579],[316,323]]
 const signed=v=>(v>0?'+':'')+v.toFixed(2)
 const decision=spit=>spit?'Spit out':'Swallow'
 let c,event
 function preview(b){
  const m=c.mouth
  const {prior,hunger}=event||{prior:0,hunger:c.body.hunger}
  const odor=+$('odor35').value/32
  const {score,threshold,spit,slope,evidence}=p.waters?
   Waters.decide(m.coating,odor,p.waters.mode,b,hunger,prior):M.decide(prior,hunger,m.contact,b)
  if(p.waters){
   $('level35').textContent=Math.round(odor*100)+'%'
   $('rule35').textContent=Waters.names[p.waters.mode]+' · '+
    (Math.abs(slope)<.22?'Little preference.':slope<0?'Favors bitter food.':'Favors mild food.')+
    ' Weight of past evidence here · '+evidence.toFixed(2)+'.'
  }
  const reflex=.75*(1-.5*b)+.25*prior<threshold
  $('test34').textContent='Current mind · bitterness '+b+' / 4'
  $('verdict34').textContent=decision(spit)
  $('verdict34').style.color=spit?'#ffc18f':'#98f1ba'
  $('reflex34').textContent='Starting reflex · '+decision(reflex).toLowerCase()
  for(const button of $('scale34').children)button.setAttribute('aria-pressed',+button.value===b)
  for(const [i,row] of Array.from($('risk34').children).entries())row.classList.toggle('chosen',i===b)
  const n=M.evidence(m.contact,b)
  $('reason34').textContent='Hunger '+Math.round(100*hunger)+'% · acceptance score '+signed(score)+
   (spit?' falls below ':' reaches ')+'the threshold of '+signed(threshold)+'. '+
   (p.waters?'':n?'This taste has received '+n.toFixed(2)+' bites’ worth of feedback.':'No feedback for this taste yet.')
 }
 function choose(i){
  const m=c.mouth
  event=M.view(m).log[i]
  const k=event?.kind??0
  const g=$('food34').getContext('2d')
  g.clearRect(0,0,300,200)
  Forage.paint(g,k,150,100,21,.43,true)
  $('food34').setAttribute('aria-label',Digestion.names[k])
  $('story34').textContent=event?Digestion.names[k]+' · '+(c.age-event.age)+' ticks ago. '+
   'Bitterness '+event.b+'/4. This swimmer '+(event.spit?'spat it out.':'swallowed it.')+
   (event.reflex!==event.spit?' Learning reversed the starting reflex.':''):
   'No recent sample on display. Try an unfamiliar plankton meal with a neutral forecast.'
  $('instruction34').textContent=event?'Replay with today’s brain and the hunger and forecast from that moment. Change the bitterness below.':
   'Try a taste in a paused copy. The pond stays unchanged.'
  for(const el of $('recent34').children)el.setAttribute('aria-pressed',+el.value===i)
  $('water35').hidden=!p.waters
  $('odor35').value=Math.round(32*(event?.odor??c.nose.sense[3]))
  if(p.waters)$('instruction34').textContent='Vary the water scent and bitterness in this copy. Hunger and the approach forecast stay fixed.'
  preview(event?.b??2)
 }
 function show(){
  c=p.cells.find(o=>o.id===+$('fish34').value)
  if(!c)return
  const m=c.mouth,r=M.view(m).lesson
  $('recent34').replaceChildren()
  M.view(m).log.forEach((e,i)=>{
   const el=document.createElement('button')
   el.value=i
   el.textContent=Digestion.names[e.kind]+' · '+(c.age-e.age)+'t'
   el.onclick=()=>choose(i)
   $('recent34').append(el)
  })
  $('lesson34').textContent=p.tasting.mode==='reflex'||p.waters?.mode==='fixed'?'The fixed reflex keeps its original response to bitterness. Other networks can still learn.':
   r?'Last lesson · '+(r.signal<0?'Nausea':'Relief')+' arrived '+r.lag+' ticks after a remembered '+Digestion.names[r.kind].toLowerCase()+
    ' bite. The gut assigned '+Math.round(100*r.share)+'% of that reaction to bitterness '+r.b+'/4.':
   'Waiting for a digestive reaction to a sampled meal.'
  choose(0)
 }
 function refresh(){
  const s=p.tasting,fish=p.cells.filter(o=>!o.hunter||p.web?.nursery||p.web?.flexible)
  const ready=s&&fish.length&&p.memory&&p.reinforce&&p.context&&p.weather.diet
  $('live34').hidden=!ready;$('old34').hidden=!!ready
  $('add34').hidden=!p.column||!!s
  $('msg34').textContent=!p.column?'Start a water column to try contact tasting.':!s?
   'Add tasting to both basins. Residents keep their memories. Earlier columns also gain the intervening systems.'+
    (p.fly&&p.fly.mode!=='full'?' This also turns on both timing and sparse learning.':''):
   !fish.length?'No swimmers with a particle diet here. Try another basin.':'Turn on Memory, Reward and Local tastes to use contact tasting.'
  if(!ready)return
  $('counts34').textContent=(p.waters?Waters.names[p.waters.mode]:M.names[s.mode])+' · '+s.samples+' tests costing '+(s.samples*M.fee).toFixed(1)+' energy. '+
   s.spit+' spat out, '+(s.samples-s.spit)+' swallowed after testing and '+s.skip+' swallowed on trust. '+
   s.flips+' decisions differed from the starting reflex at the same hunger and forecast.'
  const menu=$('fish34')
  menu.replaceChildren()
  const rank=o=>10*Number(M.view(o.mouth).log.some(e=>e.spit!==e.reflex))+M.view(o.mouth).log.length
  for(const o of fish.sort((a,b)=>rank(b)-rank(a)))menu.add(new Option((o.hunter?'Hunter #':'Grazer #')+o.id,o.id))
  if(fish.includes(selected))menu.value=selected.id
  show()
 }
 function start(refreshAll){
  for(let i=0;i<=4;i++){
   const el=document.createElement('button')
   const [harm,total]=observed[i]
   const row=document.createElement('div'),label=document.createElement('b'),meter=document.createElement('div'),count=document.createElement('span')
   label.textContent=i+'/4'
   meter.style.setProperty('--harm',100*harm/total+'%')
   count.textContent=harm+' of '+total
   row.append(label,meter,count)
   $('risk34').append(row)
   el.value=i;el.textContent=i
   el.onclick=()=>preview(i)
   $('scale34').append(el)
  }
  $('odor35').oninput=()=>preview(+$('scale34').querySelector('[aria-pressed=true]').value)
  $('fish34').onchange=show
  $('add34').onclick=()=>{
   configureColumn('v34')
   for(const basin of strait.basins)basin.fly.mode='full'
   sync();refreshAll();update();render();save()
  }
  $('follow34').onclick=()=>PassageView.visit(strait.focus,c)
 }
 return {start,refresh}
})()
