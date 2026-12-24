'use strict'

const ImaginationView=(()=>{
 const $=id=>document.getElementById(id),I=Imagination,T=ImaginationTrial
 const moves=[...I.moves,'Sweep'],colors=['#9eeec8','#9ed6ff','#d6acff','#ffc17d']
 const pct=v=>Math.round(v*100)+'%'
 let rows=[],subject,r,arm=3,h=1,token=0
 function row(id,values){
  const tr=$(id).insertRow()
  for(const v of values)tr.insertCell().textContent=v
 }
 function plot(axis,t){
  const canvas=$('plot31'),g=canvas.getContext('2d')
  const w=canvas.clientWidth||720,b=canvas.clientHeight||208
  g.setTransform(canvas.width/w,0,0,canvas.height/b,0,0)
  g.clearRect(0,0,w,b)
  const series=r.branches.map(branch=>branch.path.slice(0,t+1).map(pt=>pt[axis]))
  const all=series.flat(),depth=axis===5
  if(depth&&r.branches[3]?.cloud)all.push(...r.branches[3].cloud.slice(0,t).map(pt=>pt[2]))
  const min=depth?Math.max(0,Math.floor(Math.min(...all)/5)*5-5):0,max=depth?Math.min(180,Math.ceil(Math.max(...all)/5)*5+5):1
  const x=i=>53+(w-84)*i/t,y=v=>21+(b-53)*(depth?(v-min)/(max-min):1-v)
  const text=v=>depth?Math.round(v)+' m':pct(v)
  const bg=g.createLinearGradient(0,0,0,b)
  bg.addColorStop(0,'#114853');bg.addColorStop(1,'#071a2c')
  g.fillStyle=bg;g.fillRect(0,0,w,b)
  g.fillStyle='#d5fff50e';g.fillRect(x(0),0,x(8)-x(0),b)
  g.font='12px Arial';g.textAlign='right'
  for(let i=0;i<=4;i++){
   const v=min+(max-min)*i/4
   g.fillStyle='#b7dedc';g.fillText(text(v),44,y(v)+4)
   g.fillStyle='#bfeeee26';g.fillRect(x(0),y(v),x(t)-x(0),1)
  }
  g.textAlign='center';g.fillStyle='#b7dedc'
  for(const i of [0,8,40,120])if(i<=t&&(i!==8||t<=40))g.fillText(i?'+'+i:'Start',x(i),b-10)
  if(depth&&r.branches[3]?.cloud){
   const cloud=r.branches[3].cloud
   for(let i=0;i<Math.min(cloud.length,t);i++){
    const v=cloud[i][2]
    if(v<min||v>max)continue
    const u=x(i+1),a=y(v),radius=6+10*i/72
    const mist=g.createRadialGradient(u,a,0,u,a,radius)
    mist.addColorStop(0,'#ffad5055');mist.addColorStop(1,'#ffdc9900')
    g.fillStyle=mist;g.fillRect(u-radius,a-radius,2*radius,2*radius)
   }
  }
  for(const i of series.map((_,j)=>j).filter(j=>j!==arm).concat(arm)){
   const path=series[i],died=r.branches[i].died<=t
   g.lineWidth=i===arm?3:1.6;g.strokeStyle=g.fillStyle=colors[i]
   g.globalAlpha=i===arm?1:.63
   g.beginPath()
   path.forEach((v,j)=>g.lineTo(x(j),y(v)))
   g.stroke()
   const u=x(path.length-1),v=y(path.at(-1))
   if(died){
    g.beginPath();g.moveTo(u-4,v-4);g.lineTo(u+4,v+4);g.moveTo(u-4,v+4);g.lineTo(u+4,v-4);g.stroke()
   }else{
    g.beginPath();g.arc(u,v,i===arm?5:3,0,2*Math.PI);g.fill()
   }
  }
  g.globalAlpha=1
 }
 function show(){
  if(!r)return
  const axis=+$('axis31').value,t=I.horizons[h],b=r.branches[arm]
  const label=v=>axis===5?v.toFixed(1)+' m':pct(v)
  $('replay31').hidden=false
  $('title31').textContent=r.branches.length===4?'One swimmer, four futures':'One swimmer, three futures'
  $('story31').textContent=r.seed+' · #'+r.id+' at tick '+r.start+'. '+(r.branches.length===4?
   'The grazer felt sediment '+(r.branches[3].sweep?.i>=Silt.n?'on kelp':'near the bottom')+'. ':'It had three moves available. ')+
   'It chose '+moves[r.chosen]+(r.explore?' while exploring.':'.')+' Each copy tries one move for up to eight ticks, then swims freely.'
  for(const [i,button] of Array.from($('times31').children).entries())button.setAttribute('aria-pressed',i===h)
  $('lanes31').replaceChildren()
  for(const [i,branch] of r.branches.entries()){
   const button=document.createElement('button'),point=branch.path[t]
   button.style.setProperty('--hue',colors[i])
   button.setAttribute('aria-pressed',i===arm)
   const name=document.createElement('b'),value=document.createElement('span'),note=document.createElement('small')
   name.textContent=moves[i]+(r.chosen===i?' ✓':'')
   value.textContent=point?label(point[axis]):'Died +'+branch.died
   note.textContent=branch.stop?'Stopped +'+branch.stop:axis===5?'Start '+label(branch.path[0][axis]):'Expected '+label(r.predictions[i][h][axis])
   button.append(name,value,note)
   button.onclick=()=>{arm=i;show();$('lanes31').children[i].focus({preventScroll:true})}
   $('lanes31').append(button)
  }
  plot(axis,t)
  const s=r.branches[3]?.sweep
  $('finding31').textContent=(s?(s.found?'The sweep uncovered food.'+(s.eater!=null?' #'+s.eater+' ate it at +'+(s.eatenAt-s.t+1)+'.':''):'The sweep moved grains but revealed no food.')+
   (axis===5?' Gold haze traces the drifting sediment. ':' '):'')+
   (b.stop?moves[arm]+' ended early due to '+b.status+'. ':'')+'The check marks the original choice. Select a move to follow its path.'
  $('meaning31').textContent=moves[arm]+' · '+t+' ticks after the choice.'+(!b.path[t]?' This copy died before the measurement.':'')
  $('fork41').hidden=!b.personal
  if(b.personal){
   const {best,base,value,y}=b.personal
   $('compare41').textContent='Original choice · '+moves[base]+'. Personal ranking · '+moves[best]+
    '. Showing '+moves[arm]+' after eight strokes. '+(y?'':'No awake observation was saved.')
   $('forkRows41').replaceChildren()
   Personal.labels.forEach((name,i)=>row('forkRows41',[name,pct(value[i]),y?pct(y[i]):'—']))
  }
  $('check31').replaceChildren()
  I.senses.forEach((name,i)=>row('check31',[name,pct(b.path[0][i]),pct(r.predictions[arm][h][i]),b.path[t]?pct(b.path[t][i]):'—']))
 }
 function load(result){
  r=result;arm=r.branches.length-1;h=1;show()
 }
 function map(){
  if(!$('sand31').open||!p.silt)return
  const b=p.silt,g=$('map31').getContext('2d')
  g.setTransform(1,0,0,2/3,0,0)
  g.fillStyle='#102f3a';g.fillRect(0,0,960,720)
  for(let i=0;i<Silt.n;i++){
   const {x,y}=Silt.center(i),v=b.sand[i]-1
   g.fillStyle=v<-.05?'#071721':v>.05?'#ad9067':'#19434a'
   g.fillRect(x-14,y-14,28,28)
  }
  const point=(o,r,color)=>{
   g.beginPath();g.arc(o.x,o.y,r,0,Math.PI*2);g.fillStyle=color;g.fill()
  }
  for(const o of p.forest.beds)point(o,o.radius,'#4ac68877')
  for(const o of b.recent)point(o,8,o.found?'#ffca72':'#adc0ec')
  for(const o of b.clouds)point(o,20,'#ffc47f88')
  for(const c of p.cells)point(c,3,'#efffff')
  $('transfers31').textContent='Overhead · Dark hollows, tan deposits and green kelp. Gold dots mark food uncovered, lilac marks empty sweeps. '+b.kelp+' sweeps on kelp and '+(b.attempts-b.kelp)+' on the bottom. '+b.exposed+' particles uncovered, '+b.eaten+' eaten, '+b.shared+' by another swimmer.'
  $('events31').replaceChildren()
  for(const e of b.recent)row('events31',[e.t,'#'+e.id,e.i<Silt.n?'Bottom':'Kelp',e.eater!=null?'Eaten by #'+e.eater:e.found?'Exposed':'Empty'])
 }
 function select(){
  token++
  subject=p.cells.find(c=>c.id===+$('animal31').value)
  if(!subject)return
  const m=subject.imagine,q=m.last
  $('now31').textContent='Predictions learned at 8, 40 and 120 ticks · '+m.samples.join(' / ')+'. '+
   (q?'Most recent move · '+moves[q.arm]+'. ':'No decisions yet. ')+(p.silt?'This basin · '+p.silt.attempts+' sweeps, '+p.silt.clouds.length+' clouds in motion.':'Sediment disabled.')
  const off=!p.memory||!p.forecast||!p.reinforce
  $('progress31').textContent=off?'Enable memory, reinforcement and forecasting in Experiment.':'Copies wait up to 48 ticks for a new decision. The live reef stays paused.'
  $('run31').disabled=off
 }
 function refresh(){
  token++
  $('old31').hidden=!!p.imagination&&!!p.cells.length
  $('current31').hidden=!$('old31').hidden
  $('add31').hidden=!p.column||!!p.imagination
  $('upgrade31').textContent=!p.column?'Set up a water column to try this brain.':p.imagination?'No residents in this basin. Try the other side.':'Keep your swimmers and their memories. Add forecasting and loose sediment to both basins. Earlier columns also gain the intervening systems.'
  if(!p.imagination||!p.cells.length)return
  $('sand31').hidden=!p.silt
  const el=$('animal31')
  el.replaceChildren()
  const rank=c=>!c.imagine.active&&!c.temporal.asleep?(p.silt&&!c.hunter&&Silt.sense(p,c)?3:Imagination.rising(c)?2:c.body.breath>.22?1:0):-1
  for(const c of p.cells.slice().sort((a,b)=>rank(b)-rank(a))){
   el.add(new Option('#'+c.id+' · '+(p.predation&&c.hunter?'Hunter':rank(c)===3?'Grains in reach':'Grazer'),c.id))
  }
  if(selected&&p.cells.includes(selected))el.value=selected.id
  select();map()
 }
 // Retain only the measurements, releasing each pair of simulated basins.
 const cacheChoice=q=>()=>q
 async function run(){
  const id=subject.id,tag=++token,branches=[]
  $('run31').disabled=true
  let total=3
  const cancelled=()=>tag!==token||!$('languageLab').open||$('imagine31').hidden
  try{
   for(let i=0;i<total;i++){
    $('progress31').textContent='Trying '+moves[i]+' in a copy…'
    await new Promise(requestAnimationFrame)
    if(cancelled())return
    const branch=T.begin(strait,id,i)
    let start=performance.now(),paint=start
    while(branch.step()){
     if(performance.now()-start>18){
      // Yield to input without requiring a GPU frame for every two ticks.
      if(performance.now()-paint>180){
       $('progress31').textContent=moves[i]+' · '+Math.max(0,branch.result.path.length-1)+' / 120 ticks'
       paint=performance.now()
      }
      await new Promise(resolve=>setTimeout(resolve,0))
      if(cancelled())return
      start=performance.now()
     }
    }
    if(!branch.choice()){
     $('progress31').textContent=branch.result.status==='no choice'?'No new decision in 48 ticks. Try another swimmer.':'This swimmer died before a choice. Try another swimmer.'
     return
    }
    if(!i)total=branch.choice().predictions.length
    branches.push({choice:cacheChoice(branch.choice()),result:branch.result})
   }
   const result=T.report(strait,id,branches)
   if(!result){$('progress31').textContent='The copies did not reach the same decision.';return}
   const el=$('case31')
   el.querySelector('[value="local"]')?.remove()
   el.add(new Option('From this pond · #'+id,'local'))
   el.hidden=false;el.value='local'
   local=result;load(result)
   $('progress31').textContent='Finished. The copies were discarded.'
   $('story31').scrollIntoView({block:'start'})
  }finally{if(tag===token)$('run31').disabled=false}
 }
 let local
 function start(refreshAll){
  new ResizeObserver(()=>{
   if(r&&$('plot31').clientWidth)plot(+$('axis31').value,I.horizons[h])
  }).observe($('plot31'))
  $('add31').onclick=()=>{configureColumn('v31');sync();refreshAll();update();render();save()}
  $('follow31').onclick=()=>PassageView.visit(strait.focus,subject)
  $('sand31').ontoggle=map
  $('animal31').onchange=select
  $('run31').onclick=run
  $('axis31').onchange=show
  for(const [i,button] of Array.from($('times31').children).entries())button.onclick=()=>{h=i;show()}
  const el=$('case31')
  el.onchange=()=>load(el.value==='local'?local:rows[+el.value])
  const offline=()=>{
   if(local)return
   el.hidden=true;$('story31').textContent='Choose a resident below to run a comparison on this device.'
  }
  if(location.protocol==='file:'){offline();return}
  fetch('silt-forks.json?v=31').then(response=>response.json()).then(data=>{
   rows=data.filter(x=>!x.missing)
   if(!rows.length)throw Error('No decisions')
   if(!local)el.replaceChildren()
   else el.options[0].remove()
   rows.forEach((r,i)=>el.add(new Option(r.seed+' · #'+r.id,String(i))))
   if(!local){el.value=String(Math.max(0,rows.findIndex(x=>x.seed==='lamprey')));load(rows[+el.value])}
  }).catch(offline)
 }
 return {moves,refresh,start,show}
})()
