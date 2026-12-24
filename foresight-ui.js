'use strict'

const ForesightView=(()=>{
 const $=id=>document.getElementById(id),I=Imagination,moves=ImaginationView.moves
 const pct=x=>Math.round(100*x)+'%',colors=['#ffbf80','#98cbff','#97edc3']
 let cases=[],pair,branch=1,h=1,animal,requested=false
 function row(id,values){
  const tr=$(id).insertRow()
  for(const v of values)tr.insertCell().textContent=v
 }
 function draw(){
  const canvas=$('trace32'),w=canvas.clientWidth,b=canvas.clientHeight
  if(!w||!b||!pair)return
  const axis=+$('sense32').value,t=I.horizons[h],g=canvas.getContext('2d')
  const chosen=pair.branches[branch],k=chosen.arm
  const raw=pair.blend.raw[k][h][axis],used=pair.predictions[k][h][axis]
  const x=i=>44+(w-68)*i/t,y=v=>17+(b-46)*(1-v)
  g.setTransform(canvas.width/w,0,0,canvas.height/b,0,0)
  const bg=g.createLinearGradient(0,0,0,b)
  bg.addColorStop(0,'#123e49');bg.addColorStop(1,'#071d2e')
  g.fillStyle=bg;g.fillRect(0,0,w,b)
  g.fillStyle='#c4fff910';g.fillRect(x(0),0,x(8)-x(0),b)
  g.textAlign='right';g.font='12px Arial'
  for(let i=0;i<=4;i++){
   g.fillStyle='#a8cacc';g.fillText(pct(i/4),38,y(i/4)+4)
   g.fillStyle='#d3fcfe23';g.fillRect(44,y(i/4),w-68,1)
  }
  g.textAlign='center';g.fillStyle='#b7dedc'
  for(const i of [0,8,40,120])if(i<=t&&(i!==8||t<=40))g.fillText(i?'+'+i:'Start',x(i),b-9)
  // Horizontal guides are predictions at the endpoint only. Never
  // interpolate predictions for the intervening ticks.
  for(const [j,v] of [raw,used].entries()){
   g.strokeStyle=colors[j];g.lineWidth=1.5
   g.setLineDash(j?[3,4]:[9,5])
   g.beginPath();g.moveTo(x(t*.46),y(v));g.lineTo(x(t),y(v));g.stroke()
   g.setLineDash([])
   g.strokeRect(x(t)-5,y(v)-5,10,10)
  }
  for(const i of [1-branch,branch]){
   const r=pair.branches[i],path=r.path.slice(0,t+1)
   g.lineWidth=i===branch?2.8:1.6
   g.strokeStyle=g.fillStyle=i===branch?colors[2]:'#89a1a8'
   g.beginPath()
   path.forEach((pt,j)=>g.lineTo(x(j),y(pt[axis])))
   g.stroke()
   const u=x(path.length-1),v=y(path.at(-1)[axis])
   if(path.length<=t){
    g.beginPath();g.moveTo(u-4,v-4);g.lineTo(u+4,v+4);g.moveTo(u-4,v+4);g.lineTo(u+4,v-4);g.stroke()
   }else{g.beginPath();g.arc(u,v,3.5,0,Math.PI*2);g.fill()}
  }
 }
 // Attribute the difference to the largest single weighted contribution
 // using the exact discomfort function from the swimmer's planner.
 function comparison(){
  const el=$('gap32')
  el.hidden=true
  if(pair.branches.some(b=>b.stop||b.died))return
  let largest=0
  for(const [j,t] of I.horizons.entries())for(const [i,name] of I.senses.entries()){
   const [a,b]=pair.branches.map(r=>r.path[t][i])
   const contribution=Math.abs(I.cost(pair,I.horizons.map((_,k)=>
    I.senses.map((_,s)=>k===j&&s===i?b-a:0))))
   if(contribution<=largest)continue
   largest=contribution
   el.hidden=false
   el.textContent='Largest contribution to the gap · '+name+' at +'+t+' ↗'
   el.onclick=()=>{
    $('sense32').value=i
    h=j;show()
    $('trace32').scrollIntoView({block:'center'})
   }
  }
 }
 function show(){
  if(!pair)return
  const t=I.horizons[h],i=+$('sense32').value,b=pair.branches[branch],k=b.arm
  const raw=pair.blend.raw[k][h][i],adj=pair.predictions[k][h][i],actual=b.path[t]?.[i]
  const [a,z]=pair.blend.mix[k][h][i],hold=Math.max(0,1-a-z)
  $('caption32').textContent=pair.seed+' · '+(pair.hunter?'Hunter':'Grazer')+' #'+pair.id+' at tick '+pair.start+
   '. Its first forecast favored '+moves[pair.branches[0].arm]+'. After weighing past errors it chose '+moves[pair.chosen]+'.'
  Array.from($('moves32').children).forEach((el,j)=>{
   el.setAttribute('aria-pressed',branch===j)
   el.textContent=(j?'After calibration · ':'Original · ')+moves[pair.branches[j].arm]
  })
  Array.from($('time32').children).forEach((el,j)=>el.setAttribute('aria-pressed',j===h))
  const legend=$('legend32')
  ;[raw,adj,actual].forEach((v,j)=>{
   legend.children[j].textContent=['Model','Calibrated','Observed'][j]+' · '+(v==null?'—':pct(v))
  })
  const strip=$('weights32')
  strip.replaceChildren()
  const amounts=[hold,z,a]
  for(const [j,v] of amounts.entries()){
   const bar=document.createElement('span')
   bar.style.flexGrow=v
   strip.append(bar)
  }
  const actualText=actual==null?'This copy died at +'+b.died+'.':b.stop?'The movement stopped at +'+b.stop+' due to '+b.status+'.':
   Math.abs(Math.abs(actual-raw)-Math.abs(actual-adj))<.0001?'The two forecasts were equally close.':
   Math.abs(actual-raw)>Math.abs(actual-adj)?'Calibration brought this prediction closer.':'The original estimate came closer.'
  const parts=amounts.map(v=>Math.round(100*v))
  parts[amounts.indexOf(Math.max(...amounts))]+=100-parts.reduce((a,b)=>a+b,0)
  $('explain32').textContent=parts[0]+'% no change · '+parts[1]+'% recent trend · '+parts[2]+'% movement model. '+actualText+
   ' Green follows the selected copy. Gray follows the other.'
  const [first,second]=pair.branches
  const outcome=r=>moves[r.arm]+' · '+(r.died?'died at +'+r.died:r.stop?'interrupted by '+r.status:r.cost.toFixed(3))
  $('cost32').textContent=outcome(first)+'   /   '+outcome(second)+'. Lower scores mean less discomfort across all five sensations at 8, 40 and 120 ticks, weighted by this animal’s inherited priorities. Death or an interrupted move leaves the comparison unscored.'
  draw()
 }
 function choose(){
  pair=cases[+$('case32').value]
  if(!pair)return
  branch=1;h=1
  $('paired32').hidden=false
  comparison();show()
 }
 function recall(){
  const r=animal.imagine.trust.history[+$('event32').value]
  if(!r)return
  $('history32').replaceChildren()
  I.senses.forEach((name,i)=>row('history32',[name,pct(r.raw[i]),pct(r.used[i]),pct(r.y[i])]))
 }
 function select(){
  animal=p.cells.find(c=>c.id===+$('animal32').value)
  if(!animal)return
  const t=animal.imagine.trust,sys=p.foresight,q=animal.imagine.last
  const el=$('event32')
  el.replaceChildren()
  t.history.forEach((r,j)=>el.add(new Option('Tick '+r.start+' · '+moves[r.arm]+' · +'+I.horizons[r.h],j)))
  $('recent32').hidden=!t.history.length
  $('status32').textContent=Foresight.names[sys.mode]+'. '+t.replays+' outcomes practiced asleep. '+
   (q?.blend?'Last choice · '+moves[q.arm]+(q.explore?' during exploration.':'. '):'')+
   (!t.history.length?'No observations yet. Let the pond run to collect some.':'')
  $('try32').disabled=!p.memory||!p.forecast||!p.reinforce
  recall()
 }
 function refresh(){
  const enabled=!!p.foresight
  $('resident32').hidden=!enabled||!p.cells.length
  $('upgrade32').hidden=!$('resident32').hidden
  $('add32').hidden=enabled||!p.column
  $('old32').textContent=!p.column?'Start a water column to try calibrated forecasts.':enabled?'This basin is empty. Try the other side.':
   'Keep existing swimmers and trained movement forecasts. Add calibration and replay to both basins. Older columns gain the earlier systems too.'
  if($('resident32').hidden)return
  const el=$('animal32')
  el.replaceChildren()
  for(const c of p.cells.slice().sort((a,b)=>b.imagine.trust.history.length-a.imagine.trust.history.length)){
   el.add(new Option('#'+c.id+' · '+(p.predation&&c.hunter?'Hunter':'Grazer'),c.id))
  }
  if(selected&&p.cells.includes(selected))el.value=selected.id
  select()
  $('basin32').replaceChildren()
  p.foresight.scores.forEach((s,j)=>{
   const mean=key=>s.n?(s[key].reduce((a,b)=>a+b,0)/(5*s.n)).toFixed(4):'—'
   row('basin32',[I.horizons[j],mean('hold'),mean('raw'),mean('used'),s.n])
  })
 }
 function study(rows){
  const sample=$('sample32'),windowChoice=$('window32')
  const sum=f=>rows.reduce((n,r)=>n+f(r),0)
  for(const name of I.senses)$('senses32').append(new Option(name))
  function updateRows(){
   const index=sample.selectedIndex-1,event=index-I.senses.length
   const shifted=event>=0
   windowChoice.hidden=!shifted
   $('rows32').replaceChildren()
   const stats=I.horizons.map((_,h)=>{
    const data=r=>shifted?r.shifts[event][windowChoice.selectedIndex][h]:r.scores[h]
    const n=sum(r=>data(r).n)
    const mean=key=>{
     if(!n)return '—'
     const total=sum(r=>{
      const errors=data(r)[key]
      if(shifted)return errors
      if(index>=0)return errors[index]
      return errors.reduce((a,b)=>a+b,0)/errors.length
     })
     return (total/n).toFixed(5)
    }
    return {mean,n}
   })
   for(const [key,title] of Object.entries({hold:'No change',trend:'Trend',raw:'Model',used:'Adjusted'})){
    if(shifted&&key==='trend')continue
    row('rows32',[title,...stats.map(s=>s.mean(key))])
   }
   row('rows32',['Count',...stats.map(s=>s.n.toLocaleString('en-US'))])
   $('sampleNote32').textContent=index===4?
    'Danger interrupts a movement. No completed move had a positive danger label at eight ticks. Zero error here says nothing about anticipating an attack.':shifted?
    'Grouped by when the swimmer made its forecast. Events can overlap. Different animals contribute to each window, so this cannot time an individual’s recovery.':
    'Only completed moves with an awake swimmer at the endpoint count. The same individual may contribute many times.'
  }
  sample.onchange=windowChoice.onchange=updateRows
  updateRows()
  $('errors32').hidden=false
 }
 function start(refreshAll,tab){
  $('study32').ontoggle=()=>{
   if(!$('study32').open||location.protocol==='file:')return
   $('study32').ontoggle=null
   fetch('foresight-results.json?v=32').then(r=>r.json()).then(data=>{
    study(data.filter(r=>r.mode==='replay'))
   }).catch(()=>{$('errors32').hidden=true})
  }
  $('add32').onclick=()=>{configureColumn('combined');sync();refreshAll();update();render();save()}
  $('follow32').onclick=()=>PassageView.visit(strait.focus,animal)
  $('try32').onclick=()=>{
   tab('imagine31')
   $('animal31').value=animal.id
   $('animal31').dispatchEvent(new Event('change'))
   $('run31').scrollIntoView({block:'center'})
   $('run31').click()
  }
  $('animal32').onchange=select
  $('event32').onchange=recall
  I.senses.forEach((name,i)=>$('sense32').add(new Option(name,i)))
  $('sense32').value='1'
  $('sense32').onchange=show
  for(const [j,button] of Array.from($('time32').children).entries())button.onclick=()=>{h=j;show()}
  for(let j=0;j<2;j++){
   const button=document.createElement('button')
   button.onclick=()=>{branch=j;show()}
   $('moves32').append(button)
  }
  new ResizeObserver(draw).observe($('trace32'))
 }
 function load(){
  if(requested)return
  requested=true
  const el=$('case32')
  el.onchange=choose
  const offline=()=>{
   el.hidden=true
   $('caption32').textContent='Recorded trials require the online page. You can inspect a resident below or compare its next choices in Four futures.'
  }
  if(location.protocol==='file:'){offline();return}
  fetch('foresight-forks.json?v=32').then(r=>r.json()).then(rows=>{
   cases=rows.filter(r=>!r.missing)
   if(!cases.length)throw Error('No recordings')
   cases.forEach((r,i)=>el.add(new Option(r.seed+' · #'+r.id+' · t'+r.start,i)))
   // A closer breathing forecast can still lead to a worse choice.
   const example=cases.findIndex(r=>r.seed==='dipper'&&r.id===40)
   if(example>=0)el.selectedIndex=example
   choose()
  }).catch(offline)
 }
 return {start,refresh,load}
})()
