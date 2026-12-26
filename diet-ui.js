'use strict'

const DietView=(()=>{
 const display=new WeakMap()
 function workspace(m){
  const u=m.unified,r=u.last
  if(!r)return ''
  const bars=Unified.names.map((name,i)=>{
   const v=percent(r.mass[i])
   return '<div class="source111"><span>'+name+'</span><i><em style="width:'+v+'"></em></i><b>'+v+'</b></div>'
  })
  return '<article id="workspace111"><strong>Unified brain</strong><p>16 GRU cells · 32 selective SSM states<br>'+
   r.active+' of 2,048 sparse neurons active · '+u.lessons+' lessons</p><b>Attention across eight slots</b>'+
   bars.join('')+'<p>Mean attention by source. A high value alone does not establish a useful skill.</p>'+
   '<b>Transformer passes</b><div class="passes111">'+m.histogram.map((n,i)=>'<span>'+ (i+1)+' × <b>'+n+'</b></span>').join('')+
   '</div><p>Extra passes changed the selected branch on '+u.switched+' of '+u.repeated+' multi-pass swims.</p></article>'
 }
 function alternatives(m){
  const d=m.future,r=d?.last
  if(m.last?.asleep)return '<p>Resting · No stroke sent</p>'
  if(!r)return ''
  const letters='ABC'
  const caption='The highlighted stroke was sampled from the three probabilities.'
  const row=(name,read)=>'<tr><th>'+name+'</th>'+r.options.map((o,i)=>
   '<td class="'+(i===r.chosen?'chosen114':'')+'">'+read(o,i)+'</td>').join('')+'</tr>'
  const number=x=>x.toFixed(3)
  return '<section id="alternatives114"><b>Three possible strokes</b>'+caption+
   '<table>'+row('Motor',(o,i)=>letters[i]+(i===r.chosen?' ✓':''))+
   ['Turn','Thrust','Dive','Pitch','Bank'].map((name,i)=>row(name,o=>o.motor[i].toFixed(2))).join('')+
   row('Forecast',o=>letters[o.source])+row('Disparity',o=>number(r.options[o.source].future[0]))+
   row('Pressure',o=>number(r.options[o.source].future[29]))+row('Score',o=>number(o.score))+
   row('Chance',o=>(100*o.prob).toFixed(1)+'%')+'</table>'+
   '<p>Disparity and pressure are two of 32 predicted sensations one stroke ahead. '+
   (m.mode==='scrambled'?'This control gives each stroke another stroke’s forecast. ':'')+
   d.changes+' of '+d.decisions+' scored choices departed from A.</p>'+
   (d.reward==null?'':'<b>Internal reward '+number(d.reward)+'</b>'+
    (m.mode==='noReward'?'This control records reward without learning from it.':d.reinforcements+' private value updates'))+'</section>'
 }
 function worldModel(m){
  let html='<article id="world113"><strong>World model</strong>'
  if(!m.last)return html+'<p>Waiting for a first reflection.</p></article>'
  const scale=x=>x.toFixed(4)
  const rms=m.rms||SwimFrames.rms(m)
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
 const sex=c=>c.morph100.female?'Female':'Male'
 const stage=(region,c)=>LifeHistory.adult(region,c)===1?'adult':'growing'
 function inspect(c,a){
  CameraView.inspect(c,a)
  const box=$('phenotype100')
  if(!box)return
  const m=c.plasticMind
  box.hidden=!m?.unified
  if(box.hidden)return
  const text='<strong>'+sex(c)+' · '+stage(p,c)+'</strong>'+workspace(m)+worldModel(m)
  if(display.get(box)!==text){
   const expanded=box.querySelector('details')?.open
   box.innerHTML=text
   display.set(box,text)
   if(expanded&&box.querySelector('details'))box.querySelector('details').open=true
  }
 }
 function start(){
  CameraView.start()
  const dialog=document.createElement('dialog')
  dialog.id='menu100';dialog.setAttribute('aria-labelledby','title100')
  dialog.innerHTML='<header><h2 id="title100">Unified brain</h2><form method="dialog"><button>Close ×</button></form></header><div id="stock100"></div>'
  document.body.append(dialog)
  $('diet100').onclick=()=>openMenu(false)
  $('see122').onclick=()=>openMenu(true)
  function openMenu(eyes){
   const show=regions=>{
    menu(regions)
    if(eyes)$('watchEyes')?.click()
   }
   if(live97?.active){
    $('stock100').textContent='Reading the latest stroke…'
    dialog.showModal()
    live97.roster(regions=>{if(dialog.open)show(regions)})
   }else show()
  }
  function menu(snapshot){
   const box=$('stock100')
   if(!p.life100){
    box.innerHTML='<p>This sea keeps its original diet. <a href="?ocean=1&amp;seed=delta">Visit the unified ocean →</a></p>'
    dialog.showModal()
    return
   }
   const regions=snapshot||strait.basins,fish=regions.flatMap(pool=>pool.cells.map(c=>({pool,c})))
   const hunters=fish.filter(({c})=>c.hunter)
   const n=[0,0,0],eaten=[0,0,0]
   for(const pool of regions){
    if(snapshot){
     for(let j=0;j<3;j++){n[j]+=pool.counts[j];eaten[j]+=pool.eaten[j]}
     continue
    }
    for(const f of pool.food)if(f.pod)n[+!!f.pod.mysid]++
    n[2]+=pool.web.shoal.fish.length
    eaten[0]+=pool.web.pods.hunter
    eaten[1]+=pool.web.mysids?.hunter||0
    eaten[2]+=pool.web.shoal.eaten
   }
   const adults=fish.filter(({pool,c})=>LifeHistory.adult(pool,c)===1)
   const females=adults.filter(({c})=>c.morph100.female).length
   box.innerHTML='<p>'+regions.length+' active regions · '+hunters.length+' hunters · '+(fish.length-hunters.length)+' grazers</p>'+
    '<div class="catch100">'+['Copepods','Mysids','Silvers'].map((label,i)=>
     '<section><canvas width="180" height="78"></canvas><b>'+n[i]+'</b> '+label+'<small>'+eaten[i]+' caught</small></section>').join('')+'</div>'+
    '<p>Hunters can catch crustaceans and fish throughout life. Counts include catches by past hunters in active waters.</p>'+
    '<button id="watchEyes">See through a fish’s eyes ↗</button><h3>Follow a swimmer</h3><p>Watch the same fish combine recurrent memory, sparse associations and repeated attention before it acts. Founders start untrained.</p><p><a href="brain.html" target="_blank" rel="noopener">Brain atlas ↗</a> · <a href="brain.html#anatomy" target="_blank" rel="noopener">Body map ↗</a></p><div id="choices100"></div>'+
    '<h3>Adult markings</h3><p>'+females+' females · '+(adults.length-females)+' males. Males tend to grow brighter fins and females fuller bellies. A bright display costs energy and can give away a hiding place. Either sex can raise a brood alone.</p><a href="century-results.json" target="_blank" rel="noopener">Six-ocean pilot data ↗</a>'
   box.querySelectorAll('canvas').forEach((canvas,i)=>{
    const g=canvas.getContext('2d')
    if(i<2)Forage.paint(g,0,90,37,6,.4,true,{energy:45,heading:.2,mysid:i===1})
    else Forage.drawSilver(g,{x:0,y:0,z:0,vz:0,a:.2,age:190,id:3},0,o=>({x:102+9*o.x,y:39+27*o.z,d:o.y}))
   })
   $('watchEyes').disabled=!fish.length
   $('watchEyes').onclick=()=>{
    // Start the observer on a populated view. This selection never feeds
    // information or actions back to any swimmer.
    let picked=fish[0],best=-1
    for(const item of fish){
     const {c,pool}=item
     if(snapshot){
      if(c.score>best){best=c.score;picked=item}
      continue
     }
     if(!c.plasticMind?.unified)continue
     const f=Retina.last(c.plasticMind)||Retina.scan(pool,c,Column.sight(pool,c,32+128*c.g[1]))
     const amount=eye=>eye.reduce((n,b)=>n+Number(b!==0),0)
     const score=Math.min(amount(f.left),amount(f.right))
     if(score>best){best=score;picked=item}
     if(best>400)break
    }
    dialog.close()
    if(snapshot)return live97.follow(picked.c.id,true)
    focusBasin(regions.indexOf(picked.pool),picked.c)
    deck.navigate('inspect')
    CameraView.expand()
   }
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
    button.onclick=()=>{dialog.close();if(snapshot)return live97.follow(c.id);focusBasin(regions.indexOf(pool),c);deck.navigate('inspect');save()}
    picks.append(button)
   }
   if(!dialog.open)dialog.showModal()
  }
 }
 return {start,inspect}
})()
