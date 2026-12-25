'use strict'

const ReefLearning=(()=>{
 const $=id=>document.getElementById(id),N=Anemones,C=Curiosity
 const pct=v=>Math.round(v*100)+'%'
 const count=c=>c.curiosity?.models.reduce((s,m)=>s+m.n,0)??0
 const row=(body,values)=>{
  const tr=body.insertRow()
  for(const v of values)tr.insertCell().textContent=v
 }
 const meter=(label,value,note,color)=>'<div class="score43"><span>'+label+'</span><i><b style="background:'+color+';width:'+pct(value)+'"></b></i><span>'+note+'</span></div>'
 let morph=0,given=false,donor,recipient,models
 function risk(c,kind){
  return N.forecast(p.anemones?.mode,c.anemone.context,N.features(c,kind,p.plumes.mode==='blind'),c.age)
 }
 function compare(){
  const k=+$('test43').value
  $('risks43').innerHTML=[donor,recipient].map((c,i)=>{
   const r=risk(c,k)
   return meter(i?'Recipient':'Donor',r,pct(r)+' · '+(r>(p.anemones?.mode==='adaptive'?Reliability.limit:.18)?'skip':'visit'),i?'#97efca':'#ffb681')
  }).join('')
  $('explain43').textContent=(given?'Memory transferred. ':'The recipient has no sting memory. ')+
   (k===morph?'Testing the same color.':'Testing a different color.')+' The live fish are unchanged.'
  $('give43').disabled=given
  $('clear43').disabled=!given
 }
 function teach(){
  const c=p.cells.find(c=>c.id===+$('fish43').value)
  if(!c)return
  const train=sting=>{
   const d=structuredClone(c)
   N.hatch(d)
   // A controlled touch from directly ahead in open water. Both copies
   // are pain free before contact and sense the grazer's current water.
   d.x=60;d.y=70;d.z=52;d.a=0;d.pitch=0
   d.pain.levels.fill(0);d.pain.acute.fill(0);d.pain.sore.fill(0)
   const q={...p,memory:true,forecast:true,reinforce:true,frozen:false,
    web:null,anemones:{mode:p.anemones?.mode==='adaptive'?'adaptive':'learn',visits:0,stings:0,sting:sting?[morph]:[],beds:[{kind:morph,x:70,y:70,z:52,shut:0}]}}
   N.contact(q,d,{integration:{next:{asleep:false}}})
   return d
  }
  donor=train(true);recipient=train(false);given=false
  for(const [i,b] of [...$('morphs43').children].entries())b.setAttribute('aria-pressed',i===morph)
  $('cue43').textContent=N.names[morph]+' sting · test'
  $('test43').value=morph
  const m=c.anemone
  $('learned43').textContent=m?'Grazer #'+c.id+' · '+m.visits+' contacts · '+m.stings+' stings. Expected contact now · '+
   N.names.map((name,i)=>name+' '+pct(risk(c,i))).join(' / '):''
  compare()
 }
 function evidence(data){
  const menu=$('seed43')
  menu.add(new Option('All 24 seas','all'))
  for(const [i,r] of data.entries())menu.add(new Option(r.seed,i))
  menu.onchange=()=>{
   const rows=menu.value==='all'?data:[data[+menu.value]]
   const body=$('scores43')
   body.replaceChildren()
   for(const [arm,label] of Object.entries({own:'Own',local:'Same sea',foreign:'Other sea',erase:'Erased'})){
    const mean=fn=>rows.reduce((s,r)=>s+fn(r[arm])/r[arm].n,0)/rows.length
    row(body,[label,mean(r=>r.stings).toFixed(2),mean(r=>10*(r.nectar-r.stings)).toFixed(2),(100*mean(r=>r.alive)).toFixed(1)+'%'])
   }
   const colors=pair=>pair.split('').map(i=>N.names[i]).join(' and ')
   $('note43').textContent=rows.length===1?'Stinging here · '+colors(rows[0].home)+'. In the donor sea · '+colors(rows[0].away)+'.':
    rows.reduce((s,r)=>s+r.lived,0)+' founding grazers reached the split. Each sea counts equally.'
  }
  menu.onchange();$('study43').hidden=false
 }
 function lesson(){
  const n=+$('time42').value
  $('count42').textContent=n+' of 36 observations'
  $('next42').textContent=n===36?'Start over':'Next flash →'
  models=C.rules.map((_,k)=>{
   const m=C.memory()
   for(let j=0;j<n;j++){
    const b=C.pulse(431,k,k,j)
    C.lesson(m,C.forecast(m,b.flash),b.down)
   }
   return m
  })
  $('garden42').innerHTML=models.map((m,i)=>{
   const gain=C.interest(m,'progress'),error=C.interest(m,'surprise')
   return '<h4>'+Kelp.kinds[i]+' · '+C.rules[i]+'</h4>'+
    meter('Progress',gain,pct(gain),'#97efca')+meter('Surprise',error,pct(error),'#ffb681')
  }).join('')
  votes()
 }
 function votes(){
  const i=+$('expert42').value,n=+$('time42').value
  const {flash}=C.pulse(431,i,i,n),r=C.forecast(models[i],flash)
  $('flash42').textContent=(flash?'Gold':'Blue')+' flash · before observation '+(n+1)
  const body=$('votes42')
  body.replaceChildren()
  C.experts.forEach((e,j)=>row(body,[e,pct(r.votes[j]),pct(r.gate[j])]))
  $('guess42').textContent='Combined forecast · '+pct(r.value)+' chance of downward flow.'
 }
 function swimmer(){
  const c=p.cells.find(c=>c.id===+$('fish42').value),m=c?.curiosity
  $('learned42').textContent=m?'Inherited curiosity '+pct(m.gene)+' · '+m.turns+' turns. Progress drive · '+
   m.models.map((q,i)=>Kelp.kinds[i]+' '+pct(C.interest(q,'progress'))).join(' / '):''
 }
 function tab(id){
  if(id!=='reef43'&&id!=='curious42')return
  const sting=id==='reef43',v=sting?43:42
  const ok=!!(strait&&p.pain&&p.pursuit)
  const list=ok?p.cells.filter(c=>!sting||!c.hunter):[]
  const rank=c=>sting?c.anemone?.visits??0:count(c)
  const el=$('fish'+v)
  el.replaceChildren()
  for(const c of list.sort((a,b)=>rank(b)-rank(a)))el.add(new Option((c.hunter?'Hunter':'Grazer')+' #'+c.id,c.id))
  if(list.includes(selected))el.value=selected.id
  const sys=sting?p.anemones:p.curiosity
  $('live'+v).hidden=!ok
  $('mode'+v).value=sys?.mode??'off'
  $('counts'+v).textContent=!sys?'Choosing a mode installs it in every basin. Start a new sea to remove it.':
   p.basin.name+' · '+(sting?sys.visits+' contacts · '+sys.stings+' stings.':sys.lessons+' forecasts checked · '+sys.turns+' curiosity turns.')
  if(sting){
   const ready=list.length&&p.pain.mode==='local'
   $('missing43').hidden=!!ready
   $('trial43').hidden=el.hidden=!ready
   $('learned43').textContent=''
   if(ready)teach()
  }else{
   lesson()
   el.parentElement.hidden=!sys||!list.length
   swimmer()
  }
 }
 function start(change){
  if(location.protocol!=='file:')fetch('anemone-results.json?v=43').then(r=>r.json()).then(evidence).catch(()=>{$('study43').hidden=true})
  for(const [i,name] of N.names.entries()){
   $('test43').add(new Option(name,i))
   const b=document.createElement('button')
   const shade='rgb('+N.colors[i].map(x=>Math.round(255*x)).join(',')+')'
   b.style.setProperty('--petal',shade)
   const petals=Array.from({length:9},(_,k)=>'<path transform="rotate('+40*k+' 30 28)" d="M30 28 Q20 15 31 6 Q36 18 30 28"/>').join('')
   b.innerHTML='<svg viewBox="0 0 60 54" aria-hidden="true"><g fill="var(--petal)">'+petals+'</g><circle cx="30" cy="28" r="6" fill="#fff4ca"/></svg>'+name
   b.onclick=()=>{morph=i;teach()}
   $('morphs43').append(b)
  }
  $('give43').onclick=()=>{recipient.anemone.context=structuredClone(donor.anemone.context);given=true;compare()}
  $('clear43').onclick=()=>{recipient.anemone.context=Associations.hatch();given=false;compare()}
  $('fish43').onchange=teach
  $('test43').onchange=compare
  $('setup43').onclick=()=>$('restart21').click()
  $('to42').onclick=()=>change('curious42')
  $('to43').onclick=()=>change('reef43')
  $('to41').onclick=()=>change('future41')
  $('to40').onclick=()=>change('twins40')
  $('time42').oninput=lesson
  $('next42').onclick=()=>{$('time42').value=(+$('time42').value+1)%37;lesson()}
  Kelp.kinds.forEach((name,i)=>$('expert42').add(new Option(name,i)))
  $('expert42').value=1
  $('expert42').onchange=votes
  $('fish42').onchange=swimmer
  for(const [v,model] of [[42,C],[43,N]]){
   const menu=$('mode'+v)
   menu.add(new Option('Absent','off'))
   menu.options[0].disabled=true
   for(const [key,name] of Object.entries(model.modes)){
    menu.add(new Option(name,key))
    $('choice'+v).add(new Option(name,key))
   }
   menu.onchange=()=>{
    model.enable(strait,menu.value)
    tab(v===42?'curious42':'reef43')
    save();render();update()
   }
  }
 }
 return {start,tab}
})()
