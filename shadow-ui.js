'use strict'
const ShadowView=(()=>{
 const $=id=>document.getElementById(id),S=Shadows
 const colors=['#79efc4','#ffb585','#dab8ff']
 const fmt=x=>x.toFixed(2),pct=x=>(100*x).toFixed(1)+'%'
 let fish,swap=false,erase=false,loaded=false
 function silhouette(v,i){
  const scales=v.image.spots.map((k,j)=>{
   const fill=Markings.colors[k].map(x=>Math.round(255*x))
   return '<circle cx="'+(56+j*18)+'" cy="'+(51+3*Math.cos(1.25*j))+'" r="6.7" fill="rgb('+fill.join(',')+')" stroke="#061924" stroke-width="2"/>'
  }).join('')
  return '<svg viewBox="0 0 190 108" role="img" aria-label="'+v.image.spots.map(k=>Markings.names[k]).join(', ')+' spots">'+
   '<defs><linearGradient id="glint51'+i+'" x2="0" y2="1"><stop stop-color="#72b5b3"/><stop offset=".36" stop-color="#1d5266"/><stop offset=".7" stop-color="#103349"/><stop offset="1" stop-color="#60a0a0"/></linearGradient></defs>'+
   '<g fill="none" stroke="#86cdc0" stroke-width=".6" opacity=".45"><path d="M-6 23Q28 1 98 18T210 4M-6 19Q30 -4 104 13T220 0M-14 95Q50 76 97 90T208 74"/>'+
   '<circle cx="163" cy="32" r="5"/><circle cx="174" cy="22" r="3"/></g>'+
   '<g fill="#0a3445" stroke="#43888d" stroke-linejoin="round"><path d="M53 56Q31 29 10 31L26 54L13 81Q36 76 53 56M64 39Q82 24 119 13L112 37M67 66L61 86L88 74"/>'+
   '<path d="M36 53C75 37 107 7 159 42Q180 60 161 66Q113 91 73 70L36 58Z" fill="url(#glint51'+i+')"/>'+
   '<path d="M136 37Q124 54 142 69M116 64Q103 85 83 81Q93 69 116 64" stroke="#5c9291"/>'+
   '<circle cx="150" cy="46" r="7" fill="#ffdea3"/><circle cx="151" cy="46" r="5"/><circle cx="153" cy="44" r="1.6" fill="white"/></g>'+scales+'</svg>'
 }
 function grid([a,b]){
  const left=new Set(a.code),right=new Set(b.code)
  const g=$('neurons51').getContext('2d')
  g.clearRect(0,0,960,480)
  for(let i=0;i<Mushroom.units;i++){
   const j=left.has(i)?right.has(i)?2:0:right.has(i)?1:-1
   g.fillStyle=colors[j]??'#234758'
   g.beginPath();g.arc(15+30*(i%32),15+30*Math.floor(i/32),j<0?5:10,0,2*Math.PI);g.fill()
  }
  const common=a.code.filter(k=>right.has(k)).length
  $('code51').textContent=common+' of 26 active cells overlap. The 512 cells use the same inherited wiring as taste. Only the visual output weights learn from alarms.'
 }
 function chart(){
  const patterns=$('variant51').value==='similar'?[3,5]:[2,3]
  const pair=ShadowTrial.compare(fish,{swap,erase,patterns,backward:$('order51').value==='last',growth:+$('speed51').value})
  $('swap51').setAttribute('aria-pressed',swap);$('erase51').setAttribute('aria-pressed',erase)
  $('pair51').innerHTML=pair.map((v,i)=>'<article style="--tone:'+colors[i]+'">'+
   (i?'Quiet pattern':'Alarm pattern')+silhouette(v,i)+'<strong>'+(v.dodge?'Dodge':'Stay')+'</strong>'+
   '<div><b style="width:'+100*v.risk+'%"></b></div><span>'+fmt(v.risk)+' warning</span></article>').join('')
  const [a,b]=pair
  $('note51').textContent='Size and motion alone give both '+fmt(a.motion)+'. White marks the 0.15 dodge threshold. '+
   (erase?'The visual output weights are zero.':swap?'A copy learned the opposite pairing. Its weights now control both responses.':
    a.dodge===b.dodge?'Both shadows lead to the same decision.':'The five spots change the decision.')
  grid(pair)
 }
 function live(){
  const m=fish.shadow
  $('mode51').value=p.shadows?.mode??'watch'
  $('status51').textContent=!p.shadows?'Wide-field vision is off. The tank uses a copy.':
   S.modes[p.shadows.mode]+' · Grazer #'+fish.id+' completed '+m.samples+' forecasts. '+m.alerts+' were followed by an alarm. '+m.strokes+' early dodges.'
  const q=p.shadows&&m?.last
  $('last51').textContent=q?'At age '+q.age+' the motion warning was '+fmt(q.risk)+' and the v51 warning was '+fmt(q.value)+
   '. '+(q.y?'A close alarm followed.':'No close alarm followed.'):''
  $('hint51').textContent=Safety.modes[p.shadows?.mode]?
   'The live sea is using the light experiment. See Light & memory for its forecasts. The tank above uses the original v51 rule.':
   'Watch only learns without changing the route. Misread markings shifts each pigment at decision time. A grazer needs hunters, evasion, memory, forecasting and reinforcement. Frozen learning pauses updates. Off clears visual memory.'
 }
 function select(){
  fish=p.cells.find(c=>c.id===+$('fish51').value)
  chart();live()
 }
 function show(){
  if(!loaded&&location.protocol!=='file:'){
   loaded=true
   Promise.all(['shadows-results','shadow-control'].map(f=>fetch(f+'.json?v=51').then(r=>r.json())))
    .then(([rows,tests])=>study(rows,tests)).catch(()=>{loaded=false;$('study51').hidden=true})
  }
  const list=p.cells.filter(c=>!c.hunter),ok=!!(p.pursuit&&p.fly&&list.length)
  $('ready51').hidden=!ok;$('early51').hidden=ok
  if(!ok)return
  const el=$('fish51'),rank=c=>c.shadow?.learned??0
  el.replaceChildren()
  for(const c of list.sort((a,b)=>rank(b)-rank(a)))el.add(new Option('Grazer #'+c.id,c.id))
  if(list.includes(selected))el.value=selected.id
  select()
 }
 function study(data,tests){
  const el=$('seed51')
  el.add(new Option('All seas','all'))
  for(const seed of new Set(data.map(r=>r.seed)))el.add(new Option(seed,seed))
  el.onchange=$('measure51').onchange=()=>{
   const mode=$('measure51').value,body=$('rows51')
   const headers={threshold:['Warning','Caught','False alarms'],forecast:['Warning','Rank','Error'],behavior:['Rule','Dodges','Alive'],tank:['Match','Pairs','First','Last']}
   $('head51').innerHTML=headers[mode].map(t=>'<th>'+t+'</th>').join('')
   body.replaceChildren()
   const add=values=>{
    const tr=body.insertRow()
    for(const v of values)tr.insertCell().textContent=v
   }
   const match=r=>el.value==='all'||el.value===r.seed
   const watch=data.filter(r=>match(r)&&r.arm==='watch')
   const sum=(rs,f)=>rs.reduce((s,r)=>s+f(r),0)
   let caption
   if(mode==='forecast'){
    for(const [key,name] of Object.entries({native:'Current',presence:'Any shape',size:'Size',motion:'Motion',learn:'Learned',shift:'Shifted'})){
     const rank=sum(watch,r=>r.scores[key].wins/r.eligible)/watch.length
     const error=sum(watch,r=>r.scores[key].loss/r.compared)/watch.length
     add([name,pct(rank),key==='presence'?'—':error.toFixed(5)])
    }
    caption='On '+sum(watch,r=>r.compared).toLocaleString('en-US')+' matched forecasts, '+sum(watch,r=>r.positive)+' preceded an alarm. Rank measures how often the same fish warned more before an alarm than before calm. Higher rank and lower mean squared error are better. Any shape ranks by presence alone.'
   }else if(mode==='threshold'){
    for(const [key,name] of Object.entries({native:'Current',motion:'Motion',learn:'Learned',shift:'Shifted'})){
     const hits=sum(watch,r=>r.scores[key].hit/r.positive)/watch.length
     const falseAlarms=sum(watch,r=>r.scores[key].falseAlarm/(r.compared-r.positive))/watch.length
     add([name,pct(hits),pct(falseAlarms)])
    }
    caption='At a warning of 0.15 or higher, how many upcoming alarms did the grazer catch? How often did it warn during calm? These forecasts were recorded with early dodges disabled. Each sea counts equally.'
   }else if(mode==='behavior'){
    for(const [key,name] of Object.entries({watch:'Watch',motion:'Motion',learn:'Learned',shift:'Shifted'})){
     const rows=data.filter(r=>match(r)&&r.arm===key),n=sum(rows,r=>r.n)
     add([name,fmt(sum(rows,r=>r.strokes)/n),pct(sum(rows,r=>r.alive)/n)])
    }
    caption='Early dodge strokes per founding grazer and survival after 360 ticks. These populations swim independently from the same initial conditions.'
   }else{
    const rows=tests.filter(r=>match(r)&&!r.fixed)
    for(let i=0;i<=5;i++){
     const n=sum(rows,r=>r.groups[i].n)
     if(n)add([i,n,sum(rows,r=>r.groups[i].errors),sum(rows,r=>r.groups[i].lateErrors)])
    }
    caption='Match counts identical spots in each random pair. First and Last count errors when the alarm lesson came first or last. The grazer had to dodge only the pattern paired with the alarm. Both swimmers approached the same way.'
   }
   $('caption51').textContent=caption
   const example=watch.flatMap(r=>r.examples).find(e=>e.y)
   $('case51').textContent=example&&mode==='forecast'?'Before one alarm, #'+example.id+' at age '+example.age+
    ' gave a motion warning of '+fmt(example.pred.motion)+' and learned warning of '+fmt(example.pred.learn)+'.':''
  }
  el.onchange();$('study51').hidden=false
 }
 function start(change){
  for(const [k,label] of Object.entries(S.modes)){
   $('mode51').add(new Option(label,k))
   if(k!=='off')$('shadows51').add(new Option(label,k))
  }
  $('fish51').onchange=select
  $('swap51').onclick=()=>{swap=!swap;erase=false;chart()}
  $('erase51').onclick=()=>{erase=!erase;swap=false;chart()}
  $('order51').onchange=$('speed51').onchange=$('variant51').onchange=chart
  $('setup51').onclick=()=>$('restart21').click()
  $('prior50').onclick=()=>change('wait50')
  $('sparse51').onclick=()=>change('fly33')
  $('shared51').onclick=()=>{change('fly33');SharedView.open()}
  $('apply51').onclick=()=>{
   S.enable(strait,$('mode51').value)
   live();save();render();update()
  }
 }
 return {start,show,silhouette}
})()
