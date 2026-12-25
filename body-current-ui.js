'use strict'
const FlumeView=(()=>{
 const $=id=>document.getElementById(id),R=BodyCurrent
 const pct=v=>Math.round(v*100)+'%',signed=v=>(v>0?'+':'')+v.toFixed(2)
 let trial,subject,request,hidden
 function fish(g,x,y,phase,color){
  g.save();g.translate(x,y)
  const fin=Math.sin(phase)*8
  g.fillStyle=color+'be';g.beginPath()
  g.moveTo(-20,1);g.quadraticCurveTo(-39,fin,-53,-17+fin);g.lineTo(-47,fin);g.lineTo(-52,15+fin)
  g.quadraticCurveTo(-38,fin,-20,-2);g.fill()
  g.beginPath();g.moveTo(-21,-7);g.lineTo(-10,-23);g.lineTo(12,-8);g.fill()
  const skin=g.createLinearGradient(0,-16,0,15)
  skin.addColorStop(0,color);skin.addColorStop(.36,'#fffde1');skin.addColorStop(.58,color);skin.addColorStop(1,'#266978')
  g.fillStyle=skin;g.shadowColor=color;g.shadowBlur=13
  g.beginPath();g.moveTo(-35,fin*.4);g.bezierCurveTo(-6,-18,18,-23,35,0)
  g.bezierCurveTo(18,24,-8,12,-35,fin*.4);g.fill()
  g.shadowBlur=0
  g.fillStyle='#0b2c39';g.beginPath();g.arc(21,-3,4.4,0,Math.PI*2);g.fill()
  g.fillStyle='white';g.beginPath();g.arc(22,-4,1.2,0,Math.PI*2);g.fill()
  g.fillStyle='#164b5b9e';g.beginPath();g.moveTo(8,3);g.lineTo(-9,12+fin*.4);g.lineTo(-3,2);g.fill()
  g.restore()
 }
 function draw(){
  const t=+$('time68').value,k=$('rule68').value
  const n=Math.min(t,R.leave),frame=trial.frames[n-1],test=t>R.leave
  const g=$('water68').getContext('2d')
  const pos=trial.frames.slice(0,n).reduce((a,b)=>a+b.step,0)
  const text=(s,x,y,align='left',color='#daf7ed',size=27)=>{
   g.fillStyle=color;g.textAlign=align;g.font=size+'px Arial';g.fillText(s,x,y)
  }
  g.fillStyle='#071e2d';g.fillRect(0,0,800,506)
  text(test?'Still water  /  New effort':t<=R.change?'Same body  /  Still water':'Same distance  /  Same effort',400,41,'center','#dbfff3',31)
  const rows=trial.rows.map(o=>o[k])
  for(const [i,row] of rows.entries()){
   const top=64+220*i,tone=i?'#97f6db':'#ffc18d'
   const bg=g.createLinearGradient(0,top,0,top+208)
   bg.addColorStop(0,'#185068');bg.addColorStop(1,'#0b2835')
   g.fillStyle=bg;g.fillRect(0,top,800,208)
   g.save();g.beginPath();g.rect(0,top,800,208);g.clip()
   if(!test){
    for(let j=-1;j<6;j++){
     const x=196*j-pos*3.0625%196+50
     g.strokeStyle=['#8ce9cc59','#c5e9874d','#80c7ef55'][(j+4+Math.floor(pos/64))%3]
     g.lineWidth=5;g.lineCap='round'
     for(const side of [-1,0,1]){
      const h=top+55+Math.abs(side)*36
      g.beginPath();g.moveTo(x,top+216);g.bezierCurveTo(x+side*15,top+136,x+side*40+23,h+40,x+side*41,h);g.stroke()
     }
    }
   }
   const current=test||!i?0:frame.flow
   g.lineWidth=3
   for(let j=0;j<58;j++){
    const x=((j*137-pos*3.06)%800+800)%800,y=top+57+(j*37)%87
    g.strokeStyle='#acebfe65';g.beginPath();g.moveTo(x,y);g.lineTo(x+3+current*33,y);g.stroke()
   }
   const done=t-R.leave
   const target=12*row.target,scale=430/target
   const distance=test?row.travel.slice(0,done).reduce((a,b)=>a+b,0):0
   if(test){
    g.strokeStyle='#cbffdfba';g.setLineDash([6,7]);g.lineWidth=3
    g.beginPath();g.moveTo(530,top+49);g.lineTo(530,top+157);g.stroke();g.setLineDash([])
    g.fillStyle=tone+'65';g.fillRect(100,top+106,distance*scale,5)
   }
   fish(g,test?100+distance*scale:385,top+109,t*.61,tone)
   const m=frame.fish[i][k]
   text(hidden?(i?'B · Both':'A · Unchanged'):(i?'B · Current':'A · Fins'),24,top+37,'left',tone,30)
   text('Thrust '+pct(test?row.applied:R.effort),775,top+37,'right','#ffffff',28)
   text((k==='learn'?'Combined ':'Body ')+(m.samples>=4?m.body.toFixed(2):'…'),24,top+191)
   text(test?'Travel '+pct(distance/target):'Drift '+signed(m.drift),775,top+191,'right')
   g.restore()
  }
  $('frame68').textContent=t
  for(const b of $('phases68').children)b.setAttribute('aria-pressed',+b.value===t)
  $('read68').textContent=test?'The dotted line marks the goal after 12 strokes. Actual travel is shown as a share of that distance.':
   'Both fish moved '+frame.step.toFixed(2)+' units this stroke. A has still water. B feels a current of '+signed(frame.flow)+' units per stroke.'
  $('transfer68').textContent='In still water each requests '+pct(request)+' thrust. The learner sends '+pct(rows[0].applied)+' to A and '+pct(rows[1].applied)+' to B. Late travel error is '+pct(rows[0].error)+' for A and '+pct(rows[1].error)+' for B.'
 }
 function simulate(){
  const factor=+$('factor68').value
  hidden=factor===.8||factor===1.2
  request=hidden ? .36 : (factor===.7||factor===1.15) ? .4 : .64
  const pool=R.lane((hidden?'masked-water-':'two-motions-')+$('fish68').value)
  trial=hidden?R.run(pool,0,1,request,factor):R.run(pool,0,factor,request)
  $('scores68').textContent=hidden?
   'Across 96 new bodies, the learner estimated '+(factor<1?'80.3% of normal propulsion when fins dropped to 80%. Travel error fell from 20.5% to 8.1%.':'119.6% of normal propulsion when fins rose to 120%. Travel error fell from 14.7% to 3.0%.'):
   'Across 384 pairs, average travel error in still water was 6.5% with separate estimates, 11.4% with the earlier learner and 18.7% after swapping skin signals.'
  $('challenge68').textContent=hidden?'A swims normally. B gets '+(factor<1?'weaker fins and a tail current.':'stronger fins and a head current.')+' These changes cancel exactly. Can B sense the difference?':
   'One fish has '+(factor<1?'weaker fins. The other faces a head current.':'stronger fins. The other rides a tail current.')+' Both see identical kelp. When they enter still water, which one should change its effort?'
  draw()
 }
 function show(tab){
  if(!$('fish68').length){
   for(let i=0;i<12;i++)$('fish68').add(new Option('Sea '+(i+1),i))
   $('fish68').onchange=$('factor68').onchange=simulate
   $('time68').oninput=$('rule68').onchange=draw
   for(const b of $('phases68').children)b.onclick=()=>{$('time68').value=b.value;draw()}
   $('older68').onclick=()=>tab('optic67')
   $('setup68').onclick=()=>{
    $('languageLab').close();$('reset').click()
    $('regime').value='column';$('system21').value='combined'
    $('regime').dispatchEvent(new Event('change'))
    $('physics64').value='water';$('eyes67').value='split';options38();$('eyes67').focus()
   }
   $('follow68').onclick=()=>{
    $('languageLab').close();selected=subject
    document.querySelector('[data-mode="inspect"]').click();select(subject)
   }
  }
  simulate()
  subject=p.hydro?.optic==='split'?(selected??p.cells.slice().sort((a,b)=>b.hydro.eye.samples-a.hydro.eye.samples)[0]):null
  $('follow68').hidden=!subject
  $('live68').textContent=p.hydro?.optic!=='split'?'This sea retains earlier navigation. Choose Separate body and current in a new Combined sea.':
   !subject?'No swimmers here.':'#'+subject.id+' · '+OpticView.describe(subject)
 }
 return {show}
})()
