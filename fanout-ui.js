'use strict'

const FanoutView=(()=>{
 const $=id=>document.getElementById(id),F=Fanout,M=Mushroom
 const pct=v=>Math.round(100*v)+'%',signed=v=>(v>0?'+':'')+v.toFixed(2)
 let c,original,sample,previous
 function preview(degrees,silenced=false){
  const pool={...p,fly:{...p.fly,silenced,probe:degrees*Math.PI/180}}
  const a=decide(pool,c),ctx=a.fan||F.begin(pool,c)
  const active=!!ctx.read&&!a.integration.next.asleep
  return {a,active,...ctx.read||F.read(pool,c,ctx)}
 }
 function cells(){
  const canvas=$('cells33'),g=canvas.getContext('2d'),index=+$('neuron33').value
  const current=new Set(sample.code),prior=new Set(F.feedback(c.fly)?.code)
  g.clearRect(0,0,1280,640)
  for(let i=0;i<M.units;i++){
   const on=current.has(i),old=prior.has(i)
   const x=(i%32)*40+20,y=Math.floor(i/32)*40+20
   g.fillStyle=on?(old?'#ffc881':'#88f3be'):old?'#93baff':'#20404d'
   if(on){g.shadowColor=g.fillStyle;g.shadowBlur=13}
   g.beginPath();g.arc(x,y,on?12:old?9:6,0,Math.PI*2);g.fill()
   g.shadowBlur=0
   if(i===index){g.strokeStyle='#fff';g.lineWidth=3;g.beginPath();g.arc(x,y,17,0,Math.PI*2);g.stroke()}
  }
  $('overlap33').textContent=F.feedback(c.fly)?sample.code.filter(i=>prior.has(i)).length+' cells shared with the last lesson':'No lesson yet'
  $('links33').replaceChildren()
  for(const [i,sign] of M.links(c.fly.model,index)){
   const label=document.createElement('span'),v=document.createElement('b')
   label.textContent=(sign<0?'− ':'+ ')+F.labels[i]
   v.textContent=signed(sign*sample.x[i])
   label.append(v);$('links33').append(label)
  }
 }
 function rotate(){
  const degrees=+$('rotate33').value,subject=c.fly
  $('offset33').textContent=degrees+'°'
  sample=degrees?preview(degrees):original
  const menu=$('neuron33'),choice=+menu.value
  menu.replaceChildren()
  sample.code.forEach(i=>menu.add(new Option('Cell '+(i+1),i)))
  if(previous===c&&sample.code.includes(choice))menu.value=choice
  previous=c
  cells()
  const altered=sample.code.filter(i=>!original.code.includes(i)).length
  const command=({a})=>signed(a.turn)+' / '+pct(a.thrust)+' / '+signed(a.dive)
  $('response33').textContent=altered+' of 26 active cells changed. Turn / thrust / dive · '+command(original)+
   (degrees?' → '+command(sample):'')+'. Only the new inputs rotate. Sleep, light, the original forecast and the live pond stay fixed.'
  const muted=$('silence33').getAttribute('aria-pressed')==='true'
  $('silence33').textContent=muted?'Restore sparse taste in the copy':'Silence sparse taste in the copy'
  $('effect33').textContent=muted?'With only the sparse readout silenced · '+command(preview(degrees,true))+
   '. With the layer connected · '+command(sample)+'. These are commands for this single tick.':''
  $('risks33').replaceChildren()
  for(const [k,n] of subject.model.samples.entries()){
   const row=$('risks33').insertRow()
   for(const value of [Digestion.names[k],+n.toFixed(2),pct(original.risk[k]),pct(sample.risk[k])])row.insertCell().textContent=value
  }
 }
 let previewSea,previewFish,previewJob=0
 function pattern(){
  const m=(previewFish||c).fly.association,k=+$('readout85').value
  const q=k<4?m?.body:m?.call
  const canvas=$('layer85'),g=canvas.getContext('2d')
  const row=m.brains[0].rows[k],code=new Set(q?.blocks[0])
  g.clearRect(0,0,canvas.width,canvas.height)
  for(let i=0;i<row.length;i++){
   const x=8+16*(i%64),y=8+16*(i>>6),on=code.has(i)
   g.fillStyle=row[i]>0?'#8ff9cc':row[i]<0?'#ffab82':'#92b6c8'
   g.globalAlpha=on?1:Math.min(.8,.18+Math.abs(row[i])*1.5)
   g.beginPath();g.arc(x,y,on?6:3,0,Math.PI*2);g.fill()
  }
  g.globalAlpha=1
  const label=code.size+' active · '+row.filter(Boolean).length+' trained weights'
  canvas.setAttribute('aria-label',AssociationMemory.labels[k]+' · '+label)
  $('key85').textContent=label+'. Bright cells are active. Mint raises the forecast, peach lowers it.'+
   (q?'':k<4?' Waiting for an awake stroke.':' Waiting for a call or flash.')
 }
 function forecasts(){
  const A=AssociationMemory,fish=previewFish||c,sea=previewSea||p,m=fish.fly.association
  $('circuit85').hidden=!p.fly.association
  if(!p.fly.association)return
  const muted=!!p.fly.muteAssociation
  $('pause85').textContent=muted?'Reconnect across sea':'Pause input across sea'
  $('preview85').hidden=!!fish.hunter
  $('preview85').disabled=false
  $('preview85').textContent=previewFish?'Back to swimmer':'Preview 40 strokes'
  const signal=A.signal({...sea,fly:{...sea.fly,muteAssociation:false}},fish)
  $('signal85').textContent=fish.hunter?'Hunters keep their hunting brain. Choose a grazer.':
   (previewFish?'Preview · 40 strokes in a copy of this basin. ':'')+
   (muted?'Input paused. Signals show what the network would send.':'Connected to the Combined brain.')+
   (m?.body?'':' Waiting for an awake stroke.')
  $('pattern85').hidden=$('outputs85').hidden=$('silence85').hidden=!m||!!fish.hunter
  $('effect85').textContent=''
  if(!m||fish.hunter)return
  pattern()
  const body=$('outputs85').tBodies[0]
  body.replaceChildren()
  A.labels.forEach((label,k)=>{
   const row=body.insertRow()
   const active=signal&&(k<4?m.body:m.call)
   for(const v of [label,m.count[k],pct(A.trust(m,k)),active?signed(signal[k]):'–'])row.insertCell().textContent=v
  })
  $('silence85').setAttribute('aria-pressed','false')
  $('silence85').textContent='Silence in a copy'
 }
 function previewForecast(){
  if(previewFish){show();return}
  const id=c.id,job=++previewJob,q=structuredClone(p)
  let ticks=0
  $('preview85').disabled=true
  function advance(){
   if(job!==previewJob||!$('languageLab').open||$('fly33').hidden)return
   for(let i=0;i<4;i++){step(q);ticks++}
   $('signal85').textContent='Swimming in a copy · '+ticks+' / 40'
   if(ticks<40){requestAnimationFrame(advance);return}
   previewFish=q.cells.find(f=>f.id===id)
   if(!previewFish){
    forecasts()
    $('signal85').textContent='This grazer died during the preview. Try another swimmer.'
    return
   }
   previewSea=q
   forecasts()
  }
  requestAnimationFrame(advance)
 }
 function compare(){
  const button=$('silence85'),mute=button.getAttribute('aria-pressed')!=='true'
  button.setAttribute('aria-pressed',mute)
  button.textContent=mute?'Restore in copy':'Silence in a copy'
  const sea=previewSea||p
  const command=muteAssociation=>{
   const a=decide({...sea,fly:{...sea.fly,muteAssociation}},previewFish||c)
   return [a.turn,a.thrust,a.dive].map(v=>v.toFixed(4)).join(' / ')
  }
  $('effect85').textContent='Turn / thrust / dive · connected '+command(false)+(mute?' · silenced '+command(true):'')+
   '. The live swimmer stays unchanged.'
 }
 function show(){
  previewJob++;previewSea=previewFish=null
  if($('current33').hidden)return
  c=p.cells.find(o=>o.id===+$('fish33').value)
  if(!c)return
  forecasts()
  original=preview(0)
  const f=c.fly,lesson=F.feedback(f),s=f.stats
  $('why33').textContent=F.names[p.fly.mode]+'. '+(original.active?'The current view activates this pattern.':
   'Preview of the pattern if a meal were visible now.')+' Select a bright cell to see its six inputs.'
  $('learn33').textContent=c.hunter?'Hunters eat prey. The three taste outputs here learn from grazer food.':lesson?'Last lesson · '+Digestion.names[lesson.kind]+'. '+(lesson.bad?'Nausea':'Relief')+
   ' arrived '+lesson.lag+' ticks after the remembered bite. The sparse layer had estimated '+pct(lesson.risk)+' risk.':
   'Each input adds to or subtracts from the cell’s score. Waiting for a bite and a later digestive reaction.'
  const ago=t=>t==null?'none':c.age-t+' ticks ago'
  $('events33').textContent='Last meal · '+ago(f.events[0])+'. Danger · '+ago(f.events[1])+'. Nausea · '+ago(f.events[2])+'.'
  $('score33').textContent='This swimmer has evaluated food on '+s.seen+' awake ticks. The sparse estimate would change a taste score on '+s.changed+' of them.'+
   (p.fly.mode==='watch'?' The original controller still steers.':'')+
   (s.credit?' Mean squared error against delayed reactions · original '+(s.base/s.credit).toFixed(3)+', combined '+(s.adjusted/s.credit).toFixed(3)+'. Lower is better.':'')
  $('silence33').setAttribute('aria-pressed','false')
  $('rotate33').value=0
  rotate()
 }
 function refresh(){
  const ready=p.fly&&p.cells.length&&p.memory&&p.fly.mode!=='time'&&p.fly.mode!=='phase'
  $('current33').hidden=!ready;$('older33').hidden=!!ready
  $('add33').hidden=!!p.fly||!p.column
  $('msg33').textContent=!p.column?'Start a water column to explore sparse learning.':!p.fly?
   'Add sparse learning and direct time inputs to your existing swimmers. Both basins keep their learned movement forecasts. Earlier columns also gain the intervening systems.':
   !p.memory?'Turn on Memory to use the sparse layer.':!p.cells.length?'No residents in this basin. Try the other side.':'This comparison uses only the new time inputs. Choose Combined to enable sparse learning.'
  if(!ready)return
  const menu=$('fish33')
  menu.replaceChildren()
  for(const o of p.cells.slice().sort((a,b)=>Number(a.hunter)-Number(b.hunter)||b.fly.stats.credit-a.fly.stats.credit)){
   menu.add(new Option('#'+o.id+' · '+(o.hunter?'Hunter':'Grazer'),o.id))
  }
  if(selected&&p.cells.includes(selected))menu.value=selected.id
  if(!$('fly33').hidden)show()
 }
 function start(refreshAll){
  AssociationMemory.labels.forEach((label,k)=>$('readout85').add(new Option(label,k)))
  $('readout85').onchange=pattern
  $('preview85').onclick=previewForecast
  $('languageLab').addEventListener('close',()=>{previewJob++;previewSea=previewFish=null})
  $('silence85').onclick=compare
  $('pause85').onclick=()=>{
   const muted=!p.fly.muteAssociation
   for(const b of strait.basins)b.fly.muteAssociation=muted
   show();save()
  }
  $('silence33').onclick=()=>{
   const b=$('silence33')
   b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')!=='true')
   rotate()
  }
  $('fish33').onchange=show
  $('neuron33').onchange=cells
  $('rotate33').oninput=rotate
  $('reset33').onclick=()=>{$('rotate33').value=0;rotate()}
  $('cells33').onclick=e=>{
   const b=e.currentTarget.getBoundingClientRect(),x=32*(e.clientX-b.left)/b.width,y=16*(e.clientY-b.top)/b.height
   const d=i=>(i%32+.5-x)**2+(Math.floor(i/32)+.5-y)**2
   $('neuron33').value=sample.code.reduce((a,i)=>d(i)<d(a)?i:a)
   cells()
  }
  $('add33').onclick=()=>{configureColumn('v33');sync();refreshAll();update();render();save()}
  $('follow33').onclick=()=>PassageView.visit(strait.focus,c)
 }
 return {refresh,start,show}
})()
