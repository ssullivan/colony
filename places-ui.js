'use strict'

const PlacesView=(()=>{
 const $=id=>document.getElementById(id)
 const label=r=>r.kind!=='meal'?'Easier breathing':!r.credit?'Meal':
  'Meal · '+(r.outcome>0?'+':'')+r.outcome.toFixed(2)
 const tone=r=>r.outcome<0?'#ff9586':r.kind==='meal'?'#ffc776':'#78eddf'
 const colors=['#b3ea75','#ffbc63','#78f7eb']
 let pond,animal,action,index=0,job=0
 function plot(){
  if(!animal)return
  const records=animal.places.records,view=action.view,r=records[index]
  const g=$('compass24').getContext('2d')
  const offset=+$('drift24').value
  $('offset24').textContent=(offset>0?'+':'')+offset+' units'
  const shifted=r?{...r,side:r.side+offset}:null
  const corrected=r?Places.locate(shifted,view,true):null
  const radius=Math.ceil(Math.max(110,...records.map(o=>Math.hypot(o.front,o.side)+15),
    ...view.map(o=>Math.hypot(o.front,o.side)+15),r?Math.hypot(r.front,r.side+90)+15:0,
    r?Math.hypot(r.front,r.side-90)+15:0)/60)*60
  const scale=284/radius
  g.fillStyle='#061e29';g.fillRect(0,0,720,720)
  g.save();g.translate(360,360);g.textAlign='center'
  function ring(x,y,r,fill,stroke){
   g.beginPath();g.arc(x,y,r,0,2*Math.PI)
   if(fill){g.fillStyle=fill;g.fill()}
   if(stroke){g.strokeStyle=stroke;g.stroke()}
  }
  g.lineWidth=2
  for(let i=1;i<=3;i++)ring(0,0,284*i/3,null,'#214652')
  g.strokeStyle='#214652';g.beginPath()
  g.moveTo(-284,0);g.lineTo(284,0);g.moveTo(0,-284);g.lineTo(0,284);g.stroke()
  g.font='22px monospace';g.fillStyle='#a6cfcd'
  g.fillText('AHEAD',0,-310);g.fillText('L',-319,7);g.fillText('R',319,7)
  g.fillText('Outer ring · '+radius+' units',0,328)
  for(const v of view){
   const x=v.side*scale,y=-v.front*scale
   g.strokeStyle=colors[v.kind];g.lineWidth=4
   for(let i=-1;i<=1;i++){
    g.beginPath();g.moveTo(x,y+9);g.quadraticCurveTo(x+i*4,y-6,x+i*14,y-13);g.stroke()
   }
   g.fillStyle=colors[v.kind];g.font='22px Arial'
   g.fillText(Kelp.kinds[v.kind],x,y+36)
  }
  if(r){
   const x=corrected.side*scale,y=-corrected.front*scale
   ring(x,y,Math.min(105,r.uncertainty*scale*(1-corrected.gain)),tone(r)+'21',tone(r)+'60')
   g.strokeStyle=tone(r);g.lineWidth=3;g.setLineDash([8,7])
   g.beginPath();g.moveTo(0,0);g.lineTo(x,y);g.stroke();g.setLineDash([])
   if(offset||corrected.shift>2){
    const sx=shifted.side*scale,sy=-shifted.front*scale
    ring(sx,sy,17,null,'#fc9d9b')
    g.strokeStyle='#fc9d9b';g.beginPath();g.moveTo(sx,sy);g.lineTo(x,y);g.stroke()
   }
  }
  records.forEach((o,i)=>{
   const loc=i===index?corrected:o
   const x=loc.side*scale,y=-loc.front*scale
   ring(x,y,i===index?23:18,i===index?tone(o):'#163b48',tone(o))
   g.fillStyle=i===index?'#0b3040':tone(o);g.font='bold 23px Arial';g.fillText(i+1,x,y+8)
  })
  g.fillStyle='#f3fffc';g.strokeStyle='#092f39';g.lineWidth=3
  g.beginPath();g.moveTo(0,-22);g.lineTo(-13,14);g.lineTo(0,7);g.lineTo(13,14);g.closePath();g.fill();g.stroke()
  g.restore()
  if(!r)return
  const anchor=r.anchors.map(v=>Kelp.kinds[v.kind]).join(' and ')
  $('error24').textContent=(pond.navigation.mode==='landmarks'?'':'This test enables landmark matching in a copy. ')+(anchor?'Remembered '+anchor+'. ':'No landmark at the time of this memory. ')+
   (corrected.fixed?'The canopy moves the estimate '+corrected.shift.toFixed(1)+' units from the uncorrected position. ':
    'No clear match is visible. The estimate follows motion alone. ')+
   (offset||corrected.shift>2?'The red ring marks the uncorrected estimate. ':'')+'A wider halo means more uncertainty.'
 }
 function choose(i){
  index=i
  for(const [j,item] of Array.from($('records24').children).entries())item.setAttribute('aria-pressed',i===j)
  $('drift24').value=0
  plot()
 }
 function show(){
  animal=pond.cells.find(c=>c.id===+$('animal24').value)
  $('navigation24').hidden=!animal
  $('back24').hidden=pond===p
  $('preview24').hidden=!pond.cells.length
  if(!animal){$('status24').textContent='No swimmers survived in the copy.';return}
  action=decide(pond,animal)
  const list=$('records24'),m=animal.places,records=m.records
  list.replaceChildren()
  if(pond.navigation.trail&&animal.hydro?.eye){
   $('status24').textContent=(pond===p?'Live snapshot':'Copy · '+(pond.t-p.t)+' ticks ahead')+' · Neural place memory'
   CellView.live(animal,action)
   return
  }
  const policy={landmarks:'Landmarks and motion',motion:'Motion alone',none:'Return guidance off'}[pond.navigation.mode]
  $('status24').textContent=(pond===p?'Live snapshot':'Copy · '+(pond.t-p.t)+' ticks ahead')+' · '+policy+
   ' · '+records.length+'/6 places · '+m.corrections+' corrections'
  $('test24').hidden=!records.length
  let choice=0,best=-1
  records.forEach((r,i)=>{
   const button=document.createElement('button')
   button.style.setProperty('--marker',tone(r))
   const depth=r.pressure-animal.body.pressure
   button.innerHTML='<b>'+(i+1)+'</b><span>'+label(r)+'<small>'+(pond.t-r.at)+' ticks ago · '+
    (Math.abs(depth)<.045?'Similar pressure':depth>0?'Deeper':'Shallower')+'</small></span>'
   button.onclick=()=>choose(i);list.append(button)
   const score=Places.locate(r,action.view,true).fixed?2:r.anchors.length?1:0
   if(score>best){best=score;choice=i}
  })
  const current=records.findIndex(r=>r.at===action.route?.at&&r.kind===action.route.kind)
  $('decision24').textContent=!pond.memory||!pond.routes?'Enable Memory and Return routes to build a place memory.':
   !records.length?'No places yet. Advance a copy below to look for a meal or relief.':
   action.integration.next.asleep?'Resting. Movement through the water can still shift the estimate.':
   current>=0?'Memory '+(current+1)+' is guiding this decision.':action.targets.length?'Tracking a sensed target.':'No return cue is active on this tick.'
  choose(choice)
 }
 function populate(){
  const el=$('animal24')
  const rank=c=>c.places.cells?200*c.places.cells.w.taste.filter(Boolean).length+c.places.cells.w.input.length:100*c.places.records.filter(r=>r.credit).length+c.places.records.length+10*c.places.records.filter(r=>r.anchors.length).length
  const candidates=pond.cells.slice().sort((a,b)=>rank(b)-rank(a))
  el.replaceChildren()
  let example
  for(const c of candidates){
   el.add(new Option('#'+c.id+' · '+(pond.predation&&c.hunter?'Hunter':'Grazer')+' · '+(pond.navigation.trail&&c.hydro?.eye?(c.places.cells?.w.input.length??0)+' cells':c.places.records.length+'/6'),c.id))
   if(!example&&!c.places.cells&&rank(c)>=10){
    const view=decide(pond,c).view
    if(c.places.records.some(r=>Places.locate(r,view,true).fixed))example=c
   }
  }
  if(pond===p&&selected&&p.cells.includes(selected))el.value=selected.id
  else if(example)el.value=example.id
  show()
 }
 function refresh(){
  job++;pond=p;animal=null
  $('start24').hidden=!!p.navigation&&!!p.cells.length
  $('living24').hidden=!$('start24').hidden
  $('add24').hidden=!p.column||!p.cells.length
  $('old24').textContent=!p.cells.length?'No living swimmers. Set up a new pond to begin.':p.column?
   'Keep your residents, learned brains and social histories. New place and taste memories will start empty. Older coordinate routes will no longer guide them.':'Set up a 3D pond to explore place memories.'
  $('preview24').disabled=false
  if(p.navigation&&p.cells.length)populate()
 }
 function study(){
  const select=$('seed24')
  if(location.protocol==='file:')return
  fetch('places-results.json?v=24').then(r=>r.json()).then(data=>{
   for(const seed of new Set(data.map(row=>row.seed)))select.add(new Option(seed,seed))
   select.disabled=false
   const note=$('studyNote24').textContent
   const total=(rows,key)=>rows.reduce((sum,row)=>sum+row[key],0)
   const number=v=>v.toLocaleString('en-US')
   select.onchange=()=>{
    const rows=data.filter(row=>!select.value||row.seed===select.value)
    const observed=rows.filter(row=>row.mode==='landmarks')
    for(const [i,age] of [120,360].entries()){
     const sample=observed.map(row=>row.probes[age]),n=total(sample,'n')
     const cells=$('errorRows24').rows[i].cells
     cells[1].textContent=n?(total(sample,'error')/n).toFixed(1):'—'
     cells[2].textContent=n?(total(sample,'blind')/n).toFixed(1):'—'
     cells[3].textContent=number(n)
    }
    for(const [i,mode] of ['landmarks','motion','none'].entries()){
     const sample=rows.filter(row=>row.mode===mode)
     const cells=$('populationRows24').rows[i].cells
     for(const [j,key] of ['alive','births','hunters'].entries())cells[j+1].textContent=number(total(sample,key))
    }
    const probe=observed[0].probes[120]
    $('studyNote24').textContent=select.value?'At 120 ticks, corrections improved '+number(probe.better)+
     ' estimates and worsened '+number(probe.worse)+'. The other estimates changed by 0.01 units or less.':note
   }
  }).catch(()=>{select.disabled=true})
 }
 function start(){
  CellView.start()
  study()
  $('animal24').onchange=show
  $('drift24').oninput=plot
  $('reset24').onclick=()=>choose(index)
  $('back24').onclick=refresh
  $('languageLab').addEventListener('close',()=>{job++;pond=animal=action=null})
  $('preview24').onclick=async()=>{
   const token=++job,copy=structuredClone(pond)
   $('preview24').disabled=true
   for(let i=0;i<160&&copy.cells.length;i++){
    if(i%16===0){
     $('status24').textContent='Swimming in a copy · '+i+' / 160 ticks'
     await new Promise(requestAnimationFrame)
     if(token!==job)return
    }
    step(copy)
   }
   pond=copy;populate()
   $('preview24').disabled=false
  }
 }
 return {start,refresh}
})()
