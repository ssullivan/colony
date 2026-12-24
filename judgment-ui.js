'use strict'

const JudgmentView=(()=>{
 const $=id=>document.getElementById(id),J=Judgment
 const colors=['#ffbd80','#c6acff','#8cddd9']
 const pct=x=>Math.round(x*100)+'%'
 const signed=x=>(x>0?'+':'')+x.toFixed(2)
 let animal,token=0,results,horizon=J.duration
 function row(target,values,i){
  const tr=$(target).insertRow()
  for(const value of values)tr.insertCell().textContent=value
  tr.cells[0].style.color=colors[i]
 }
 function reset(){
  token++
  results=null
  $('caseNote27').textContent=''
  $('trials27').hidden=true
  $('wait27').textContent=''
  $('run27').disabled=false
  $('long27').disabled=false
  $('run27').textContent='Try all three for 40 ticks'
 }
 function select(){
  reset()
  animal=p.cells.find(c=>c.id===+$('animal27').value)
  if(!animal)return
  const m=animal.review,a=decide(p,animal)
  const disabled=!p.forecast||!p.memory||a.integration.next.asleep
  const choice=a.shear.choice
  $('odds27').hidden=disabled
  $('run27').disabled=disabled
  $('odds27').replaceChildren()
  $('now27').textContent=disabled?(a.integration.next.asleep?'Resting. Pick an awake swimmer.':'Enable memory and forecasting in Experiment to compare paths.'):
   J.policies[p.judgment.policy]+' · '+J.needs[choice.need]+' · '+(m.active?
    J.names[choice.arm]+' selected for '+(J.duration-m.active.ticks)+' more ticks':'Next draw')
  if(!disabled)for(let i=0;i<3;i++){
   const el=document.createElement('div'),label=document.createElement('b'),bar=document.createElement('span')
   el.style.setProperty('--color',colors[i])
   label.textContent=J.names[i]+' · '+pct(choice.odds[i])
   bar.style.setProperty('--odds',pct(choice.odds[i]))
   const score=p.judgment.policy==='accuracy'?'Error² '+choice.errors[i].toFixed(3):'Value '+signed(choice.values[i])
   el.append(label,bar,p.judgment.policy==='random'?'Equal chance':score)
   $('odds27').append(el)
  }
  $('why27').textContent=disabled?'':p.judgment.policy==='accuracy'?'Lower recent water prediction error earns more weight.':
   p.judgment.policy==='random'?'Each input has an equal chance, regardless of experience.':
   !p.reinforce?'Reinforcement is off. New payoffs will not change the odds.':
   !m.completed?'No completed choices yet. All three start equally likely.':
   'Higher estimated payoff makes an input more likely. The swimmer can still try another.'
  $('count27').textContent=m.completed+' completed choices · Most recent first · Threats count ticks in danger. '+
   (p.digestion?'Meals count bites. Delayed food associations affect future choices separately from this 40-tick score.':'Meals count good tastes.')
  $('digestNote28').hidden=!p.digestion
  const [focus,decisiveness,memory]=m.genes
  $('traits27').textContent='Inherited tendencies · '+pct(focus)+' context focus · '+pct(decisiveness)+
   ' decisiveness · '+pct(.73+.26*memory)+' of older evidence retained per update'
  $('history27').replaceChildren()
  for(const b of m.history){
   const i=b.choice.arm
   row('history27',[J.names[i],J.needs[b.choice.need],b.bites??b.good,b.threats,signed(b.reward)],i)
  }
 }
 function refresh(){
  reset()
  $('start27').hidden=!!p.judgment&&!!p.cells.length
  $('living27').hidden=!$('start27').hidden
  $('add27').hidden=!p.column||!!p.judgment
  $('old27').textContent=!p.column?'Set up a water column to try the combined brain.':
   p.judgment?'No swimmers here. Try the other basin under Migration.':
   'Keep the residents and their memories. Add forecast choice to both basins. A single column will also gain a second basin and current sensing.'
  if(!$('start27').hidden)return
  const el=$('animal27')
  el.replaceChildren()
  const list=p.cells.slice().sort((a,b)=>Number(a.temporal.asleep)-Number(b.temporal.asleep)||b.review.completed-a.review.completed)
  for(const c of list)el.add(new Option('#'+c.id+' · '+(p.predation&&c.hunter?'Hunter':'Grazer')+' · '+c.review.completed+' choices',c.id))
  if(selected&&p.cells.includes(selected))el.value=selected.id
  select()
 }
 const wrap=(x,w)=>x>w/2?x-w:x< -w/2?x+w:x
 function unwrap(path){
  let x=0,y=0
  return path.map((o,i)=>{
   const prev=path[Math.max(0,i-1)]
   const shift=o.i===prev.i?0:strait.basins[o.i].basin.x-strait.basins[prev.i].basin.x
   x+=wrap(o.x-prev.x-shift,960);y+=wrap(o.y-prev.y,720)
   return {...o,x,y}
  })
 }
 function draw(){
  if(!results)return
  const tick=+$('scrub27').value
  $('time27').textContent=tick+' / '+horizon+(tick>J.duration?' · free choice':'')
  const paths=results.map(r=>unwrap(r.path))
  const points=paths.flat()
  const bounds=k=>[Math.min(...points.map(o=>o[k])),Math.max(...points.map(o=>o[k]))]
  const [x0,x1]=bounds('x'),[y0,y1]=bounds('y')
  const scale=306/Math.max(22,x1-x0,y1-y0)
  const canvas=$('plot27'),g=canvas.getContext('2d')
  canvas.width=1380
  $('end27').replaceChildren()
  for(const [i,path] of paths.entries()){
   const r=results[i],at=Math.min(tick,path.length-1),last=path[at]
   const x=o=>230+(o.x-(x0+x1)/2)*scale,y=o=>207+(o.y-(y0+y1)/2)*scale
   g.save();g.translate(i*460,0)
   g.fillStyle='#061e29';g.fillRect(4,0,452,414)
   g.beginPath();g.rect(4,0,452,414);g.clip()
   g.strokeStyle='#275361';g.lineWidth=2
   for(let j=1;j<=12;j++){
    const radius=10*j*scale
    g.beginPath();g.arc(x(path[0]),y(path[0]),radius,0,Math.PI*2)
    g.stroke()
   }
   g.strokeStyle=colors[i];g.lineWidth=6
   g.beginPath()
   for(let j=0;j<=at;j++){
    const o=path[j]
    g.lineTo(x(o),y(o))
    if(j===r.ended){g.stroke();g.beginPath();g.moveTo(x(o),y(o));g.setLineDash([9,8])}
   }
   g.stroke();g.setLineDash([])
   g.fillStyle='#ffffff';g.beginPath();g.arc(x(path[0]),y(path[0]),7,0,Math.PI*2);g.fill()
   g.translate(x(last),y(last));g.rotate(last.a)
   const dead=r.died&&tick>=r.died
   if(dead){
    g.rotate(-last.a)
    g.beginPath();g.moveTo(-12,-12);g.lineTo(12,12);g.moveTo(-12,12);g.lineTo(12,-12);g.stroke()
   }else{
    g.fillStyle=colors[i];g.beginPath();g.ellipse(0,0,23,11,0,0,2*Math.PI);g.fill()
    g.beginPath();g.moveTo(-16,0);g.lineTo(-36,13);g.lineTo(-36,-13);g.closePath();g.fill()
    g.fillStyle='#102733';g.beginPath();g.arc(12,-3,3.5,0,2*Math.PI);g.fill()
   }
   g.restore()
   const value=tick<r.ended?'—':r.status==='complete'?signed(r.reward):r.status
   row('end27',[J.names[i],dead?'Died at '+r.died:Math.round(last.z)+' m',dead?'—':pct(last.hunger),
    dead?'—':pct(Math.max(last.distress,last.breath*.5)),value],i)
  }
  const complete=results.every(r=>r.status==='complete')
  const spread=complete?Math.max(...results.map(r=>r.reward))-Math.min(...results.map(r=>r.reward)):0
  $('verdict27').textContent='Top view, same scale. Each ring spans 10 more units from the start. '+(tick<J.duration?'Payoff is scored at tick 40.':
   !complete?'Interrupted choices receive no payoff. Later paths can continue after sleep.':spread<.01?'The three payoffs differ by less than 0.01.':
   'The highest payoff in this trial came from '+J.names[results.findIndex(r=>r.reward===Math.max(...results.map(o=>o.reward)))]+'.')
 }
 function show(out,length,slot){
  results=out;horizon=length
  $(slot).append($('trials27'))
  $('scrub27').max=length
  $('scrub27').value=length
  $('long27').hidden=length>J.duration
  $('later27').textContent=length>J.duration?'Dashes show the swim after the trial. The payoff column keeps the original 40-tick result.':
   'What happens after the choice ends? The copies resume making their own choices after 40 ticks, or earlier if they sleep.'
  $('trials27').hidden=false
  draw()
 }
 async function run(length){
  const job=++token,id=animal.id
  const out=[]
  $('run27').disabled=$('long27').disabled=true
  try{
   for(let i=0;i<3;i++){
    const trial=JudgmentTrial.begin(strait,id,i,length)
    for(let j=0;j<length;j++){
     if(j%5===0){
      $('wait27').textContent=J.names[i]+' · '+j+' / '+length
      await new Promise(resolve=>setTimeout(resolve,0))
      if(job!==token)return
     }
     if(!trial.step())break
    }
    out.push(trial.result())
   }
   $('caseNote27').textContent=''
   show(out,length,'livePaths27')
   $('wait27').textContent='Three copies · live pond unchanged'
   $('run27').textContent='Replay from the same state'
   $('run27').scrollIntoView({block:'start'})
  }finally{
   if(job===token)$('run27').disabled=$('long27').disabled=false
  }
 }
 function study(){
  const select=$('seed27')
  if(location.protocol==='file:')return
  fetch('judgment-cases.json?v=27').then(r=>r.json()).then(cases=>{
   $('examples27').hidden=false
   for(const sample of cases){
    const button=$(sample.seed+'27')
    button.onclick=()=>{
     if($('run27').disabled&&$('wait27').textContent)reset()
     $('caseNote27').textContent='Recorded trial · '+sample.seed+' · Tick '+sample.t+' · #'+sample.id+
      ' selected '+J.names[sample.arm]+'. Drag back to tick 40 to compare the original payoffs.'
     show(sample.trials,JudgmentTrial.horizon,'archivePaths27')
     $('examples27').scrollIntoView({block:'start'})
    }
    if(location.hash==='#'+sample.seed&&$('languageLab').open)button.click()
   }
  }).catch(()=>{$('examples27').hidden=true})
  fetch('judgment-results.json?v=27').then(r=>r.json()).then(data=>{
   for(const seed of new Set(data.map(r=>r.seed)))select.add(new Option(seed,seed))
   select.disabled=false
   const note=$('summary27').textContent
   select.onchange=()=>{
    const rows=data.filter(r=>!select.value||r.seed===select.value)
    for(const [i,key] of Object.keys(J.policies).entries()){
     const cells=$('rows27').rows[i].cells
     const sum=f=>rows.filter(r=>r.policy===key).reduce((n,r)=>n+f(r),0).toLocaleString('en-US')
     cells[1].textContent=sum(r=>r.alive)
     cells[2].textContent=sum(r=>r.births)
     cells[3].textContent=sum(r=>r.completed.reduce((a,b)=>a+b,0))
    }
    const starts=rows[0].starts,total=starts.reduce((a,b)=>a+b,0)
    $('summary27').textContent=select.value?'Forecast choices under the payoff policy · '+
     starts.map((n,i)=>J.names[i]+' '+pct(n/total)).join(' · '):note
   }
  }).catch(()=>{select.disabled=true})
 }
 function start(refreshAll){
  $('add27').onclick=()=>{configureColumn('v27');sync();refreshAll();update();render();save()}
  $('run27').onclick=()=>run(J.duration)
  $('long27').onclick=()=>run(JudgmentTrial.horizon)
  study()
  $('scrub27').oninput=draw
  $('animal27').onchange=select
  $('languageLab').addEventListener('close',reset)
 }
 return {start,refresh}
})()
