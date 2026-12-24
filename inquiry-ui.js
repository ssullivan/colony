'use strict'
const InquiryView=(()=>{
 const $=id=>document.getElementById(id),Q=Inquiry
 let fish,trial,shift=false,timer
 function bloom({kind,x,y}){
  const hue=kind?'#ffc670':'#ff8498'
  const arms=Array.from({length:14},(_,i)=>'<g transform="rotate('+i*360/14+')">'+
   '<path d="M0 0 Q-2 -3 0 -'+(6+i%3)+'" stroke="'+hue+'" fill="none" stroke-width="1.5"/>'+
   '<circle cy="-'+(6+i%3)+'" r="1" fill="#fff5cd"/></g>').join('')
  return '<g transform="translate('+x+' '+y+')"><circle r="13" fill="'+hue+'" opacity=".12"/>'+arms+
   '<circle r="4" fill="#482446" stroke="'+hue+'"/><circle r="1.6" fill="'+hue+'"/>'+
   '<text fill="'+hue+'" y="'+(kind?18:-13)+'" text-anchor="middle">'+Anemones.names[kind]+'</text></g>'
 }
 function frame(){
  const i=+$('frame49').value,[x,y,a]=trial.path[i],end=i===trial.path.length-1
  const points=trial.path.slice(0,i+1).map(([x,y])=>x+','+y).join(' ')
  $('map49').innerHTML='<svg role="img" aria-label="Overhead view of the grazer swimming toward '+(Anemones.names[trial.kind]??'open water')+'" viewBox="21 28 110 90">'+
   '<g fill="none" stroke="#76cabb" opacity=".18" stroke-width=".4">'+
   Array.from({length:10},(_,j)=>'<path d="M17 '+(76+j*5)+'q37 44 78 5t57 -9"/>').join('')+'</g>'+
   trial.beds.map(bloom).join('')+
   '<circle cx="50" cy="70" r="1" fill="#abffdb"/><polyline points="'+points+'" fill="none" stroke="#abffdb" stroke-width=".9" stroke-dasharray="1.5 1.1"/>'+
   '<g transform="translate('+x+' '+y+') rotate('+(a*180/Math.PI)+')">'+
   '<path d="M-3 0 L-10 -3 L-8 0 L-10 3 Z" fill="#ffbd76"/>'+
   '<path d="M0 0 Q-5 -6 -1 -5 L4 0 L-1 5 Q-5 6 0 0" fill="#5abea8"/>'+
   '<path d="M-7 0 Q1 -5 6 -1 Q8 1 5 2 Q1 4 -7 0" fill="#bcffe0"/>'+
   (end&&trial.tap?'<path d="M2 0 Q7 -4 10 -1 Q6 2 2 0" fill="#ffe499"/>':'')+
   '<circle cx="4" cy="-.6" r=".94" fill="#093a46"/></g></svg>'
  $('tick49').textContent=i+' / '+(trial.path.length-1)
  $('outcome49').textContent=!end?'Swimming…':trial.kind==null?'No contact before time ran out.':
   (trial.tap?'Tap':'Visit')+' · '+Anemones.names[trial.kind]+' · '+(trial.energy>0?'+':'')+trial.energy+' energy · '+trial.pulse.toFixed(2)+' pain'
  const n=trial.next
  $('test49').textContent=!end?'Watch for the first touch.':
   (trial.answered?(shift?'Rose changed. The check misled the grazer. ':'The sting explains the brief curl. '):'The curl is still a mystery. ')+
   'A new fan tail holds its curl beside safe Ice. Your grazer predicts '+n.risk.toFixed(2)+' pain and '+(n.visit?'visits.':'skips it.')
 }
 function draw(){
  clearInterval(timer)
  trial=InquiryTrial.run(p,fish,$('rule49').value,shift)
  $('frame49').value=$('frame49').max=trial.path.length-1
  $('shift49').setAttribute('aria-pressed',shift)
  frame()
 }
 function live(){
  const s=p.anemones,mode=s?.fins?.inquiry,m=fish.anemone?.context.query
  $('mode49').value=mode??'tap'
  $('status49').textContent=(mode?Q.modes[mode]+' · ':'Investigation off · ')+'Grazer #'+fish.id+' has started '+(m?.attempts??0)+
   ' checks and answered '+(m?.resolved??0)+'.'+(m?.last?' Last check at age '+m.last.age+' · '+Anemones.names[m.last.kind]+(m.last.answered?' matched.':' left the question open.'):'')
  $('setupNote49').textContent='Enables learning by tail, second looks, recognition and wake sensing. '+
   (s?'Keeps your existing anemones.':'Adds seasonal gardens.')+' Checks need memory, forecasting and reinforcement with learning unfrozen.'
 }
 function select(){
  fish=p.cells.find(c=>c.id===+$('fish49').value)
  draw();live()
 }
 function show(){
  const list=p.cells.filter(c=>!c.hunter)
  const ok=!!(p.pursuit&&p.pain?.mode==='local'&&p.social&&list.length)
  $('ready49').hidden=!ok;$('early49').hidden=ok
  if(!ok)return
  const rank=c=>c.anemone?.context.query?.resolved??0,el=$('fish49')
  el.replaceChildren()
  for(const c of list.sort((a,b)=>rank(b)-rank(a)))el.add(new Option('Grazer #'+c.id,c.id))
  if(list.includes(selected))el.value=selected.id
  select()
 }
 function study(data){
  const el=$('seed49')
  el.add(new Option('All seas','all'))
  for(const seed of new Set(data.map(r=>r.seed)))el.add(new Option(seed,seed))
  el.onchange=$('score49').onchange=()=>{
   const body=$('rows49'),cost=$('score49').value==='cost'
   $('head49').innerHTML=(cost?['Rule','Stings','Energy','Alive']:['Rule','Tries','Answers','Reused']).map(s=>'<th>'+s+'</th>').join('')
   body.replaceChildren()
   const labels={passive:'Usual',near:'Nearest',visit:'Full visit',tap:'Match tap'}
   for(const arm of Object.keys(labels)){
    const rows=data.filter(r=>r.arm===arm&&(el.value==='all'||r.seed===el.value))
    const sum=k=>rows.reduce((t,r)=>t+r[k],0),n=sum('n')
    const values=cost?[(sum('stings')/n).toFixed(2),(sum('direct')/n).toFixed(2),(100*sum('alive')/n).toFixed(1)+'%']:
     [sum('attempts'),sum('resolved'),sum('reused')]
    const tr=body.insertRow()
    for(const v of [labels[arm],...values])tr.insertCell().textContent=v
    if(arm==='tap'){
     const example=rows.find(r=>r.examples.length),e=example?.examples[0]
     $('example49').textContent=e?'One changed forecast in '+example.seed+' · At age '+e.age+', grazer #'+e.id+' saw a '+
      Dialect.tails[e.tail].toLowerCase()+' tail '+(e.held?'hold its curl':'relax')+' at '+Anemones.names[e.k]+
      '. Its warning was '+e.value.toFixed(2)+' with the lesson and '+e.other.toFixed(2)+' without it. The colony '+(e.y?'stung.':'was safe.'):'No forecast changed in this sea.'
     const error=k=>(rows.reduce((t,r)=>t+r[k]/r.seen,0)/rows.length).toFixed(4)
     $('shadow49').textContent='Matching taps · Prediction error on '+sum('seen')+' other-tail sightings averaged '+error('loss')+
      '. A second memory that skipped lessons from those checks scored '+error('without')+' on the same sightings. Lower is better.'
    }
   }
   $('caption49').textContent=(cost?'Stings, direct anemone energy and survival per founder.':'Totals for founders. Reused counts later sightings of the other tail where a check changed the prediction.')+
    ' Nearest taps the closest eligible colony. Full visit and Match tap seek the observed color, whatever it is.'
  }
  el.onchange();$('study49').hidden=false
 }
 function start(change){
  for(const [k,label] of Object.entries(Q.modes))for(const id of ['mode49','rule49','inquiry49'])$(id).add(new Option(label,k))
  $('rule49').value='tap'
  $('fish49').onchange=select
  $('rule49').onchange=draw
  $('frame49').oninput=()=>{clearInterval(timer);frame()}
  $('replay49').onclick=()=>{
   clearInterval(timer)
   const bar=$('frame49')
   bar.value=0;frame()
   timer=setInterval(()=>{
    if(!$('languageLab').open||$('inquire49').hidden){clearInterval(timer);return}
    bar.stepUp();frame()
    if(bar.value===bar.max)clearInterval(timer)
   },Math.max(55,1800/+bar.max))
  }
  $('shift49').onclick=()=>{shift=!shift;draw()}
  $('setup49').onclick=()=>$('restart21').click()
  $('prior48').onclick=()=>change('tails48')
  $('apply49').onclick=()=>{
   const added=!p.anemones
   if(p.anemones?.fins?.mode!=='local'){
    Anemones.enable(strait,'faces')
    if(added){Thickets.plant(strait);Turnover.cycle(strait)}
    if(!p.lateral)Lateral.enable(strait)
    Mirror.enable(strait,'motion')
    Dialect.enable(strait,'local')
   }
   Inquiry.enable(strait,$('mode49').value)
   live();save();render();update()
  }
  if(location.protocol!=='file:')fetch('inquiry-results.json?v=49').then(r=>r.json()).then(study).catch(()=>{$('study49').hidden=true})
 }
 return {start,show}
})()
