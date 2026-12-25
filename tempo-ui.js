'use strict'
const TempoView=(()=>{
 const percent=x=>Math.round(100*x)+'%'
 const fishIcon='<svg viewBox="0 0 64 35" width="54" height="30" aria-hidden="true"><path fill="currentColor" d="M2 4 Q6 18 2 31 L16 21 Q45 39 62 18 Q45 -3 16 14 Z"/><path fill="currentColor" d="M23 10 L21 1 Q35 2 41 10 M39 25 Q29 36 24 34 L27 24"/><path fill="#134751" d="M33 17 Q27 24 21 18 Q26 14 33 17" opacity=".65"/><circle cx="51" cy="15" r="3" fill="#0b3541"/><circle cx="52" cy="14" r="1" fill="#f6fff0"/></svg>'
 function bar(title,probability,icon=false){
  const percentPush=percent(probability)
  return '<div class="chance62"><div>'+(icon?fishIcon:'')+'<span>'+title+'</span><b>'+percentPush+' push</b></div>'+
   '<div class="meter62"><i style="width:'+percentPush+'"></i></div></div>'
 }
 function twins(){
  const d=+$('delay62').value,n=+$('breaks62').value,edit=$('edit62').value
  $('ticks62').value=d;$('count62').value=n
  const a=TempoLab.practice(12),b=TempoLab.practice(d,n)
  const test=(u,v)=>TempoLab.test(u,edit==='erase',edit==='swap'?v:null)
  const blue=test(a,b),green=test(b,a)
  $('history62').textContent='Green had '+n+' extra '+(n===1?'attempt':'attempts')+' cut short before contact.'
  const label=(name,result)=>bar(name+' · '+(edit==='erase'?'erased':Math.round(result.rows[1].ticks)+' ticks expected'),result.probability,true)
  $('twins62').innerHTML=label('Blue',blue)+label('Green',green)
  const delta=Math.round(100*green.probability)-Math.round(100*blue.probability)
  $('answer62').textContent=delta?'Green is '+Math.abs(delta)+' percentage '+(Math.abs(delta)===1?'point':'points')+
   (delta>0?' more':' less')+' likely to push than Blue.':'Both have the same rounded chance of pushing.'
 }
 function inspect(){
  const fish=p.cells.find(c=>c.id===+$('subject62').value)
  if(!fish)return
  const {tempo:m,touch}=fish.nest,t=m.last
  const q=Tempo.estimate(m,TempoLab.x,touch,p.nests.mode)
  $('log62').textContent=m.lessons+' timing lessons. Last '+(t.push?'push':'carry')+' · '+t.ticks+' ticks · '+
   ({unseen:'lost sight after contact',delivered:'reached rim',missed:'missed rim',interrupted:'interrupted before contact'})[t.outcome]+'.'
  const odds=[bar('Current brain',q.probability)]
  if(p.nests.mode==='tempo'||p.nests.tracks)odds.push(bar('Time erased',q.untimed),bar('Interruptions erased',q.timeonly))
  odds.push(bar('Both erased',q.base))
  $('odds62').innerHTML=odds.join('')
  $('explain62').textContent='On the same test shell, this fish predicts '+Math.round(q.rows[1].ticks)+' ticks to push and '+Math.round(q.rows[0].ticks)+' to carry. These probes leave its memories intact.'
  $('follow62').onclick=()=>{
   $('languageLab').close();selected=fish
   document.querySelector('[data-mode="inspect"]').click();select(fish)
  }
 }
 function show(){
  twins()
  const s=p.nests,k=s?.tempo
  $('live62').hidden=!k
  if(!k)return
  $('summary62').textContent=s.approach.plans+' choices in '+p.basin.name+'. The new predictions changed '+k.changed+
   ' of them compared with the same fish ignoring both predictions on that stroke.'
  const list=p.cells.filter(c=>c.nest?.tempo?.last).sort((a,b)=>b.nest.tempo.lessons-a.nest.tempo.lessons)
  const sel=$('subject62')
  sel.replaceChildren()
  for(const c of list)sel.add(new Option('Fish '+c.id+' · '+c.nest.tempo.lessons+' lessons',c.id))
  if(list.includes(selected))sel.value=selected.id
  $('follow62').hidden=$('probe62').hidden=!list.length
  if(list.length)inspect()
  else $('summary62').textContent+=' Let the fish swim until one finishes an attempt.'
 }
 function start(tab){
  $('delay62').oninput=$('breaks62').oninput=$('edit62').onchange=twins
  $('reset62').onclick=()=>{
   $('delay62').value=48;$('breaks62').value=0;$('edit62').value='keep';twins()
  }
  $('subject62').onchange=inspect
  $('compare62').onclick=()=>{tab('approach61');$('approach61').scrollIntoView({block:'start'})}
  $('spawn62').onclick=()=>{
   $('languageLab').close();$('reset').click()
   $('regime').value='column';$('system21').value='combined'
   $('regime').dispatchEvent(new Event('change'))
   $('nestRule56').value='tempo';$('life38').value='long';$('webRule54').value='hunt'
   $('surge57').checked=true;$('bank61').checked=false
   options38();$('nestRule56').focus()
  }
 }
 return {show,start}
})()
