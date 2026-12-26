'use strict'

const DietView=(()=>{
 const display=new WeakMap()
 const labels={bus:'109 · Neural bus',workspace2:'110 · 2 slots',workspace4:'110 · 4 slots',
  workspace:'110 · Global workspace',workspace16:'110 · 16 slots',
  reflect:'111 · Reflective mind',reflectOnce:'111 · One pass',reflectSilent:'111 · Silent output',
  reflectShuffle:'111 · Shuffled output',reflectFrozen:'111 · Frozen learning',
  plastic:'112 · Plastic Transformer',world:'113 · World model',worldFixed:'113 · Fixed adapters',
  imagine:'114 · Imagination',scrambled:'114 · Rotated forecasts',
  motivation:'115 · Evolved motivation',noReward:'115 · Reinforcement off',inherited:'115 · Inherited swimming'}
 function options(select){
  const group=document.createElement('optgroup')
  group.label='Integrated minds'
  for(const [mode,label] of Object.entries(labels))group.append(new Option(label,mode))
  select.append(group)
 }
 function alternatives(m){
  const d=m.future,r=d?.last
  if(!r)return ''
  const letters='ABC'
  const caption='The highlighted stroke was sampled from the three probabilities.'
  const row=(name,read)=>'<tr><th>'+name+'</th>'+r.options.map((o,i)=>
   '<td class="'+(i===r.chosen?'chosen114':'')+'">'+read(o,i)+'</td>').join('')+'</tr>'
  const number=x=>x.toFixed(3)
  return '<section id="alternatives114"><b>Three possible strokes</b>'+caption+
   '<table>'+row('Motor',(o,i)=>letters[i]+(i===r.chosen?' ✓':''))+
   ['Turn','Thrust','Dive','Pitch','Bank'].map((name,i)=>row(name,o=>o.motor[i].toFixed(2))).join('')+
   row('Forecast',o=>letters[o.source])+row('Sight',o=>number(r.options[o.source].future[0]))+
   row('Pressure',o=>number(r.options[o.source].future[29]))+row('Score',o=>number(o.score))+
   row('Chance',o=>(100*o.prob).toFixed(1)+'%')+'</table>'+
   '<p>Sight and pressure are two of 32 predicted sensations one stroke ahead. '+
   (m.mode==='scrambled'?'This control gives each stroke another stroke’s forecast. ':'')+
   d.changes+' of '+d.decisions+' scored choices departed from A.</p>'+
   (d.reward==null?'':'<b>Internal reward '+number(d.reward)+'</b>'+
    (m.mode==='noReward'?'This control records reward without learning from it.':d.reinforcements+' private value updates'))+'</section>'
 }
 function worldModel(m){
  let html='<article id="world113"><strong>'+labels[m.mode]+'</strong>'
  if(!m.last)return html+'<p>Waiting for a first reflection.</p></article>'
  const scale=x=>x.toFixed(4)
  const rms=PlasticBlock.layers.map(({right,b})=>{
   const w=m.adapters.slice(right,right+2*b)
   return Math.sqrt(w.reduce((s,v)=>s+v*v,0)/w.length)
  })
  html+=alternatives(m)+'<p>'+m.updates+' reflections · '+m.samples+' outcomes · '+scale(m.energy)+' energy spent</p>'+
   '<p>Last stroke · '+m.last.depth+' passes<br>Turn '+m.last.motor[0].toFixed(2)+' · Thrust '+m.last.motor[1].toFixed(2)+' · Dive '+m.last.motor[2].toFixed(2)+'</p>'+
   '<table><thead><tr><th>Ahead</th><th>Seen</th><th>Model</th><th>Repeat</th></tr></thead><tbody>'+
   m.heads.map(h=>'<tr><th>'+h.delay+' ×</th><td>'+h.n+'</td><td>'+ (h.n?scale(h.error/h.n):'—')+'</td><td>'+
    (h.n?scale(h.hold/h.n):'—')+'</td></tr>').join('')+'</tbody></table>'+
   '<p>Mean squared error by strokes ahead. Repeat holds the last observation. Lower is better.</p>'
  html+='<p>Latest absolute errors · darker means larger</p>'
  const rows=[['Vision',0,6],['Touch & light',6,10],['Odor',10,14],['Signals',14,26],['Body',26,32],['Memory',32,40]]
  html+='<table class="heat113"><thead><tr><th>Source</th>'+m.heads.map(h=>'<th>'+h.delay+' ×</th>').join('')+
   '</tr></thead><tbody>'+rows.map(([label,start,end])=>'<tr><th>'+label+'</th>'+m.heads.map(({last})=>{
    if(!last)return '<td>—</td>'
    let error=0
    for(let i=start;i<end;i++)error+=Math.abs(last.actual[i]-last.forecast[i])/(end-start)
    return '<td style="background:rgba(20,126,113,'+Math.min(.5,error)+')">'+error.toFixed(2)+'</td>'
   }).join('')+'</tr>').join('')+'</tbody></table>'
  return html+'<p>'+m.lessons+' training replays · '+(m.mode==='worldFixed'?'Adapters held fixed':'Adapter output weights (RMS)')+'</p>'+
   '<div class="weights113">'+['Query','Key','Value','Output','FF in','FF out'].map((name,i)=>
    '<span>'+name+'<b>'+rms[i].toExponential(1)+'</b></span>').join('')+'</div></article>'
 }
 function workspace(m){
  const r=m.last
  let html='<article id="workspace111"><strong>'+labels[m.mode]+'</strong>'
  if(!r)return html+'<p>Waiting for the first observation.</p></article>'
  html+='<p>'+m.updates+' observations · '+m.samples+' outcomes · '+m.energy.toFixed(4)+' energy</p>'
  if(m.block)html+='<p>Last reflection · '+r.depth+' ×</p><div class="passes111">'+
   m.histogram.map((n,i)=>'<span>'+ (i+1)+' × <b>'+n+'</b></span>').join('')+'</div>'
  if(m.block&&m.mode!=='reflectOnce')html+='<p>Chance of another pass · '+r.probabilities.slice(0,3).map(percent).join(' → ')+'</p>'
  if(m.n)html+='<p>Slot read weights</p><div class="slots111">'+r.reads.map((v,i)=>
   '<span title="Slot '+(i+1)+' · Write '+percent(r.gates[i][0])+' · Keep '+percent(r.gates[i][1])+
   '"><i style="height:'+percent(v/Math.max(...r.reads))+'"></i><b>'+percent(v)+'</b></span>').join('')+'</div>'
  html+='<p>'+(m.n?'Mean attention across slots and heads':'Available sources · observation only')+'</p>'+
   SharedMind.names.map((label,i)=>{
    const value=r.mass?.[i]??+r.mask[i]
    return '<div class="source111"><span>'+label+'</span><i><em style="width:'+percent(value)+'"></em></i><b>'+
     (!r.mask[i]?'—':m.n?percent(value):'on')+'</b></div>'
   }).join('')
  if(m.outcome){
   html+='<p>Latest forecast → what the fish felt</p>'+Personal.labels.map((name,i)=>
    '<div class="error111"><span>'+name+'</span><b>'+m.outcome.predicted[i].toFixed(3)+' → '+m.outcome.actual[i].toFixed(3)+'</b></div>').join('')
  }
  if(m.samples){
   html+='<p>Eight strokes ahead · mean squared error</p>'
   for(const key of ['Persistence','Personal','Concatenation','Bus','Workspace','Output']){
    const score=m.errors[key]
    if(score)html+='<div class="error111"><span>'+key+'</span><b>'+(score.sum/score.n).toFixed(6)+'</b></div>'
   }
  }
  return html+'</article>'
 }
 const sex=c=>c.morph100.female?'Female':'Male'
 const stage=(region,c)=>LifeHistory.adult(region,c)===1?'adult':'growing'
 const mean=(passes,n)=>n?(passes/n).toFixed(2):'—'
 const title=(g,school)=>school==='trained'?'Trained instincts':school==='shuffled'?'Shuffled instincts':g.fixed?'Frozen gate':g.blind?'No forecast input':'Adaptive thinking'
 function thinking(g,b){
  const bars=g.histogram.map((n,i)=>{
   const label=(i+1)+' ×'
   return '<section><b>'+label+'</b><i><em style="width:'+percent(n/Math.max(1,...g.histogram))+'"></em></i><span>'+n+'</span></section>'
  }).join('')
  return '<article id="depth101"><strong>'+title(g,b.school)+'</strong> · '+mean(b.passes,b.looks)+' passes per view'+
   '<p>Last view '+(g.last?g.last+'×':'—')+' · '+g.energy.toFixed(3)+' energy spent</p>'+bars+
   '<p>Average passes · '+['Single','Clear','Close'].map((s,i)=>s+' '+mean(g.passes[i],g.views[i])).join(' · ')+'</p>'+
   (b.school?'<p>Views with place memories '+g.recalls+' · With a heading '+g.plans+'</p>':'')+
   '<p>First choice changed after more passes · '+g.revised+' of '+g.compared[0]+' repeated comparisons.</p>'+
   '<details><summary>Which passes mattered?</summary><p>Stopping just before each pass would have changed the final target on these views.</p>'+
   g.compared.map((n,i)=>'<p>Pass '+(i+2)+' · '+g.flips[i]+' of '+n+'</p>').join('')+'</details>'+
   '<p>'+g.updates+' movement updates · '+g.meals+' gut updates</p>'+
   '<p>On the same views, learned weights changed the stopping point '+g.learnedChanges+' times.'+
    (g.blind?'':' Forecast inputs changed it '+g.forecastChanges+' times in '+g.forecasts+' views with forecasts.')+'</p></article>'
 }
 function routes(m){
  const r=m.last
  let figure='<p>Waiting for a remembered meal or an obstructed approach.</p>'
  if(r){
   const point=([f,s])=>[160+1.6*s,158-1.6*f]
   const [x,y]=point([r.goal.front,r.goal.side])
   const traces=r.paths.map((p,i)=>'<polyline fill="none" stroke="'+(i?'#ffb580':'#89ffee')+'" stroke-width="'+(i?1.6:3)+'" points="'+p.trace.map(v=>point(v).join(',')).join(' ')+'"/>').reverse().join('')
   const rocks=r.points.map(v=>{const [x,y]=point(v);return '<circle fill="#c5d6e2" cx="'+x+'" cy="'+y+'" r="3"/>'}).join('')
   figure='<p>Age '+r.age+' · '+(r.blocked?'Obstruction':'Open approach')+' · '+r.paths[0].name+'</p>'+
    '<svg viewBox="0 0 320 196" role="img" aria-label="Predicted paths in the swimmer’s frame, facing up">'+
    '<path d="M160 0V196 M0 158H320" stroke="#295360"/>'+rocks+traces+
    '<path d="M160 150l-5 14 5-3 5 3Z" fill="white"/><circle cx="'+x+'" cy="'+y+'" r="5" fill="#ffda79"/></svg>'+
    '<p>Facing up · Mint won, orange shows alternatives. Grey marks are sensed rock. The gold goal can lie beyond the frame.</p>'+
    '<table><thead><tr><th>Plan</th><th>Steps</th><th>Gain</th><th>Clearance</th></tr></thead><tbody>'+
    r.paths.map(v=>'<tr><th>'+v.name+'</th><td>'+v.steps+'</td><td>'+v.gain.toFixed(1)+'</td><td>'+(v.near>=90?'90+':v.near.toFixed(1))+'</td></tr>').join('')+'</tbody></table>'
  }
  return '<article id="route103"><strong>Planning mind</strong> · '+m.horizon+' stroke'+(m.horizon===1?' control':' horizon')+
   figure+'<p>'+m.choices+' route choices · '+m.detours+' detours in '+m.blocked+' blocked approaches · '+m.back+' reverse strokes</p>'+
   '<a href="planning.html" target="_blank" rel="noopener">Watch a detour replay ↗</a></article>'
 }
 function deliberating(d,g){
  const r=d.summary,f=d.comparison
  const n=x=>x.toFixed(2)
  const choice=r?'<p>Age '+r.age+' · '+r.rounds.map(o=>o.name).join(' → ')+' · '+r.stop+'</p>'+
   '<table aria-label="Final predictions"><thead><tr><th>Move</th><th>Gain</th><th>Food</th><th>Pain</th><th>Lost</th><th>Score</th></tr></thead><tbody>'+
   r.options.map(o=>'<tr><th>'+o.name+'</th>'+o.predicted.slice(0,4).map(x=>'<td>'+n(x)+'</td>').join('')+
    '<td>'+n(o.score)+'</td></tr>').join('')+'</tbody></table>':'<p>Waiting for a free stroke.</p>'
  const comparison=f?'<p><b>Last outcome · age '+f.age+'</b><br>Error '+n(f.surprise)+(f.store?' · Surprise stored':'')+'</p>'+
   '<details><summary>Forecast and outcome</summary><table><thead><tr><th>Sense</th><th>Forecast</th><th>Felt</th></tr></thead><tbody>'+
   Deliberation.names.map((label,i)=>'<tr><th>'+label+'</th><td>'+n(f.predicted[i])+'</td><td>'+n(f.actual[i])+'</td></tr>').join('')+
   '</tbody></table><p>Gain estimates progress toward a target. Food means within reach. Lost means all food or prey disappeared from view. Effort and gill strain also affect the score. Reflexes can take over between decisions.</p></details>':''
  return '<article id="mind102"><strong>'+(d.blind?'Control · no return signal':'Deliberating mind')+'</strong> · '+mean(d.rounds,d.decisions)+' passes per choice'+
   choice+'<p>'+d.revised+' changes of mind in '+g.compared[0]+' repeated choices · '+d.changed+' departures from ordinary steering</p>'+
   comparison+'<p>'+d.lessons+' lessons · '+d.stored+' surprise memories · '+n(d.energy+g.energy)+' energy spent</p></article>'
 }
 function display105(c){
  const m=c.patient,b=m.ambush,q=b.last
  const bars=Array(32-b.light.length).fill(null).concat(b.light).map(v=>
   '<i class="'+(v===null?'blank':v===1?'full':v?'half':'dark')+'"></i>').join('')
  const name=q?Ambush.names[q.kind]:'Waiting'
  const prey=q?.prey>=0?LifeHistory.preyNames[q.prey]+' · '+q.distance.toFixed(1)+' units':'No prey in view'
  const choice=q?'<p>Age '+q.age+' · '+prey+'<br>'+name+(q.explore?' · exploring':'')+
   (q.distance!=null&&q.distance<=42?' · strike score '+q.scores[7].toFixed(2)+' / threshold '+q.threshold.toFixed(2):'')+'</p>':''
  const tally=Ambush.names.map((n,i)=>n+' '+b.starts[i]).join(' · ')
  return '<div id="lure105"><header><b>Lure history</b><span>'+Math.round(100*m.power)+'% power</span></header>'+
   '<div class="flashes105" aria-hidden="true">'+bars+'</div><small>Last 32 active strokes · newest on right</small>'+
   '<p>'+m.updates+' search updates · '+b.changes+' changed choices · '+m.lessons+' gut credits</p>'+
   '<b>Last choice</b>'+choice+'<p>'+tally+'</p>'+
   '<p>'+b.encounters+' silver sightings · '+c.diet100.meals[2]+' caught</p></div>'
 }
 function rivalPanel(c){
  const m=c.rival,q=m.last
  const labels=['Hunt','Avoid','Ignore']
  const text=q?'<p>Age '+q.age+' · '+q.choice+' · '+(q.changed?'learning changed this choice':'same choice before learning')+'</p>'+
   '<p>Estimated gap '+q.range.toFixed(0)+' units · estimated size '+q.estimate.toFixed(2)+'× reference</p>'+
   '<div class="scores108"><b>Action</b><b>Starting</b><b>Learned</b>'+
   labels.map((n,i)=>'<span>'+n+'</span><span>'+q.prior[i].toFixed(2)+'</span><span>'+q.scores[i].toFixed(2)+'</span>').join('')+'</div>'+
   (q.outcome?'<p>Last outcome · '+q.outcome+'</p>':''):'<p>No rival in view yet.</p>'
  return '<div id="rival108"><strong>Rival decisions</strong>'+text+
   '<p>'+m.updates+' updates · '+m.changed+' changed choices · '+m.meals+' rivals eaten · '+m.rebuffed+' repelled</p>'+
   '<a href="rivals.html">Try the rival school ↗</a></div>'
 }
 function hunting(c){
  const m=c.patient,style=c.arms.style
  const lights=Arms.lit(c)
  const absorbed=c.intake100||0,net=absorbed-m.burn
  const gap=o=>Math.hypot(o.x-c.x,o.y-c.y,o.z-c.z)
  const prey=p.web.shoal.fish.reduce((b,o)=>!b||gap(o)<gap(b)?o:b,null)
  const state=c.digest?'Recovering · '+c.digest+' ticks':c.gut.packets.length>=Digestion.capacity?'Gut full':
   !prey?'No local silvers':gap(prey)<16?'In reach before cover checks':'Outside 16-unit reach'
  const energy=(name,v,color)=>'<section><span>'+name+'</span><i><em style="width:'+percent(v/Math.max(1,absorbed,m.burn))+';background:'+color+'"></em></i><b>'+v.toFixed(1)+'</b></section>'
  const lamp=m.ambush?display105(c):style===2?'<p><b class="'+(lights?'lit104':'')+'">'+(lights?'● Light on':'○ Light off')+'</b> · '+m.lit+' lit strokes · '+m.updates+' search updates</p>'+
   '<p>'+Patient.actions.map((label,i)=>label+' '+m.counts[i]).join(' · ')+'</p>'+
   '<p>'+m.empty+' empty searches · '+m.approaches+' encounters · '+m.lessons+' gut credits</p>':''
  const lead=c.intercept,run=c.sprint
  const track=lead?'<p>Motion model · '+lead.lessons+' updates · '+lead.lead+' leads · '+lead.direct+' direct aims</p>'+
   (lead.last?'<p>Last aim · '+lead.last.h+' strokes ahead · predicted miss '+lead.last.miss.toFixed(1)+' units</p>':'')+
   (run?'<p>Fatigue '+percent(run.fatigue)+' · '+run.strokes+' burst strokes · '+run.energy.toFixed(1)+' burst energy</p>':''):''
  const log=m.history.map(e=>'<li>'+e.age+' · '+e.name+'</li>').join('')
  return '<article id="hunts104"><strong>'+Arms.names[style]+' · '+(m.last||'Starting')+'</strong>'+(c.rival?rivalPanel(c):'')+lamp+track+
   '<p>'+m.bursts+' bursts · '+m.misses+' misses or lost tracks · '+m.blocked+' repelled · '+m.catches+' catches including opportunistic meals</p>'+
   energy('Absorbed',absorbed,'#157a6a')+energy('Spent',m.burn,'#a95529')+
   '<p>Balance '+(net>0?'+':'')+net.toFixed(1)+' · excludes reproduction</p>'+
   '<p><b>Nearest silver</b> '+(prey?gap(prey).toFixed(1)+' away in 3D · '+Math.abs(prey.z-c.z).toFixed(1)+' depth gap<br>':'')+state+'</p>'+
   '<ol aria-label="Recent hunting events by age">'+log+'</ol></article>'
 }
 function inspect(c){
  const box=$('phenotype100')
  if(!box)return
  const m=c.morph100,b=c.loop100,d=c.diet100
  box.hidden=!m
  if(!m)return
  let text='<strong>'+sex(c)+' · '+stage(p,c)+'</strong> · Fin display '+percent(m.flash)
  if(c.workspace)text+=workspace(c.workspace)
  if(c.plasticMind)text+=worldModel(c.plasticMind)
  else if(c.patient&&p.predation)text+=hunting(c)
  if(b){
   if(c.deliberation?.planning)text+=routes(c.deliberation.planning)
   if(c.deliberation)text+=deliberating(c.deliberation,b.gate)
   else if(b.gate)text+=thinking(b.gate,b)
   text+='<p>Transformer · '+b.passes+' passes over '+b.looks+' views · '+b.lessons+' delayed updates'+
    (d&&!c.deliberation?' · '+b.changed+' prey rankings changed':'')+'</p>'
   const label='Learned weights · '+b.w.map(x=>x.toFixed(3)).join(', ')
   text+='<div class="weights100" role="img" aria-label="'+label+'" title="'+label+'">'+b.w.map(x=>
    '<i><em style="width:'+percent(Math.abs(x))+';background:'+(x<0?'#c46845':'#138573')+'"></em></i>').join('')+'</div>'
  }
  if(d&&!c.plasticMind){
   text+='<div><b>Prey</b><b>Meals</b><b>Weight</b>'
   LifeHistory.preyNames.forEach((name,i)=>{
    text+='<span>'+name+'</span><span>'+d.meals[i]+'</span><span>'+(d.w[i]>0?'+':'')+d.w[i].toFixed(2)+'</span>'
   })
   text+='</div><p>Higher weights draw attention. Gut feedback arrives after the catch.</p>'
  }
  if(display.get(box)!==text){
   const expanded=box.querySelector('details')?.open
   box.innerHTML=text
   display.set(box,text)
   if(expanded&&box.querySelector('details'))box.querySelector('details').open=true
  }
 }
 function start(){
  const dialog=document.createElement('dialog')
  dialog.id='menu100';dialog.setAttribute('aria-labelledby','title100')
  dialog.innerHTML='<header><h2 id="title100">Hunter diet</h2><form method="dialog"><button>Close ×</button></form></header><div id="stock100"></div>'
  document.body.append(dialog)
  $('diet100').onclick=()=>{
   const box=$('stock100')
   if(!p.life100){
    box.innerHTML='<p>This sea keeps its original diet. <a href="?ocean=1&amp;thinking=trained&amp;seed=delta">Visit an adaptive ocean →</a></p>'
    dialog.showModal()
    return
   }
   const regions=strait.basins,fish=regions.flatMap(pool=>pool.cells.map(c=>({pool,c})))
   const hunters=fish.filter(({c})=>c.hunter)
   const styles=Arms.names.slice(0,p.hunting>=107?4:3).map((name,i)=>name+'s '+hunters.filter(({c})=>c.arms.style===i).length)
   const summary=p.rivals?'<p id="school104">'+styles.join(' · ')+'</p><p>Pursuers chase prey. Ambushers wait in cover. Cyan interceptors cut across the path of moving prey. Each hunter can learn when to hunt, avoid or ignore a rival. <a href="rivals.html">Try the rival school ↗</a></p>':'<p>This save keeps its original hunting rules. <a href="?ocean=1&amp;seed=rivals-108">Explore the new hunters ↗</a></p>'
   const n=[0,0,0],eaten=[0,0,0]
   for(const pool of regions){
    for(const f of pool.food)if(f.pod)n[+!!f.pod.mysid]++
    n[2]+=pool.web.shoal.fish.length
    eaten[0]+=pool.web.pods.hunter
    eaten[1]+=pool.web.mysids?.hunter||0
    eaten[2]+=pool.web.shoal.eaten
   }
   const adults=fish.filter(({pool,c})=>LifeHistory.adult(pool,c)===1)
   const females=adults.filter(({c})=>c.morph100.female).length
   const depth=p.life100.depth,first=fish[0]?.c.loop100,gate=first?.gate
   const link='?ocean=1&amp;thinking=trained&amp;seed='+encodeURIComponent(OceanSeed||'delta')
   const deciding=['planning','oneStroke','deliberate','noReview'].includes(p.life100.mode)
   const experiment='?ocean=1&amp;thinking=deliberate&amp;seed='+encodeURIComponent(OceanSeed||'delta')
   const planning=['planning','oneStroke'].includes(p.life100.mode)
   const description=labels[p.life100.mode]?labels[p.life100.mode]+' · Follow a fish to see its sensory inputs and forecast errors.':
    planning?'Planning mind · '+(p.life100.mode==='planning'?'Up to 24 strokes ahead. ':'One stroke ahead. ')+
    'Compare projected paths to a remembered meal or around a nearby obstruction. The swimmer takes one stroke and looks again.':deciding?(p.life100.mode==='deliberate'?'Deliberating mind · Each pass sends its best move and forecast into the next. ':'Control · The next pass gets a blank feedback token. ')+
    'Each fish scores several possible strokes, takes up to four passes and learns from the outcome. Follow one to compare predictions with what it felt.':gate?title(gate,first.school)+' · Each fish takes one to four passes. A close contest can prompt a second look. '+
    (first.school?'Place memories and a fading heading enter the loop. ':'')+
    (gate.fixed?'The stopping neuron keeps its inherited weights.':gate.blind?'The stopping neuron learns without forecast inputs.':'Each fish learns when the extra energy pays off using movement and delayed gut feedback.'):
    (depth?'Each fish compares its body and up to four visible targets in '+(depth===1?'one pass.':'two passes through the same transformer.')+' Digestion trains its private weights.':'Transformer off.')
   box.innerHTML='<p>'+regions.length+' active regions · '+hunters.length+' hunters · '+(fish.length-hunters.length)+' grazers</p>'+
    '<div class="catch100">'+['Copepods','Mysids','Silvers'].map((label,i)=>
     '<section><canvas width="180" height="78"></canvas><b>'+n[i]+'</b> '+label+'<small>'+eaten[i]+' caught</small></section>').join('')+'</div>'+
    '<p>Hunters can catch crustaceans and fish throughout life. Counts include catches by past hunters in active waters.</p>'+
    (Object.hasOwn(PlasticMind.modes,p.life100.mode)?'<p>Each swimmer controls its fins and signals through its own neural network.</p>':summary)+
    '<h3>Follow a swimmer</h3><div id="choices100"></div><p>'+
    description+'</p><p><a href="'+experiment.replace('thinking=deliberate','thinking=motivation')+'">Try evolved motivation ↗</a></p>'+
    '<p><a href="'+experiment.replace('thinking=deliberate','thinking=imagine')+'">Compare three futures ↗</a></p>'+
    '<p><a href="'+experiment.replace('thinking=deliberate','thinking=world')+'">Try the world model ↗</a></p>'+
    '<p><a href="'+experiment.replace('thinking=deliberate','thinking=reflect')+'">Try the reflective mind ↗</a></p>'+
    '<p><a href="planning.html">Watch the detour trials ↗</a></p>'+
    (planning?'':'<p><a href="'+experiment.replace('thinking=deliberate','thinking=planning')+'">Try the planning mind ↗</a></p>')+(deciding?'':'<p><a href="'+experiment+'">Try the deliberating mind ↗</a></p>')+(gate?'':'<a href="'+link+'">Try trained instincts in a separate ocean ↗</a>')+
    '<h3>Adult markings</h3><p>'+females+' females · '+(adults.length-females)+' males. Males tend to grow brighter fins and females fuller bellies. A bright display costs energy and can give away a hiding place. Either sex can raise a brood alone.</p><a href="century-results.json" target="_blank" rel="noopener">Six-ocean pilot data ↗</a>'
   box.querySelectorAll('canvas').forEach((canvas,i)=>{
    const g=canvas.getContext('2d')
    if(i<2)Forage.paint(g,0,90,37,6,.4,true,{energy:45,heading:.2,mysid:i===1})
    else Forage.drawSilver(g,{x:0,y:0,z:0,vz:0,a:.2,age:190,id:3},0,o=>({x:102+9*o.x,y:39+27*o.z,d:o.y}))
   })
   const picks=$('choices100')
   const grazers=fish.filter(({c})=>!c.hunter)
   const examples=[grazers[0],grazers.find(o=>o.c.morph100.female!==grazers[0].c.morph100.female)||grazers[1]]
   for(const {pool,c} of hunters.concat(examples.filter(Boolean))){
    const button=document.createElement('button')
    button.textContent=(c.hunter?(c.plasticMind?'Hunter':Arms.names[c.arms.style]):'Grazer')+' #'+c.id+' ↗'
    const detail=document.createElement('small')
    detail.textContent=sex(c)+' · '+pool.basin.name
    button.append(detail)
    if(c.hunter)button.dataset.style=c.arms.style
    button.onclick=()=>{dialog.close();focusBasin(regions.indexOf(pool),c);deck.navigate('inspect');save()}
    picks.append(button)
   }
   dialog.showModal()
  }
 }
 return {start,inspect,options,labels}
})()
