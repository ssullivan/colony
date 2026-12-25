'use strict'

const LivingReefView=(()=>{
 const $=id=>document.getElementById(id),R=LivingReef
 const names=['Green','Gold'],colors=['#7af6bf','#ffc26d']
 let id=0,preview=false
 function show(){
  const ready=!!p.reef86
  $('live86').hidden=!ready
  $('start86').hidden=ready
  if(!ready){
   const ok=p.pain&&strait?.basins.every(q=>q.plumes&&q.ledges&&!q.grounds)
   $('add86').hidden=!ok
   $('explain86').textContent=ok?'Your existing sea is unchanged. Plant beds in all basins to catch future food. Fish keep their learned weights.':
    'Choose Set up a pond, then Combined and Living Reef under Ordinary food. Existing feeding grounds stay in your current sea.'
   return
  }
  const menu=$('basin86')
  menu.replaceChildren()
  strait.basins.forEach((b,i)=>menu.add(new Option(b.basin.name,i)))
  menu.value=String(strait.focus)
  id=0;preview=false
  refresh()
 }
 function refresh(){
  const q=strait.basins[+$('basin86').value],r=q.reef86
  const t=q.t+(preview?R.until(q.t):0),phase=R.night(t)?'Night':'Day'
  $('flip86').setAttribute('aria-pressed',preview)
  $('flip86').textContent=preview?'Back to now':'Preview '+(R.night(t)?'dawn':'dusk')
  $('phase86').textContent=phase+(preview?' · preview':' · '+R.until(q.t)+' ticks to the turn')
  const map=$('map86'),stock=r.beds.map(()=>0)
  for(const f of q.food)if(f.bed86!=null)stock[f.bed86]++
  map.replaceChildren()
  for(const [j,b] of r.beds.entries()){
   const active=R.open(r,b,t),button=document.createElement('button')
   // Pull markers toward their slot centres so neighbours and the
   // focus ring remain separate on small screens.
   const spread=(f,n)=>100*(Math.floor(f*n)*.74+.37+f*n*.26)/n
   button.style.cssText='left:'+spread(b.x/W,6)+'%;top:'+spread(b.y/720,4)+'%;--tone:'+colors[b.scent]
   button.dataset.open=active
   button.setAttribute('aria-label','Bed '+(j+1)+', '+names[b.scent]+' scent, '+(b.deep?'deep':'shallow')+', '+(active?'feeding':'cover'))
   button.textContent=b.deep?'D':'S'
   button.onclick=()=>select(j)
   map.append(button)
  }
  function select(j){
   id=j
   const b=r.beds[id],active=R.open(r,b,t)
   for(const [k,el] of [...map.children].entries())el.setAttribute('aria-pressed',k===j)
   $('bed86').textContent=names[b.scent]+' scent · '+Math.round(b.z)+' m · '+(active?'Feeding':'Cover')
   $('detail86').textContent=preview?'Only the calendar changes in this preview. The fish and food stay paused.':
    stock[j]+' food particles held here · '+b.meals+' meals taken here since planting.'
  }
  select(id)
  $('counts86').textContent=r.deliveries+' particles caught by beds · '+r.meals+' meals eaten · '+r.watch+' hunter ticks in cover · '+r.strikes+' contacts from cover · '+r.kills+' captures'
  if(!q.predation)$('counts86').textContent+=' · Predators are off'
 }
 function start(){
  $('basin86').onchange=()=>{id=0;refresh()}
  $('flip86').onclick=()=>{preview=!preview;refresh()}
  $('add86').onclick=()=>{
   R.enable(strait)
   show();render();save()
  }
 }
 return {show,start}
})()
