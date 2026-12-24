'use strict'
const PatienceView=(()=>{
 const $=id=>document.getElementById(id),S=Patience
 const percent=v=>Math.round(100*v)+'%',signed=v=>(v>0?'+':'')+v
 const labels={direct:'Eat',test:'Test',innate:'Inherited',shift:'Mixed up',learn:'Learn'}
 let fish,swap=false,harm=false,loaded=false
 function drawing(i,v){
  const tentacles=Array.from({length:12},(_,j)=>{
   const x=j*3.6-20,y=-14-9*Math.sin(j*.8)**2
   return '<g transform="rotate('+x*1.3+')"><path d="M0 0Q'+(x-4)+' -8 '+x+' '+y+'" stroke="'+
    (j%2?'#e75275':'#ff8396')+'" stroke-width="3" fill="none"/><circle cx="'+x+'" cy="'+y+'" r="2.5" fill="#ffd3ad"/></g>'
  }).join('')
  return '<svg viewBox="0 0 174 115" aria-hidden="true"><defs><linearGradient id="scale50'+i+'" x2="0" y2="1">'+
   '<stop stop-color="#9dddbb"/><stop offset=".5" stop-color="#389aa5"/><stop offset="1" stop-color="#ffdf97"/></linearGradient></defs>'+
   '<path d="M-10 108Q25 85 70 102T190 89V125H-10" fill="#062633"/>'+
   '<g fill="none" stroke="#77c6b6" opacity=".34"><circle cx="133" cy="13" r="5"/><circle cx="146" cy="28" r="3"/><circle cx="132" cy="36" r="2"/></g>'+
   '<g transform="translate(132 87)"><path d="M-13 21Q-5 9 -9 -1H9Q5 8 13 21" fill="#a24c65"/>'+tentacles+'</g>'+
   '<g transform="translate('+(v.tap?'66 45) rotate(9)':'79 47) rotate(21)')+'">'+
   '<path d="M-32 0Q-48 -21 -59 -16L-51 1L-59 17Q-45 20 -32 0M-19 -9Q-25 -36 4 -26L17 -13M-14 10L-9 25L10 14" fill="#ef9561"/>'+
   '<path d="M-42 -4Q-30 -3 -15 -13Q8 -29 36 -6Q47 2 38 8Q16 23 -7 16Q-28 5 -42 4Z" fill="url(#scale50'+i+')"/>'+
   '<path d="M15 -12Q6 -2 17 10M-1 -12Q-9 -5 -4 5M-13 -8L-15 0" fill="none" stroke="#174f6b" stroke-width="3" opacity=".65"/>'+
   '<circle cx="28" cy="-4" r="6" fill="#ffdda1"/><circle cx="29" cy="-4" r="4.5" fill="#082334"/><circle cx="30" cy="-5.5" r="1.5" fill="#fff"/>'+
   '<path d="'+(v.tap?'M9 5Q33 6 49 21Q23 29 9 5':'M9 5Q3 21 -16 22Q-4 4 9 5')+'" fill="#93ecce" stroke="#cdffea"/></g>'+
   (v.hurt?'<path d="M105 46L104 36M114 49L121 37M120 55L130 51" stroke="#ffb06a" stroke-width="3" stroke-linecap="round"/>':'')+'</svg>'
 }
 function chart(){
  const hunger=$('hunger50').value/100,gene=$('gene50').value/100,mode=$('rule50').value
  const pair=PatienceTrial.compare(p,fish,{hunger,gene,swap,harm,mode})
  $('hungerVal50').textContent=percent(hunger);$('geneVal50').textContent=percent(gene)
  $('swap50').setAttribute('aria-pressed',swap);$('sting50').setAttribute('aria-pressed',harm)
  $('twins50').innerHTML=pair.map((v,i)=>'<article>'+(i?'Lost to a rival':'Ate in time')+drawing(i,v)+
   '<strong>'+(v.tap?'Test first':'Eat now')+'</strong><span>'+signed(v.energy)+' energy</span>'+
   '<small>'+v.hurt.toFixed(2)+' pain</small></article>').join('')
  const [a,b]=pair
  $('note50').textContent=(swap?'The twins traded their waiting records. ':'')+
   (a.tap!==b.tap?'The twin expecting a quicker reward tests first. ':
    mode==='learn'?'Both now favor the same action. ':'This rule gives both twins the same choice. ')+
   (harm?'A light touch softens the sting.':'Testing costs one energy and delays the meal by ten ticks.')
  const body=$('values50')
  body.replaceChildren()
  for(const [name,key] of [['Sting chance','danger'],['Timely meal','recovery'],['Wait cost','cost'],['Eat now','meal'],['Test first','sample']]){
   const tr=body.insertRow()
   tr.insertCell().textContent=name
   for(const v of pair)tr.insertCell().textContent=['danger','recovery'].includes(key)?percent(v[key]):v[key].toFixed(2)
  }
 }
 function live(){
  const s=p.anemones,mode=s?.fins?.patience,m=fish.anemone?.context.patience
  $('mode50').value=mode??'learn'
  $('setupNote50').textContent='Enables learning by tail, recognition and wake sensing. '+
   (s?'Keeps the existing colonies. ':'Plants seasonal gardens. ')+
   (s?.fins?.inquiry?'Keeps your investigation rule.':'Adds matching taps for uncertain sightings.')+
   ' Original reef turns off the new feeding choices and restores long closures.'
  $('status50').textContent=mode?S.modes[mode]+' · Grazer #'+fish.id+' inherited '+percent(fish.anemone.fin.patience)+
   ' patience. It tested '+(m?.tests??0)+' of '+(m?.choices??0)+' ordinary choices.':'The new feeding rules are off. The twins are separate copies.'
  $('memory50').replaceChildren();$('last50').textContent=''
  if(!mode||!m)return
  const v=m.last
  $('memory50').textContent=(m.won+m.lost)+' quiet tests settled · '+m.won+' timely meals · '+m.lost+' missed'
  if(v)$('last50').textContent='At age '+v.age+' it '+(v.tap?'tested ':'ate at ')+Anemones.names[v.k]+
   ' with an estimated '+percent(v.danger)+' chance of a sting. '+(v.hurt?'It felt pain.':'The touch was quiet.')+
   (mode==='learn'&&v.tap!==v.inherited?' Experience changed that choice.':'')
 }
 function select(){
  fish=p.cells.find(c=>c.id===+$('fish50').value)
  chart();live()
 }
 function show(){
  if(!loaded&&location.protocol!=='file:'){
   loaded=true
   fetch('patience-results.json?v=50').then(r=>r.json()).then(study).catch(()=>{loaded=false;$('study50').hidden=true})
  }
  const list=p.cells.filter(c=>!c.hunter)
  const ok=!!(p.pursuit&&p.pain?.mode==='local'&&p.social&&list.length)
  $('ready50').hidden=!ok;$('early50').hidden=ok
  if(!ok)return
  const rank=c=>c.anemone?.context.patience?.choices??0,el=$('fish50')
  el.replaceChildren()
  for(const c of list.sort((a,b)=>rank(b)-rank(a)))el.add(new Option('Grazer #'+c.id,c.id))
  if(list.includes(selected))el.value=selected.id
  select()
 }
 function study(data){
  const el=$('seed50')
  el.add(new Option('All seas','all'))
  for(const seed of new Set(data.map(r=>r.seed)))el.add(new Option(seed,seed))
  el.onchange=$('group50').onchange=()=>{
   const mode=$('group50').value,body=$('rows50')
   const headers={life:['Rule','Energy','Stings','Alive'],test:['Rule','Tests','Meals','Rivals'],memory:['Rule','Choices','Changed','Error']}
   $('head50').innerHTML=headers[mode].map(s=>'<th>'+s+'</th>').join('')
   body.replaceChildren()
   for(const [arm,label] of Object.entries(labels)){
    const rows=data.filter(r=>r.arm===arm&&(el.value==='all'||r.seed===el.value))
    const sum=k=>rows.reduce((t,r)=>t+r[k],0),n=sum('n')
    const values=mode==='life'?[(sum('direct')/n).toFixed(2),(sum('stings')/n).toFixed(2),(100*sum('alive')/n).toFixed(1)+'%']:
     mode==='test'?[sum('taps'),sum('same'),sum('rival')]:
     [sum('choices'),sum('changed'),(rows.reduce((t,r)=>t+r.loss/r.choices,0)/rows.length).toFixed(3)]
    const tr=body.insertRow()
    for(const v of [label,...values])tr.insertCell().textContent=v
    if(arm==='learn'){
     const r=rows.find(r=>r.examples.length),v=r?.examples[0]
     $('example50').textContent=v?'One changed decision in '+r.seed+' · Grazer #'+v.id+' at age '+v.age+
      ' would have '+(v.inherited?'tested':'eaten')+' on instinct. Using its experience it '+(v.tap?'tested ':'ate at ')+Anemones.names[v.k]+
      '. '+(v.hurt?'It felt pain.':'The touch was quiet.'):''
    }
   }
   $('caption50').textContent={life:'Direct anemone energy, stings including light touches, and survival per founder.',
    test:'All tests include social investigations. Meals and Rivals count who fed at the same safe colony within 32 ticks of a test.',
    memory:'Ordinary choices, differences from the inherited choice, and mean squared error predicting a pain pulse. Lower error is better. Mixed up reads a different color’s memory.'}[mode]
  }
  el.onchange();$('study50').hidden=false
 }
 function start(change){
  for(const [k,label] of Object.entries(S.modes)){
   for(const id of ['mode50','patience50'])$(id).add(new Option(label,k))
   if(k!=='off')$('rule50').add(new Option(label,k))
  }
  $('rule50').value='learn'
  $('rule50').onchange=chart
  $('fish50').onchange=select
  $('hunger50').oninput=$('gene50').oninput=chart
  $('swap50').onclick=()=>{swap=!swap;chart()}
  $('sting50').onclick=()=>{harm=!harm;chart()}
  $('reset50').onclick=()=>{
   harm=swap=false;$('hunger50').value=30;$('gene50').value=70;$('rule50').value='learn';chart()
  }
  $('setup50').onclick=()=>$('restart21').click()
  $('prior49').onclick=()=>change('inquire49')
  $('go48').onclick=()=>change('tails48')
  $('apply50').onclick=()=>{
   const added=!p.anemones,mode=$('mode50').value
   if(mode==='off'&&p.anemones?.fins?.mode!=='local')return
   if(p.anemones?.fins?.mode!=='local'){
    Anemones.enable(strait,'faces')
    if(added){Thickets.plant(strait);Turnover.cycle(strait)}
    if(!p.lateral)Lateral.enable(strait)
    Mirror.enable(strait,'motion')
    Dialect.enable(strait,'local')
   }
   if(mode!=='off'&&!p.anemones.fins.inquiry)Inquiry.enable(strait,'tap')
   S.enable(strait,mode)
   live();save();render();update()
  }
 }
 return {start,show}
})()
