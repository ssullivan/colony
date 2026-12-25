'use strict'

const RelearningView=(()=>{
 const $=id=>document.getElementById(id),R=Relearning,T=RelearningTrial
 const keys=['ordered','fifo',...T.modes]
 const signed=x=>(x>0?'+':'')+x.toFixed(2)
 const pct=x=>Math.round(100*x)+'%'
 let animal,env,trials,results
 function row(id,items){
  const tr=$(id).insertRow()
  for(const value of items)tr.insertCell().textContent=value
  return tr
 }
 // Observer only. Internal particle values never reach the taste model.
 function food(){
  if(!p.relearning||!$('particles30').open)return
  const site=$('patch30').value,list=$('particle30')
  const position=v=>(v+26)/70*100+'%'
  const all=p.food.filter(f=>f.payload!=null&&(!site||regions.zone(f)===+site))
  let changed=0
  list.replaceChildren()
  for(let k=0;k<3;k++){
   const items=all.filter(f=>f.kind===k)
   const div=document.createElement('div'),icon=document.createElement('canvas')
   icon.width=160;icon.height=110
   Forage.paint(icon.getContext('2d'),k,80,55,k===1?14:11,.47,true)
   const label=document.createElement('span')
   label.textContent=Digestion.names[k]+' × '+items.length
   const strip=document.createElement('div')
   strip.className='strip30'
   strip.style.color=['#b4f785','#ffd48a','#ffbfda'][k]
   strip.style.setProperty('--zero',position(0))
   if(site){
    const target=document.createElement('b')
    target.style.left=position(regions.nutrition(p,+site,k))
    strip.append(target)
   }
   items.forEach((f,i)=>{
    const value=regions.nutrition(p,regions.zone(f),k)
    if((value<0)!==(f.payload<0))changed++
    const dot=document.createElement('i')
    dot.title='Particle '+signed(f.payload)+' · Local target '+signed(value)
    dot.style.left=position(f.payload);dot.style.top=(5+i*13%32)+'px'
    strip.append(dot)
   })
   div.append(icon,label,strip)
   list.append(div)
  }
  $('water30').textContent=all.length?changed+' of '+all.length+' particles have the opposite effect from the current local target. Kelp, vent food and hand feeding are excluded.':'No natural particles here right now.'
 }
 function inspect(){
  const m=animal.palate.flex,s=p.relearning
  const mode=R.conditions[s.condition]
  $('live30').textContent=mode+' · '+m.units.length+' of 8 scent neighborhoods learned · '+m.count+' updates. '+
   'Learning rate '+pct(m.rate)+' · Tuning width '+m.width.toFixed(2)+' · Memory retention '+pct(m.retention)+'.'
  if(!p.context||!p.memory||!p.reinforce||!Plumes.paired(p)||p.digestion.mode==='none'||p.frozen)
   $('live30').textContent+=' Current settings disable new scent learning.'
  const container=$('units30')
  container.replaceChildren()
  if(m.units.length){
   const legend=document.createElement('p')
   legend.textContent='The four bars show the remembered smell. Values are the fast network’s predictions for plankton, amber and pearl. A dash means no experience.'
   container.append(legend)
  }
  for(const u of m.units){
   const unit=document.createElement('div')
   for(const [k,v] of u.center.entries()){
    const bar=document.createElement('i')
    bar.style.setProperty('--reading',pct(v))
    bar.style.color=Plumes.colors[k];unit.append(bar)
   }
   for(let i=0;i<3;i++){
    const val=document.createElement('span')
    val.textContent=u.mass[i]?signed(u.values[i]):'—'
    unit.append(val)
   }
   container.append(unit)
  }
  $('recent30').textContent=R.history(m).length?'Recent associations, newest first. The last column shows the reaction felt later. Several bites can share a reaction.':'No reactions assigned yet.'
  $('history30').replaceChildren()
  for(const h of R.history(m))row('history30',[Digestion.names[h.kind],signed(h.fast),signed(h.slow),signed(h.chosen),signed(h.signal)])
 }
 function display(){
  if(!trials)return
  const i=+$('step30').value
  const s=trials.ordered.steps[i]
  compare()
  $('count30').textContent=i===0?'Arrival':Array.from({length:i},(_,k)=>Digestion.names[trials.ordered.steps[k+1].kind]).join(' → ')
  $('outcome30').replaceChildren()
  for(const [key,label] of [['away','More energy here'],['home','At the reef']]){
   const part=document.createElement('span')
   part.textContent=label+' · '+Digestion.names[trials.ordered[key]]
   $('outcome30').append(part)
  }
  $('readout30').replaceChildren()
  for(const key of keys){
   const trial=trials[key]||trials.trace
   const record=trial.steps[i],tr=row('readout30',[R.conditions[key]])
   for(const place of ['away','home']){
    const v=record[place][trials[key]?'adaptive':key]
    const k=v>0?1:v<0?2:0
    const cell=tr.insertCell()
    cell.className=k===trial[place]?'right30':'miss30'
    cell.textContent=k?Digestion.names[k]+(k===trial[place]?' ✓':' ×'):'Tie'
   }
  }
  $('explain30').textContent='Order and timing gives the fast network '+pct(s.away.weight)+' of the weight here and '+pct(s.home.weight)+' at home, averaged over both flavors. The check marks show which predictions were right.'
 }
 function run(){
  if(!animal)return
  const site=+$('site30').value,bloom=+$('bloom30').value
  if(!env||env.site!==site)env={...T.prepare(strait,site,45),site}
  trials={}
  for(const rule of ['trace','ordered','fifo'])
   trials[rule]=T.run(animal,env,bloom,+$('first30').value,$('gap30').value==='4',rule)
  const energy=env.away[bloom].energy
  $('valueA30').textContent=(energy[0]>0?'+':'')+energy[0]
  $('valueP30').textContent=(energy[1]>0?'+':'')+energy[1]
  display()
 }
 function select(){
  animal=p.cells.find(c=>c.id===+$('animal30').value)
  if(!animal)return
  inspect()
  if($('living30').clientWidth)run()
 }
 function refresh(){
  animal=trials=env=null
  food()
  $('start30').hidden=!!p.relearning&&!!p.cells.length
  $('living30').hidden=!$('start30').hidden
  $('add30').hidden=!p.column||!!p.relearning
  $('old30').textContent=!p.column?'Set up a water column to try the return test.':p.relearning?
   'No swimmers here. Try the other basin under Migration.':
   'Keep existing residents and memories. Add gradual changes in food, a fast scent network and order-aware digestion in both basins. Existing scent and digestive controls stay in effect. Older columns gain the earlier systems too.'
  if(!$('start30').hidden)return
  const el=$('animal30')
  el.replaceChildren()
  for(const c of p.cells.slice().sort((a,b)=>b.palate.flex.count-a.palate.flex.count||Number(a.hunter)-Number(b.hunter)))
   el.add(new Option('#'+c.id+' · '+(p.predation&&c.hunter?'Hunter':'Grazer')+' · '+c.palate.flex.count+' updates',c.id))
  if(selected&&p.cells.includes(selected))el.value=selected.id
  select()
 }
 function compare(){
  if(!results||!animal||!trials)return
  const site=$('site30'),gap=+$('gap30').value,i=+$('step30').value
  const group=results.filter(r=>r.site===+site.value&&r.crowded===(gap===4))
  $('cohort30').textContent=site.selectedOptions[0].text+' · '+i+' local bite'+(i===1?'':'s')+' · '+gap+' ticks apart'
  for(const [j,key] of keys.entries()){
   const rule=key==='ordered'||key==='fifo'?key:'trace'
   const rows=group.filter(r=>r.rule===rule),mode=rule==='trace'?key:'adaptive'
   const n=rows.reduce((s,r)=>s+r.n,0)
   for(const [k,place] of ['away','home'].entries()){
    const total=rows.reduce((s,r)=>s+r.steps[i][place][mode],0)
    $('scores30').rows[j].cells[1+k].textContent=(100*total/n).toFixed(1)+'%'
   }
  }
 }
 function study(){
  if(location.protocol==='file:')return
  fetch('relearning-assay.json?v=30').then(r=>r.json()).then(data=>{
   results=data;compare()
  }).catch(()=>{results=null})
  const seed=$('seed30')
  fetch('relearning-results.json?v=30').then(r=>r.json()).then(data=>{
   for(const name of new Set(data.map(r=>r.seed)))seed.add(new Option(name,name))
   seed.disabled=false
   seed.onchange=()=>{
    for(const [i,mode] of keys.entries()){
     const rows=data.filter(r=>r.mode===mode&&(!seed.value||seed.value===r.seed))
     const sum=k=>rows.reduce((s,r)=>s+r[k],0)
     const cells=$('rows30').rows[i].cells
     cells[1].textContent=sum('alive')
     cells[2].textContent=sum('births').toLocaleString('en-US')
     cells[3].textContent=(100*sum('bad')/sum('bites')).toFixed(1)+'%'
    }
   }
  }).catch(()=>{seed.disabled=true})
 }
 function start(refreshAll){
  study()
  for(const [i,r] of regions.sites.entries())$('patch30').add(new Option(r[0],i))
  $('patch30').onchange=food
  $('particles30').ontoggle=food
  $('add30').onclick=()=>{configureColumn('v30');sync();refreshAll();update();render();save()}
  $('animal30').onchange=select
  for(const id of ['site30','bloom30','first30','gap30'])$(id).onchange=run
  $('step30').oninput=display
  for(const [i,id] of ['amber30','pearl30'].entries()){
   const g=$(id).getContext('2d')
   Forage.paint(g,i+1,150,75,i?19:18,i?.44:-.49,true)
  }
  new ResizeObserver(()=>{
   if(!trials&&animal&&$('living30').clientWidth)run()
  }).observe($('living30'))
 }
 return {start,refresh}
})()
