'use strict'
const SchoolView=(()=>{
 const $=id=>document.getElementById(id),Q=Agency,K=ShellSchool
 let seed=562
 function paint(id,a){
  const g=$(id).getContext('2d'),w=Q.side
  const gradient=g.createRadialGradient(190,170,10,190,170,290)
  gradient.addColorStop(0,'#134451');gradient.addColorStop(1,'#031d2c')
  g.fillStyle=gradient;g.fillRect(0,0,400,400)
  for(let k=0;k<a.length;k++){
   const x=k%w,y=Math.floor(k/w)
   if(!a[k]){
    if(k%413===7){g.fillStyle='#73baba53';g.fillRect(x*5,y*5,2,2)}
    continue
   }
   g.fillStyle=!a[k-w]||!a[k-1]?'#fff2ca':!a[k+w]||!a[k+1]?'#d38955':
    'hsl(35 86% '+(73+6*Math.cos(x*.94-y*.34))+'%)'
   g.fillRect(x*5,y*5,5,5)
  }
 }
 function trays(){
  const n=+$('size58').value,pattern=$('pattern58').value
  const grips=+$('grips58').value
  $('n58').value=n;$('g58').value=grips
  const eye=K.train(56321,grips,$('course58').value==='mixed')
  const images=pattern==='pair'?K.match(seed,n):[K.scene(seed,n,pattern),K.scene(seed^0x5fe,n+1,pattern)]
  if(seed%2)images.reverse()
  const guesses=images.map((a,i)=>{
   const id=i?'b58':'a58',truth=n+(i^(seed%2)),amount=Q.estimate(eye,a),area=a.reduce((v,b)=>v+b,0)
   paint(id,a)
   const label=truth+(truth===1?' object':' objects')
   $(id).setAttribute('aria-label',label+' occupying '+area+' pixels')
   $('k'+id).textContent=label+' · '+area+' pixels'
   return amount
  })
  const [left,right]=guesses,more=left>right?'left':'right'
  const verdict=Math.abs(left-right)<.01?'No preference.':(more==='left')===!!(seed%2)?'Correct. More on the '+more+'.':'It chose the '+more+' tray and missed.'
  $('verdict58').textContent='The fish estimates '+left.toFixed(1)+' on the left and '+right.toFixed(1)+' on the right. '+verdict
 }
 function reversal(){
  const change=$('shiftTest58').value==='flip'
  const {split,rows}=K.switching(Math.imul(+$('series58').value,0x49621a3)>>>0,change)
  const x=i=>33+5*i,y=v=>78-67*v
  const svg=$('forecast58')
  svg.replaceChildren()
  function add(tag,attributes,text){
   const el=document.createElementNS('http://www.w3.org/2000/svg',tag)
   for(const k in attributes)el.setAttribute(k,attributes[k])
   if(text)el.textContent=text
   svg.append(el)
  }
  add('rect',{x:x(split),y:7,width:60,height:139,fill:'#b2f4d112'})
  for(const v of [-1,0,1]){
   add('path',{d:'M33 '+y(v)+' H348',stroke:'#46717b'})
   add('text',{x:27,y:y(v)+4,'text-anchor':'end'},(v>0?'+':'')+v)
  }
  add('path',{d:'M33 '+y(.1)+' H348',stroke:'#ddedeb','stroke-dasharray':'2 3'})
  if(change)add('path',{d:'M'+x(split)+' 7 V146',stroke:'#fff'})
  const counts=[]
  for(const [key,color] of [['adaptive','#98efcb'],['lifetime','#ffbf82'],['recent','#9ec5ff']]){
   const d=rows.map((r,i)=>(i?'L':'M')+x(i)+' '+y(r[key])).join(' ')
   add('path',{d,stroke:color,fill:'none','stroke-width':key==='adaptive'?2.5:1.5})
   counts.push(rows.slice(split,split+12).filter(r=>(r[key]>.1)===r.spring).length)
  }
  for(const i of [0,15,31,47,63])add('text',{x:x(i),y:161,'text-anchor':'middle'},String(i+1))
  $('shiftResult58').textContent=(change?'The rim changed':'The rim stayed the same')+' after pair '+split+
   '. Correct choices over the next 12 pairs (shaded) · adaptive '+counts[0]+', lifetime '+counts[1]+', recent '+counts[2]+'.'
 }
 function causes(){
  reversal()
  const pairs=+$('rounds58').value,type=$('rim58').value
  const {q,events}=K.interventions(Math.imul(+$('series58').value,0x49621a3)>>>0,type,pairs)
  $('r58').value=pairs
  const box=$('history58')
  box.replaceChildren()
  for(const press of [true,false]){
   const row=document.createElement('div'),arm=press?q.press:q.wait
   const title=document.createElement('b')
   title.textContent=(press?'Press':'Wait')+' · '+arm[1]+' of '+pairs+' held'
   const strip=document.createElement('div')
   for(const e of events)if(e.press===press){
    const cell=document.createElement('span')
    cell.className=e.held?'held':'loose'
    strip.append(cell)
   }
   row.append(title,strip);box.append(row)
  }
  const gain=Math.round(100*Q.effect(q))
  $('choice58').textContent='Next choice · '+(Q.prefer(q)?'Press':'Wait')+'. Estimated effect '+(gain>0?'+':'')+gain+' percentage points.'
  $('effect58').textContent=(Q.rate(q.press)>.5?'A fish judging by the press row alone would press.':'Most press trials did not hold.')+
   (pairs<8?' With so few trials, this comparison is noisy.':' Compare the two rows before deciding which action helped.')
 }
 function show(){
  trays();causes()
  const s=p.nests,policy=s?.policy
  $('live58').hidden=!policy
  if(!policy)return
  $('status58').textContent=p.basin.name+' · '+(policy.mixed?'School-trained (mixed)':policy.founder?'School-trained (shell)':'Fresh')+' eyes. '+policy.trials+' random trials and '+policy.choices+
   ' decisions based on experience. '+policy.heldWith+' held after pressing and '+policy.heldWithout+' after waiting.'
  const c=p.cells.filter(c=>c.nest.cause).sort((x,y)=>y.nest.placed-x.nest.placed)[0]
  $('follow58').hidden=!c
  if(c){
   $('follow58').textContent='Follow fish '+c.id+' →'
   $('follow58').onclick=()=>{
    $('languageLab').close();selected=c
    document.querySelector('[data-mode="inspect"]').click()
    select(c)
   }
  }
 }
 function start(tab){
  $('size58').oninput=$('grips58').oninput=$('course58').onchange=$('pattern58').onchange=trays
  $('shiftTest58').onchange=reversal
  $('mix58').onclick=()=>{seed++;trays()}
  for(let i=1;i<=64;i++)$('series58').add(new Option('Series '+i,i))
  $('rounds58').oninput=$('rim58').onchange=$('series58').onchange=causes
  $('missing58').onclick=()=>{tab('nest56');$('nest56').scrollIntoView({block:'start'})}
  $('spawn58').onclick=()=>{
   $('languageLab').close();$('reset').click()
   $('regime').value='column';$('system21').value='combined'
   $('regime').dispatchEvent(new Event('change'))
   $('nestRule56').value='agency';$('founder58').value=$('course58').value==='mixed'?'mixed':'school'
   $('adapt58').checked=$('surge57').checked=true
   $('shift58').checked=$('shiftTest58').value==='flip'
   options38();$('founder58').focus()
  }
 }
 return {show,start}
})()
