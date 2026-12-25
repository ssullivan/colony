'use strict'

function setupObservatory(){
 const dialog=$('observatory'),start=$('runObservatory'),status=$('obsStatus')
 let worker,timer,active=false,history=[],days=15
 const options=dialog.querySelectorAll('input,select')
 for(const [key,name] of Object.entries(Observatory.controls))$('obsControl').add(new Option(name,key))
 const treatment=()=>$('obsWorld').value==='column'?'Evolved blend':'Learning'
 const controlName=()=>Observatory.controls[$('obsControl').value]
 function percentOf(n,d){return d?percent(n/d)+' ('+d+')':'—'}
 function mean(n,d){return d?(n/d).toFixed(1):'—'}
 const metrics=[
  ['Living offspring',s=>s.offspring],
  ['Births',s=>s.births],
  ['Living population',s=>s.living],
  ['Food energy / day',s=>mean(100*s.intake,s.ticks)],
  ['Prediction error ↓',s=>mean(s.error,s.meals)],
  ['Meals to two safe ↓',s=>mean(s.attempts,s.solved)],
  ['Safe after change',s=>percentOf(s.recovered,s.flips)],
  ['Safe after a gap',s=>percentOf(s.retained,s.returns)],
  ['Safe in new region',s=>percentOf(s.transfer,s.newRegion)]
 ]
 function display(totals){
  $('measurement').innerHTML=metrics.map(([label,metric])=>'<tr><th>'+label+'</th>'+
   [0,1].map(j=>'<td>'+(totals?metric(totals[j]):'—')+'</td>').join('')+'</tr>').join('')
  const g=$('offspring').getContext('2d')
  const peak=Math.max(20,Math.ceil(Math.max(0,...history.flat())/20)*20)
  const X=t=>72+615*t/days,Y=n=>350-314*n/peak
  g.clearRect(0,0,720,410)
  g.font='22px monospace';g.textAlign='right';g.fillStyle='#456b5f'
  for(let i=0;i<=4;i++){
   const value=peak*i/4
   g.fillText(value,54,Y(value)+7)
   g.strokeStyle='#cfd9c9';g.lineWidth=1.5
   g.beginPath();g.moveTo(72,Y(value));g.lineTo(687,Y(value));g.stroke()
  }
  g.textAlign='center'
  for(let i=0;i<=5;i++)g.fillText(days*i/5,X(days*i/5),390)
  for(let i=0;i<2;i++){
   g.strokeStyle=g.fillStyle=i?'#ac5c38':'#17775f'
   g.lineWidth=5;g.setLineDash(i?[10,7]:[])
   g.beginPath();g.moveTo(X(0),Y(0))
   history.forEach((v,j)=>g.lineTo(X(j+1),Y(v[i])))
   g.stroke();g.setLineDash([])
   if(history.length){
    g.beginPath();g.arc(X(history.length),Y(history.at(-1)[i]),8,0,TAU);g.fill()
   }
  }
 }
 function stop(message){
  active=false
  clearTimeout(timer)
  worker?.terminate()
  worker=null
  start.textContent='Run paired test'
  for(const item of options)item.disabled=false
  status.textContent=message
 }
 function run(){
  if(active)return stop('Stopped · partial results')
  const habitat=$('obsWorld').value
  const base=$('obsSeed').value.trim()||p.seed
  const count=+$('obsCount').value,control=$('obsControl').value,architecture=$('obsBrains').value
  days=+$('obsDays').value
  active=true
  start.textContent='Stop'
  for(const item of options)item.disabled=true
  $('controlLabel').textContent=controlName()
  let repeat=0,completed
  function launch(){
   history=[]
   display(completed)
   const seed=repeat?base+'-'+repeat:base
   const heading='Seed '+(repeat+1)+' / '+count+' · '+seed
   $('obsPeriod').textContent='Pooled · '+(repeat+1)
   status.textContent=heading+' · Preparing founders…'
   function receive({day,scores}){
    history.push(scores.map(s=>s.offspring))
    const totals=Observatory.merge(completed?.map(s=>({...s})),scores)
    display(totals)
    status.textContent=heading+' · Day '+day+' / '+days
    if(day!==days)return
    completed=totals
    worker?.terminate()
    worker=null
    if(++repeat<count)return launch()
    const diff=totals[0].offspring-totals[1].offspring
    const outcome=diff===0?'Both groups ended with the same number of living offspring.':
     treatment()+' ended with '+Math.abs(diff)+(diff>0?' more':' fewer')+' living offspring.'
    stop(count+' seed'+(count===1?'':'s')+' · Day '+days+' · '+outcome)
   }
   if(location.protocol!=='file:'&&window.Worker){
    const job=worker=new Worker('observatory-worker.js?v=70&width=960')
    job.onmessage=e=>{if(job===worker)receive(e.data)}
    job.onerror=()=>{if(job===worker)stop('The experiment could not finish. Reload to retry.')}
    job.postMessage({seed,control,architecture,habitat,days})
   }else{
    let pair,t=0
    function slice(){
     pair??=Observatory.create(seed,control,architecture,habitat)
     const scores=Observatory.advance(pair,t+=5)
     if(t%100===0)receive({day:t/100,scores})
     if(t<days*100)timer=setTimeout(slice,0)
    }
    timer=setTimeout(slice,0)
   }
  }
  launch()
 }
 function reset(){
  for(const opt of $('obsControl').options){
   opt.disabled=$('obsWorld').value!=='column'&&['neural','planner'].includes(opt.value)
  }
  if($('obsControl').selectedOptions[0].disabled)$('obsControl').value='frozen'

  $('treatment').textContent=$('treatHeader').textContent=treatment()
  history=[]
  days=+$('obsDays').value
  $('controlLabel').textContent=controlName()
  $('obsPeriod').textContent='Pooled results'
  status.textContent='Run the test to compare the two populations.'
  display()
 }
 for(const item of options)item.oninput=reset
 $('openObservatory').onclick=()=>{
  if(!$('obsSeed').value)$('obsSeed').value=p.seed
  if($('obsWorld').value!=='column'&&['neural','planner'].includes($('obsControl').value))reset()
  dialog.showModal()
 }
 start.onclick=run
 dialog.onclose=()=>{if(active)stop('Stopped · partial results')}
 reset()
}
