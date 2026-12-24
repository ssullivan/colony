'use strict'

const DigestionView=(()=>{
 const $=id=>document.getElementById(id),D=Digestion
 const pct=x=>Math.round(100*x)+'%',signed=x=>(x>0?'+':'')+x.toFixed(2)
 let animal,trials,gap,pulse=0
 // These copies have no motor or metabolism. All four use the same
 // stomach noise and the same temperature history, even when diving.
 function trial(mode){
  const q={digestion:{...p.digestion,mode},memory:true,reinforce:true}
  const c=structuredClone({body:animal.body,gut:animal.gut,palate:animal.palate})
  Object.assign(c,{x:400,y:180,e:80})
  Object.assign(c.gut,{packets:[],full:0,nausea:0,relief:0})
  Object.assign(c.palate,{traces:[],history:[]})
  const water=$('water28').value,bad=+$('bad28').value
  const events=[],curve=[]
  for(let t=0;t<=160;t++){
   c.z=water==='cold'?156:water==='warm'?18:18+Math.min(138,Math.max(0,t-gap)*3)
   c.body.pressure=Body.pressure(c.z)
   const before=q.digestion.meals,n=c.palate.samples
   D.tick(q,c)
   if(q.digestion.meals>before){
    const first=c.gut.packets.some(r=>r.steps===1&&r.age===t)
    const both=q.digestion.meals-before===2
    events.push({t,source:both?null:first?0:1,credit:n===c.palate.samples?[]:c.palate.history[0].credit,
     sick:!both&&bad===(first?0:1)})
   }
   if(t===0||t===gap){
    const k=+(t>0)
    D.swallow(q,c,{shear:{choice:null}},k,k===bad?-16:38)
   }
   curve.push([c.gut.relief,c.gut.nausea])
  }
  return {curve,events}
 }
 function draw(){
  const el=$('chart28'),w=el.clientWidth,h=178
  if(!w||!trials)return
  el.width=2*w;el.height=2*h
  const ctx=el.getContext('2d')
  ctx.scale(2,2);ctx.font='12px Arial'
  const X=t=>12+t*(w-24)/160
  function line(t,top,end,color,width=1){
   ctx.beginPath();ctx.moveTo(X(t),top);ctx.lineTo(X(t),end)
   ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()
  }
  for(let t=0;t<=160;t+=40){
   line(t,52,152,'#234550')
   ctx.textAlign=t===0?'left':t===160?'right':'center'
   ctx.fillStyle='#a4c2c5';ctx.fillText(t===160?'160 ticks':t,X(t),169)
  }
  const {events,curve}=trials.trace
  ctx.textAlign='left'
  for(const [k,color] of ['#adf7ce','#ff958b'].entries()){
   ctx.fillStyle=color;ctx.fillText(k?'Nausea':'Relief',w-67,k?141:75)
   ctx.beginPath()
   curve.forEach((v,t)=>ctx.lineTo(X(t),103+(k?1:-1)*46*v[k]))
   ctx.lineWidth=2;ctx.strokeStyle=color;ctx.stroke()
  }
  events.forEach(({t},i)=>line(t,49,153,i===pulse?'#fff':'#89acb3',i===pulse?2:1))
  for(const [i,t] of [0,gap].entries()){
   const color=i?'#ffd078':'#a3dcff'
   line(t,21+i*19,103,color)
   ctx.fillStyle=color;ctx.fillText(D.names[i]+' · '+t,X(t)+5,18+i*19)
  }
 }
 function display(){
  const e=trials.trace.events[pulse]
  $('first28').setAttribute('aria-pressed',pulse===0)
  $('second28').setAttribute('aria-pressed',pulse===1)
  $('effect28').textContent='Tick '+e.t+' · '+(e.source==null?'Both bites arrived together. The swimmer feels one net pulse of relief.':
   (e.sick?'Nausea':'Relief')+' from '+D.names[e.source].toLowerCase()+'. Which bite gets the credit?')
  $('shares28').replaceChildren()
  for(const [mode,name] of Object.entries(D.policies)){
   const {credit}=trials[mode].events[pulse]
   const row=document.createElement('div'),bar=document.createElement('span')
   const part=credit.find(r=>r.kind===0)?.share??0
   bar.style.setProperty('--part',pct(part))
   if(!credit.length)bar.className='empty'
   row.append(name,bar,credit.length?pct(part)+' / '+pct(1-part):'—')
   $('shares28').append(row)
  }
  $('explain28').textContent='Shares read left to right, plankton / amber. '+(e.source==null?
   'The two effects partly cancel.': 'The learned delay assigned '+pct(trials.trace.events[pulse].credit.find(r=>r.kind===e.source)?.share??0)+' to the bite that caused this reaction.')
  draw()
 }
 function simulate(){
  gap=+$('gap28').value
  $('gapOut28').textContent=gap+' ticks'
  trials=Object.fromEntries(Object.keys(D.policies).map(mode=>[mode,trial(mode)]))
  $('second28').disabled=trials.trace.events.length<2
  if($('second28').disabled)pulse=0
  display()
 }
 function select(){
  animal=p.cells.find(c=>c.id===+$('animal28').value)
  if(!animal)return
  const g=animal.gut,m=animal.palate
  $('scene28').textContent='Feed four copies the same two bites. One will make them sick. The learned delay starts at '+m.delay.toFixed(1)+' ticks.'
  const rule=p.digestion.mode==='trace'?p.relearning?.rule??'trace':p.digestion.mode
  $('body28').textContent=(rule==='ordered'?'Order and timing':D.policies[rule])+' · '+g.packets.length+' of 4 stomach slots full · '+pct(g.nausea)+' nausea · '+pct(g.relief)+' relief · '+m.samples+' reactions assigned.'+
   (!p.memory||!p.reinforce||p.frozen?' Live taste learning is off.':'')
  const garden=p.forest.garden
  if(garden)$('body28').textContent+=' Kelp buds in this basin · '+garden.grown+' grown, '+garden.eaten+' eaten, '+garden.shed+' shed.'
  $('food28').textContent='Flavor preferences · '+D.names.map((s,i)=>s+' '+signed(D.estimate(p,animal,i))).join(' · ')
  $('arms28').textContent='Digestive feedback by forecast · '+m.advisers.map((v,i)=>Judgment.names[i]+' '+signed(v)).join(' · ')
  $('history28').replaceChildren('Recent reactions, newest first')
  for(const r of m.history){
   const el=document.createElement('p')
   el.textContent=(r.signal>0?'Relief':'Nausea')+' · '+r.credit.map(v=>D.names[v.kind]+' '+v.age+' ticks earlier ('+pct(v.share)+')').join(' · ')
   $('history28').append(el)
  }
  if(!m.history.length)$('history28').textContent='No reactions assigned yet.'
  pulse=0;simulate()
 }
 function refresh(){
  $('start28').hidden=!!p.digestion&&!!p.cells.length
  $('living28').hidden=!$('start28').hidden
  $('add28').hidden=!p.column||!!p.digestion
  $('old28').textContent=!p.column?'Set up a water column to try delayed digestion.':
   p.digestion?'No swimmers here. Try the other basin under Migration.':
   'Keep the residents and their memories. Give both basins delayed digestion and edible kelp buds. Single columns also gain a second basin and the earlier senses.'
  if(!$('start28').hidden)return
  const el=$('animal28')
  el.replaceChildren()
  for(const c of p.cells.slice().sort((a,b)=>b.palate.samples-a.palate.samples))
   el.add(new Option('#'+c.id+' · '+(p.predation&&c.hunter?'Hunter':'Grazer')+' · '+c.palate.samples+' reactions',c.id))
  if(selected&&p.cells.includes(selected))el.value=selected.id
  select()
 }
 function study(){
  if(location.protocol==='file:')return
  const seed=$('seed28')
  Promise.all(['garden','results'].map(name=>fetch('digestion-'+name+'.json?v=28').then(r=>r.json()))).then(data=>{
   for(const name of new Set(data[0].map(r=>r.seed)))seed.add(new Option(name,name))
   seed.disabled=false
   seed.onchange=()=>{
    const rows=data.map(set=>set.filter(r=>!seed.value||r.seed===seed.value))
    for(const [i,mode] of Object.keys(D.policies).entries()){
     const cells=$('rows28').rows[i].cells
     for(const [k,set] of rows.entries()){
      const group=set.filter(r=>r.mode===mode)
      const sum=key=>group.reduce((n,r)=>n+r[key],0)
      cells[1+k*2].textContent=sum('alive')
      cells[2+k*2].textContent=mode==='none'?'—':(100*sum('matched')/sum('overlap')).toFixed(1)+'%'
     }
    }
   }
  }).catch(()=>{seed.disabled=true})
 }
 function start(refreshAll){
  study()
  $('add28').onclick=()=>{configureColumn('v28');sync();refreshAll();update();render();save()}
  $('animal28').onchange=select
  for(const id of ['gap28','water28','bad28'])$(id).oninput=simulate
  $('first28').onclick=()=>{pulse=0;display()}
  $('second28').onclick=()=>{pulse=1;display()}
  new ResizeObserver(draw).observe($('chart28'))
 }
 return {start,refresh}
})()
