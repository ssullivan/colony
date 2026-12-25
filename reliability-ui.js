'use strict'
const ReliabilityView=(()=>{
 const $=id=>document.getElementById(id),pct=x=>Math.round(x*100)+'%'
 const labels=['Stable reef','Changing reef'],colors=['#ff8799','#ffcf80']
 const names=Anemones.names
 function paint(rows){
  const g=$('choice69').getContext('2d')
  g.clearRect(0,0,960,540)
  const label=(text,x,y,size,color='#e4fffa')=>{
   g.font=size+'px Arial';g.fillStyle=color;g.textAlign='center';g.fillText(text,x,y)
  }
  function flower(x,y,tone,active){
   g.save();g.translate(x,y)
   if(active){
    g.strokeStyle='#d2ffe7';g.lineWidth=4
    g.beginPath();g.arc(0,0,59,0,7);g.stroke()
   }
   for(let i=0;i<13;i++){
    g.rotate(2*Math.PI/13)
    g.fillStyle=tone+'ad'
    g.beginPath();g.moveTo(-7,4);g.bezierCurveTo(-18,-14,2,-30,-5,-43)
    g.bezierCurveTo(13,-42,19,-17,7,4);g.fill()
   }
   g.shadowBlur=19;g.shadowColor=tone;g.fillStyle=tone
   g.beginPath();g.arc(0,0,24,0,7);g.fill()
   g.fillStyle='#fff4d5';g.beginPath();g.arc(0,0,11,0,7);g.fill()
   g.restore()
  }
  for(const [i,r] of rows.entries()){
   g.save();g.translate(482*i,0)
   const bg=g.createLinearGradient(0,0,0,540)
   bg.addColorStop(0,'#16475a');bg.addColorStop(1,'#061e2b')
   g.fillStyle=bg;g.fillRect(0,0,478,540)
   for(let j=0;j<105;j++){
    g.fillStyle='#a4f9fa28';g.beginPath();g.arc(478*(.5+.49*Math.sin(j*6.91)),j*137%540,1+j%3,0,7);g.fill()
   }
   label(labels[i],239,55,42)
   const picked=r.choice,tilt=picked==null?0:picked ? .48 : -.48
   if(picked!=null){
    g.beginPath();g.moveTo(239,414);g.quadraticCurveTo(picked?319:159,320,picked?321:157,313)
    g.setLineDash([7,12]);g.lineWidth=5;g.strokeStyle='#b9ffe5';g.stroke();g.setLineDash([])
   }
   for(const k of [0,1]){
    const x=k?357:121
    label(names[k],x,116,36,colors[k])
    flower(x,197,colors[k],picked===k)
    label(pct(r.risk[k]),x,304,43)
   }
   g.save();g.translate(239,396);g.rotate(tilt)
   g.fillStyle='#6ad7cd';g.beginPath();g.moveTo(0,15);g.lineTo(-25,53);g.lineTo(0,46);g.lineTo(24,53);g.fill()
   g.beginPath();g.ellipse(0,-3,45,11,0,0,7);g.fill()
   g.shadowBlur=20;g.shadowColor='#7de4c4';g.fillStyle='#aeffdc'
   g.beginPath();g.moveTo(0,40);g.bezierCurveTo(-15,8,-41,-34,0,-52)
   g.bezierCurveTo(41,-34,15,8,0,40);g.fill()
   g.fillStyle='#062333'
   for(const x of [-12,12]){g.beginPath();g.arc(x,-28,5,0,7);g.fill()}
   g.restore()
   label(picked==null?'Passes both':'Chooses '+names[picked],239,505,37,'#adffde')
   g.restore()
  }
 }
 function draw(){
  const delay=+$('delay69').value,lesson=$('lesson69').value,mode=$('control69').value
  const rows=[false,true].map(changing=>ReliabilityTrial.demo(changing,lesson,delay,mode))
  $('ticks69').textContent=delay
  paint(rows)
  const first=rows[0].choice,last=rows[1].choice
  const choice=i=>i==null?'pass both':'choose '+names[i]
  const memory=rows[0].by.map((v,i)=>names[i]+(v?' '+(v.harm?'stung':'felt safe')+' '+(rows[0].age-v.age)+' ticks ago':' is unfamiliar')).join('. ')
  $('decision69').textContent=memory+'. '+(first===last?'Both fish '+choice(first)+'.':
   'The fish from the stable reef would '+choice(first)+'. The other would '+choice(last)+'.')+' Percentages show estimated sting risk.'
  const bars=$('bars69')
  bars.replaceChildren()
  for(const [i,r] of rows.entries()){
   const line=document.createElement('div')
   line.textContent=labels[i]
   const track=document.createElement('div')
   for(const [j,w] of r.weights.entries()){
    const cell=document.createElement('i')
    cell.style.width=100*w+'%'
    track.append(cell)
   }
   line.append(track)
   bars.append(line)
  }
  $('detail69').textContent=rows.map((r,i)=>labels[i]+' · '+r.weights.map((w,j)=>pct(w)+' '+['long','medium','short'][j]).join(', ')).join('. ')+'.'
 }
 function show(tab){
  if(!$('lesson69').onchange){
   $('lesson69').onchange=$('control69').onchange=$('delay69').oninput=draw
   $('previous69').onclick=()=>tab('flume68')
   $('setup69').onclick=()=>{
    $('languageLab').close();$('reset').click()
    $('regime').value='column';$('system21').value='combined'
    $('regime').dispatchEvent(new Event('change'))
    $('choice43').value='adaptive';$('pain38').value='local'
    $('habitat45').value='garden';$('season44').value='season'
    options38();$('choice43').focus()
   }
  }
  draw()
  const list=$('subject69'),active=p.anemones?.mode==='adaptive'
  const score=c=>c.anemone.context.reliability?.repeats??0
  const fish=active?p.cells.filter(c=>!c.hunter).sort((a,b)=>score(b)-score(a)||b.anemone.visits-a.anemone.visits):[]
  list.replaceChildren()
  for(const c of fish)list.add(new Option('Grazer #'+c.id,c.id))
  if(fish.includes(selected))list.value=selected.id
  list.hidden=!fish.length
  list.onchange=()=>{
   const c=fish[list.selectedIndex],m=c?.anemone.context.reliability
   const errors=$('errors69')
   errors.hidden=!m?.repeats||!p.memory||!p.forecast||p.pain.mode!=='local'
   errors.textContent=errors.hidden?'':'Mean squared error on these same repeat contacts · '+(m.loss/m.repeats).toFixed(3)+
    ' with learned weights and '+(m.fixedLoss/m.repeats).toFixed(3)+' with frozen weights. Lower is better.'
   $('live69').textContent=!active?'Choose Set up a reef for a new Combined sea with seasonal gardens and learned color reliability.':
    !c?'No grazers in this basin.':!p.forecast||!p.memory||p.pain.mode!=='local'?'This grazer needs memory, forecasts and local pain enabled to use these predictions.':
    c.anemone.visits+' contacts · '+score(c)+' repeat lessons. Estimated sting risk · '+
    names.map((name,k)=>name+' '+pct(Reliability.estimate(m,k,c.age))).join(' / ')+'. '+
    (m?'Long, medium and short weights · '+m.weights.map(pct).join(' / ')+'.':'No clear lesson yet.')
  }
  list.onchange()
 }
 return {show}
})()
