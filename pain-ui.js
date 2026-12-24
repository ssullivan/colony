'use strict'

const PainView=(()=>{
 const $=id=>document.getElementById(id)
 const pct=x=>Math.round(x*100)+'%'
 const points=[[527,75],[144,75],[310,45],[310,105],[324,193],[324,254],[447,222],[374,231]]
 let site=2,fish
 function render(){
  if(!fish)return
  const strength=+$('strength38').value/100
  const probe={...fish,pain:structuredClone(fish.pain)}
  if(strength)Pain.pulse(probe,site,strength)
  const local=decide({...p,pain:{mode:'local'}},probe)
  const silent=decide({...p,pain:{mode:'silent'}},probe)
  const m=fish.pain,levels=probe.pain.levels
  $('history38').textContent='In the pond · '+m.hits+' impacts · '+m.withdrawals+' ticks withdrawing · '+Pain.modes[p.pain.mode]
  $('site38').textContent=Pain.names[site]+' · test pulse'
  $('amount38').textContent=pct(strength)
  Pain.names.forEach((name,k)=>{
   const button=$('parts38').children[k],spot=$('spots38').children[k]
   button.setAttribute('aria-pressed',site===k)
   button.lastChild.textContent=pct(m.levels[k])
   spot.setAttribute('fill',levels[k]?('#ff825f'):'#123349')
   spot.setAttribute('r',9+levels[k]*8)
   spot.setAttribute('stroke',site===k?'#fff':'#a9f8da')
   spot.setAttribute('stroke-width',site===k?5:2)
  })
  const delta=local.nerves.reduce((n,x,i)=>n+Number(Math.abs(x-silent.nerves[i])>.001),0)
  const effect=local.withdraw?local.behavior:local.integration.next.asleep?'Sleeping':
   local.integration.sky.hazard||local.evade||local.relay?'Escape takes priority':
   site===7&&levels[7]?'Nausea reduces appetite at tasting':'No withdrawal reflex'
  $('reaction38').textContent=effect+' · '+delta+' of 24 neural inputs changed.'
  $('motor38').replaceChildren()
  for(const [label,key,pos,neg] of [['Turn','turn','right','left'],['Thrust','thrust','ahead','back'],['Fins','dive','down','up']]){
   const row=document.createElement('div')
   const b=document.createElement('b')
   b.textContent=label;row.append(b)
   for(const a of [local,silent]){
    const span=document.createElement('span'),u=a[key]
    span.textContent=Math.abs(u)<.005?'Neutral':pct(Math.abs(u))+' '+(u>0?pos:neg)
    span.style.setProperty('--amount',pct(Math.abs(u)))
    row.append(span)
   }
   $('motor38').append(row)
  }
  const chase=fish.pursuit
  $('steering38').textContent='This swimmer · '+chase.bouts+' pursuits over '+chase.ticks+' ticks. Visual pursuit lets one visible food guide a stroke. The scrambled control changes turn and dive directions. Both yield to danger and breathing distress.'
 }
 function show(){
  if($('live38').hidden)return
  fish=p.cells.find(c=>c.id===+$('fish38').value)
  render()
 }
 function refresh(){
  const active=!!p.pain&&p.cells.length>0
  $('early38').hidden=active;$('live38').hidden=!active
  $('add38').hidden=!strait?.reach||!!p.pain
  $('invite38').textContent=p.pain?'No residents here. Try another basin.':strait?.reach?
   'Add eight body signals to the current swimmers. Their brains, age, memories and feeding histories stay intact. The new skin signals start quiet.':
   'This lab uses the three-basin world. Open Amber Reach under Migration or start a new Combined sea.'
  if(!active)return
  const menu=$('fish38')
  menu.replaceChildren()
  const score=c=>Math.max(...c.pain.levels)+(c.temporal.asleep?0:.25)+(c.hunter?0:.15)
  for(const c of p.cells.slice().sort((a,b)=>score(b)-score(a)))
   menu.add(new Option((c.hunter?'Hunter':'Grazer')+' #'+c.id,c.id))
  if(p.cells.includes(selected))menu.value=selected.id
  $('mode38').value=p.pain.mode;$('policy38').value=p.pursuit.mode
  if(!$('body38').hidden)show()
 }
 function start(refreshAll){
  for(const [key,label] of Object.entries(Pain.modes))$('mode38').add(new Option(label,key))
  for(const [key,label] of Object.entries(Pursuit.names))$('policy38').add(new Option(label,key))
  Pain.names.forEach((name,k)=>{
   const button=document.createElement('button')
   const v=document.createElement('b')
   button.append(name,v)
   const spot=document.createElementNS('http://www.w3.org/2000/svg','circle')
   spot.setAttribute('cx',points[k][0]);spot.setAttribute('cy',points[k][1])
   button.onclick=spot.onclick=()=>{
    site=k
    if(!$('strength38').valueAsNumber)$('strength38').value=85
    render()
   }
   $('spots38').append(spot);$('parts38').append(button)
  })
  $('fish38').onchange=show
  $('strength38').oninput=render
  $('clear38').onclick=()=>{$('strength38').value=0;render()}
  $('follow38').onclick=()=>PassageView.visit(strait.focus,fish)
  $('mode38').onchange=$('policy38').onchange=()=>{
   for(const b of strait.basins){
    b.pain.mode=$('mode38').value;b.pursuit.mode=$('policy38').value
   }
   update();render();save()
  }
  $('add38').onclick=()=>{
   Pain.enable(strait);Pursuit.enable(strait,'blend')
   sync();refreshAll();update();deck.draw();save()
  }
  $('restart38').onclick=()=>{
   $('languageLab').close()
   $('reset').click()
   $('system21').value='combined'
   options38()
   $('life38').focus()
  }
 }
 return {start,refresh,show}
})()
