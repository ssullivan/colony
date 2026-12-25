'use strict'
const OpticView=(()=>{
 const $=id=>document.getElementById(id),L=OpticLane
 const mint='#9af8cf',gold='#ffbd80',pct=x=>Math.round(x*100)+'%'
 let rows,baseline,subject
 function draw(){
  const t=+$('stroke67').value-1,control=$('control67').value
  const keys=[control,'learn'],labels=['Control','Learner'],colors=[gold,mint]
  const g=$('lane67').getContext('2d'),x=i=>78+694*i/(L.length-1)
  const text=(s,u,v,color='#b2d3db',size=24,align='left')=>{
   g.textAlign=align;g.fillStyle=color;g.font=size+'px Arial';g.fillText(s,u,v)
  }
  const bg=g.createLinearGradient(0,0,0,600)
  bg.addColorStop(0,'#164453');bg.addColorStop(1,'#051925')
  g.fillStyle=bg;g.fillRect(0,0,800,600)
  g.fillStyle='#84b3d91a';g.fillRect(x(L.start),0,x(L.end)-x(L.start),600)
  const phase=+$('gain67').value<1?'Weaker':'Stronger'
  for(const [label,i] of [['Before',48],[phase,168],['Restored',300]])text(label,x(i),40,'#e5fdf7',25,'center')
  function line(x1,y1,x2,y2,shade,width){
   g.strokeStyle=shade;g.lineWidth=width
   g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke()
  }
  for(const [field,title,top,scale] of [['travel','Distance per stroke',108,2],['effort','Motor effort',378,1]]){
   const y=v=>top+176*(1-Math.min(scale,v)/scale)
   text(title,78,top-23,'#edfffa',29)
   for(const v of [0,scale/2,scale]){
    if(v===1&&field==='travel')g.setLineDash([7,6])
    line(78,y(v),772,y(v),v===1?'#82a9b0':'#39616c',1.6)
    g.setLineDash([])
    text(pct(v),72,y(v)+8,'#b4d7db',24,'right')
   }
   const value=(k,i)=>rows[k][i][field]/(field==='travel'?baseline:1)
   for(const [j,k] of keys.entries()){
    g.strokeStyle=colors[j];g.lineWidth=j?4:5
    g.beginPath()
    for(let i=0;i<L.length;i++)g.lineTo(x(i),y(value(k,i)))
    g.stroke()
   }
   line(x(t),top,x(t),top+176,'#f3ffff90',2)
   for(const [j,k] of keys.entries()){
    const v=value(k,t)
    g.beginPath();g.arc(x(t),y(v),j?7:10,0,Math.PI*2)
    g.fillStyle=colors[j];g.fill()
    text(labels[j]+' '+pct(v),j?732:370,top+35+176,colors[j],28,'right')
   }
  }
  const a=rows.learn[t],b=rows[control][t]
  $('step67').textContent=t+1
  $('reading67').textContent=(t<L.start?'Before the change':t<L.end?phase+' fins':'Normal fins restored')+
   ' · Travel is '+pct(a.travel/baseline)+' of baseline for the learner and '+pct(b.travel/baseline)+' for the control.'
  const last=rows.learn.slice(0,t+1).reverse().find(r=>r.sample!=null)
  $('estimate67').textContent=!last?'Waiting for a second view of a recognizable landmark.':
   'Last visual estimate '+last.sample.toFixed(2)+' units per unit of thrust. Recent response '+a.response.toFixed(2)+
   ' · Usual response '+a.reference.toFixed(2)+'.'
  for(const button of $('jumps67').children)button.setAttribute('aria-pressed',+button.value===t+1)
 }
 function simulate(){
  const i=+$('body67').value,factor=+$('gain67').value
  const pool=L.lane('glass-current-'+i)
  rows=L.test(pool,0,factor)
  baseline=L.score(rows.learn).base
  $('summary67').textContent='Across 96 bodies, the average distance error late in the change was '+
   (factor<1?'7.6% with learning and 35.8% with learning frozen.':'2.9% with learning and 33.4% with learning frozen.')+
   ' The graph shows one body from the selected sea.'
  draw()
 }
 function describe(c){
  const m=c.hydro.eye
  if(m.body&&m.samples>=4)return 'Kelp comparisons '+m.samples+' · Fin response '+m.response.toFixed(2)+
   ' · Drift '+m.driftF.toFixed(2)+' · Forward thrust scale at half effort '+pct(2*Optic.command(m,.5))+'.'
  return m.samples?'Kelp comparisons '+m.samples+' · Forward thrust scale '+pct(Optic.gain(m))+'.':
   'No learned visual response yet.'
 }
 function show(){
  if(!$('body67').length){
   for(let i=0;i<12;i++)$('body67').add(new Option('Sea '+(i+1),i))
   $('body67').onchange=$('gain67').onchange=simulate
   $('control67').onchange=$('stroke67').oninput=draw
   for(const b of $('jumps67').children)b.onclick=()=>{$('stroke67').value=b.value;draw()}
   $('setup67').onclick=()=>{
    $('languageLab').close();$('reset').click()
    $('regime').value='column';$('system21').value='combined'
    $('regime').dispatchEvent(new Event('change'))
    $('physics64').value='water';$('eyes67').value='learn';options38();$('eyes67').focus()
   }
   $('follow67').onclick=()=>{
    $('languageLab').close();selected=subject
    document.querySelector('[data-mode="inspect"]').click();select(subject)
   }
  }
  simulate()
  subject=p.hydro?.optic?(selected??p.cells.slice().sort((a,b)=>b.hydro.eye.samples-a.hydro.eye.samples)[0]):null
  $('follow67').hidden=!subject
  $('live67').textContent=!p.hydro?.optic?'Your sea uses earlier navigation. Start a new Combined sea with visual motion to try this.':
   !subject?'No swimmers here.':p.hydro.optic==='sense'?'Swimmers estimate motion with their skin and eyes. Thrust adaptation is off.':
   '#'+subject.id+' · '+describe(subject)+' '+p.cells.filter(c=>c.hydro.eye.samples>=4).length+
   ' of '+p.cells.length+' swimmers have made at least four comparisons.'
 }
 return {show,describe}
})()
