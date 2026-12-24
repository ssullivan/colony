'use strict'

const RevisionView=(()=>{
 const $=id=>document.getElementById(id)
 const pct=x=>(x*100).toFixed(1)+'%'
 function dial(m){
  const g=$('oscillator').getContext('2d')
  g.clearRect(0,0,184,184);g.save();g.translate(92,92)
  for(let i=0;i<40;i++){
   g.rotate(Math.PI/20)
   g.fillStyle=i%10?'#679c9d':'#dcf9df'
   g.fillRect(-2,-90,4,i%10?8:15)
  }
  g.rotate(Math.atan2(m.y,m.x))
  g.strokeStyle='#7ee4c3';g.lineWidth=4
  g.beginPath();g.moveTo(0,0);g.lineTo(0,-62);g.stroke()
  g.fillStyle='#7ee4c3'
  g.beginPath();g.arc(0,-62,10,0,Math.PI*2);g.fill()
  g.fillStyle='#fdad89'
  g.beginPath();g.arc(50,0,8,0,Math.PI*2);g.fill()
  g.restore()
 }
 function inspect(c,mode){
  $('workshop').hidden=!c?.mind
  if(!c?.mind)return
  const m=c.mind,trial=m.last
  dial(m)
  $('mindTitle').textContent='Inside swimmer #'+c.id
  $('method').textContent=mode==='adaptive'?'Sleep revisions':'Fixed rule'
  $('period').textContent=Math.round(260+280*c.g.sleep[3])+' ticks'
  $('clockGenes').textContent=pct(c.g.clock[2])+' light sensitivity'
  $('forecast').textContent=c.asleep?'Asleep':pct(m.forecast)
  $('loss').textContent=m.n?(m.error/m.n).toFixed(4)+' mean error':'Waiting for outcomes'
  $('rate').textContent=pct(m.rate)
  $('fade').textContent=pct(m.fade)+' forgetting'
  $('kept').textContent=m.kept+' / '+m.attempts
  $('paid').textContent=m.spent.toFixed(2)+' energy spent'
  if(mode==='dream')return
  $('verdict').textContent=mode==='fixed'?'This swimmer updates its forecasts using the same learning rule throughout life.':
   !trial?'Collecting experience · '+m.records.length+' scored forecasts. At the next sleep with at least 15 examples, this swimmer can try a new rule.':
   'Last sleep trial · '+(trial.accepted?'Kept':'Rejected')+' a '+pct(trial.rate)+' learning rate with '+pct(trial.fade)+' forgetting. Held-out error went from '+
   trial.baseline.toFixed(4)+' to '+trial.proposal.toFixed(4)+'. Testing cost '+trial.fee.toFixed(2)+' energy.'
 }
 function plot(rows){
  const canvas=$('comparison'),g=canvas.getContext('2d')
  const small=canvas.clientWidth<600
  const w=canvas.width=small?740:1560,h=canvas.height=small?340:292
  const step=(w-100)/7,peak=Math.ceil(20*Math.max(...rows.flat()))/20||.05
  g.font=small?'23px Arial':'22px Arial';g.textAlign='center'
  g.fillStyle='#a9c6c0'
  for(let i=0;i<=2;i++){
   const y=h-57-i*(h-94)/2
   g.fillText((peak*i/2).toFixed(2),38,y+8)
   g.fillStyle='#33545b';g.fillRect(80,y,w-100,1);g.fillStyle='#a9c6c0'
  }
  rows.forEach((_,i)=>g.fillText(i?'+'+i:'Prior',80+(i+.5)*step,h-18))
  for(const [k,color] of ['#ff927e','#67e4cf'].entries()){
   const pts=rows.map((r,i)=>[80+(i+.5)*step,h-57-r[k]/peak*(h-94)])
   g.strokeStyle=color;g.lineWidth=4;g.beginPath()
   pts.forEach(pt=>g.lineTo(...pt));g.stroke()
   for(const pt of pts){
    g.beginPath();g.arc(...pt,k?6:10,0,Math.PI*2);g.fillStyle=color;g.fill()
   }
  }
 }
 function display(runs){
  const scores=runs[0].windows.map((_,i)=>{
   const sum=k=>runs.reduce((a,r)=>a+r.windows[i][k],0)
   return [sum('fixed')/sum('n'),sum('adaptive')/sum('n')]
  })
  const pooled=k=>runs.reduce((a,r)=>a+r.windows.slice(1).reduce((s,v)=>s+v[k],0),0)
  const mean=k=>(pooled(k)/pooled('n')).toFixed(4)
  $('revisionOutput').hidden=false
  plot(scores)
  $('summary').textContent='Across the six delayed cycles, mean error was '+mean('fixed')+' with fixed rules and '+mean('adaptive')+' with revisions.'
  $('breakdown').innerHTML='<table><thead><tr><th>Cycle</th><th>Fixed</th><th>Revised</th></tr></thead><tbody>'+
   scores.map(([a,b],i)=>'<tr><td>'+(i||'Before delay')+'</td><td>'+a.toFixed(4)+'</td><td>'+b.toFixed(4)+'</td></tr>').join('')+'</tbody></table>'
 }
 let task
 $('compare').onclick=async()=>{
  if(task){
   task=null;$('compare').textContent='Compare learning rules';$('work').textContent='Stopped.'
   return
  }
  const job=task={},runs=[]
  $('compare').textContent='Stop'
  $('revisionOutput').hidden=true
  for(const seed of ['lagoon','kelp','sand']){
   const r=RevisionTrial.create(seed)
   while(r.t<RevisionTrial.end){
    $('work').textContent='Seed '+(runs.length+1)+' / 3 · '+seed+' · Tick '+r.t
    await new Promise(resolve=>setTimeout(resolve,0))
    if(task!==job)return
    const until=performance.now()+12
    do{RevisionTrial.step(r)}while(r.t<RevisionTrial.end&&performance.now()<until)
   }
   runs.push(RevisionTrial.report(r))
  }
  const total=k=>runs.reduce((s,r)=>s+r[k],0)
  $('work').textContent=total('accepted')+' of '+total('attempts')+' changes kept · '+(total('fees')/total('swimmers')).toFixed(2)+' energy per revising swimmer'
  display(runs)
  task=null;$('compare').textContent='Compare learning rules'
 }
 return {inspect}
})()
