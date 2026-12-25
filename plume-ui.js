'use strict'

const PlumeView=(()=>{
 const $=id=>document.getElementById(id),P=Plumes,T=PlumeTrial
 const colors={full:'#78e4ff',plain:'#c1c7d6',guard:'#f6be70'}
 const labels={full:'Full recall',guard:'Familiar only',plain:'Taste alone'}
 const flavor=v=>v>0?'Amber':v<0?'Pearl':'Tie'
 let animal,trial,env,point,layer
 function plot(){
  const canvas=$('plot29'),w=canvas.clientWidth,h=195
  if(!w||!animal)return
  if(!trial){run();return}
  canvas.width=w*2;canvas.height=h*2
  const g=canvas.getContext('2d')
  g.scale(2,2);g.font='12px Arial'
  const peak=Math.max(.1,...trial.curve.flatMap(v=>Object.keys(labels).map(k=>Math.abs(v[k]))))
  const X=t=>12+t*(w-24)/128,Y=v=>87-v*57/peak
  const line=(x,y,u,v,c)=>{
   g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.strokeStyle=c;g.stroke()
  }
  for(const t of [0,32,64,96,128]){
   line(X(t),23,X(t),154,'#234550')
   g.textAlign=t===0?'left':t===128?'right':'center'
   g.fillStyle='#a4c2c5';g.fillText(t===128?'128 ticks':t,X(t),185)
  }
  g.textAlign='left';g.fillStyle='#ffcf79';g.fillText('Amber',12,16)
  g.fillStyle='#ffb9df';g.fillText('Pearl',12,166)
  line(12,87,w-12,87,'#537480')
  const now=trial.curve[+$('scrub29').value]
  line(X(now.t),22,X(now.t),153,'#d8f7f2')
  for(const k of ['full','plain','guard']){
   g.lineWidth=k==='plain'?1.6:2.8
   g.setLineDash(k==='guard'?[6,5]:k==='plain'?[2,4]:[])
   g.strokeStyle=colors[k];g.beginPath()
   for(const v of trial.curve)g.lineTo(X(v.t),Y(v[k]))
   g.stroke();g.setLineDash([])
   g.fillStyle=colors[k];g.beginPath()
   g.arc(X(now.t),Y(now[k]),k==='full'?6:3,0,Math.PI*2);g.fill()
  }
  $('tick29').textContent=now.t+' ticks'
  $('scores29').replaceChildren()
  for(const k of Object.keys(labels)){
   const box=document.createElement('div'),b=document.createElement('b')
   b.textContent=flavor(now[k])
   box.style.color=colors[k]
   box.append(labels[k],b)
   $('scores29').append(box)
  }
  const match=v=>v===0?'tied':(v>0)===(trial.better===1)?'right':'wrong'
  $('verdict29').textContent='At tick '+now.t+' full recall is '+match(now.full)+'. The familiarity check '+
   (now.guard===now.plain?'falls back to taste alone.':'uses the scent memory and is '+match(now.guard)+'.')
 }
 function run(){
  if(!animal)return
  const site=+$('site29').value,z=+$('depth29').value,bloom=+$('bloom29').value
  if(!env||env.z!==z||env.site!==site)env={...T.prepare(strait,z,site),site}
  trial=T.run(animal,env,animal.id%2)[1-bloom]
  const [amber,pearl]=env.test[bloom].value
  $('answer29').textContent=(site===5?'Same food relationship as training. ':'Reversed food relationship. ')+
   'More energy now · '+Digestion.names[trial.better]+'  (amber '+amber+', pearl '+pearl+').'
  plot()
 }
 function slice(){
  if(!animal||!$('field29').open)return
  const q=$('map29'),g=q.getContext('2d')
  const z=point.z=+$('z29').value
  if(!layer||layer.z!==z){
   layer=document.createElement('canvas')
   layer.width=W/6;layer.height=120;layer.z=z
   const ctx=layer.getContext('2d'),image=ctx.createImageData(W/6,120)
   for(let j=0;j<120;j++)for(let i=0;i<W/6;i++){
    const o={x:6*i+3,y:6*j+3,z}
    const rgb=z>=120&&!Habitat.clear(o,0)?[0,0,0]:P.tint(P.sample(p,o))
    const k=(j*W/6+i)*4
    image.data.set([5+rgb[0]*198,25+rgb[1]*198,35+rgb[2]*198,255],k)
   }
   ctx.putImageData(image,0,0)
  }
  g.drawImage(layer,0,0,q.width,q.height)
  g.save()
  g.scale(q.width/W,q.height/720)
  g.lineWidth=2;g.strokeStyle='#c7ece95c';g.setLineDash([6,5])
  g.beginPath();g.moveTo(0,360);g.lineTo(W,360)
  for(const x of [W/3,2*W/3]){g.moveTo(x,0);g.lineTo(x,720)}
  g.stroke();g.setLineDash([])
  for(const c of p.cells)if(Math.abs(c.z-z)<16){
   g.fillStyle=c.hunter?'#ff9568':'#e8fff6';g.beginPath();g.arc(c.x,c.y,5,0,2*Math.PI);g.fill()
  }
  const {x,y}=point
  for(const w of [8,3]){
   g.lineWidth=w;g.strokeStyle=w===8?'#0a2333':'#fff'
   g.beginPath();g.arc(animal.x,animal.y,19,0,Math.PI*2);g.stroke()
   g.beginPath();g.moveTo(x-17,y);g.lineTo(x+17,y);g.moveTo(x,y-17);g.lineTo(x,y+17);g.stroke()
  }
  g.restore()
  $('meters29').textContent=z+' m'
  const readings=$('readings29')
  readings.replaceChildren()
  if(z>=120&&!Habitat.clear(point,0)){readings.textContent='Inside rock. Move the sample.';return}
  const n=structuredClone(animal.nose),sample=P.sample(p,point)
  // Project the short-term receptor response without touching memory.
  if(p.plumes.mode!=='blind')for(let i=0;i<12;i++)P.inhale(n,sample)
  for(const [i,name] of ['Mint','Gold','Violet','Background'].entries()){
   const el=document.createElement('div'),bar=document.createElement('span')
   bar.style.setProperty('--reading',Math.round(n.sense[i]*100)+'%')
   el.style.color=P.colors[i]
   el.append(name+' · '+Math.round(n.sense[i]*100)+'%',bar);readings.append(el)
  }
  const diff=Digestion.estimate(p,animal,1,n.sense)-Digestion.estimate(p,animal,2,n.sense)
  readings.append('After 12 ticks in this sample · '+flavor(diff))
 }
 function resetPoint(){
  if(!animal)return
  point={x:animal.x,y:animal.y};$('z29').value=Math.round(animal.z)
  slice()
 }
 function select(){
  animal=p.cells.find(c=>c.id===+$('animal29').value)
  if(!animal)return
  $('nose29').textContent=P.modes[p.plumes.mode]+' · '+animal.palate.odor.input.length+' tuned scent neurons. The bars predict this animal’s receptor response. Its pressure, learned tastes and memories stay fixed.'
  $('meals29').replaceChildren()
  const {input,strength,value}=animal.palate.odor
  const units=input.map((scent,i)=>{
   const weight=Math.max(...strength[i]),kind=strength[i].indexOf(weight)
   return {scent,weight,kind,signal:value[i][kind]/weight}
  }).sort((a,b)=>b.weight-a.weight)
  for(const e of units.slice(0,4)){
   const row=document.createElement('div')
   row.append(Digestion.names[e.kind]+' · '+(e.signal>0?'relief':'nausea')+' · weight '+e.weight.toFixed(2))
   for(const [k,v] of e.scent.entries()){
    const bar=document.createElement('span')
    bar.style.color=P.colors[k];bar.style.setProperty('--reading',Math.round(v*100)+'%')
    row.append(bar)
   }
   $('meals29').append(row)
  }
  resetPoint()
  if($('plot29').clientWidth)run()
 }
 function refresh(){
  trial=animal=env=layer=null
  $('start29').hidden=!!p.plumes&&!!p.cells.length
  $('living29').hidden=!$('start29').hidden
  $('add29').hidden=!p.column||!!p.plumes
  $('old29').textContent=!p.column?'Set up a water column to try bloom scents.':p.plumes?
   'No swimmers here. Try the other basin under Migration.':
   'Keep the residents and their memories. Add dissolved scents and replace regional forecast inputs in both basins. Older columns also gain missing systems, including delayed digestion and edible buds.'
  if(!$('start29').hidden)return
  const el=$('animal29')
  el.replaceChildren()
  for(const c of p.cells.slice().sort((a,b)=>b.palate.odor.input.length-a.palate.odor.input.length||Number(a.hunter)-Number(b.hunter)))
   el.add(new Option('#'+c.id+' · '+(p.predation&&c.hunter?'Hunter':'Grazer')+' · '+c.palate.odor.input.length+' scent neurons',c.id))
  if(selected&&p.cells.includes(selected))el.value=selected.id
  $('overlay29').textContent=p.overlay==='bloom'?'Hide in Experiment':'Show in Experiment'
  select()
 }
 function study(){
  if(location.protocol==='file:')return
  const seed=$('seed29')
  fetch('plume-results.json?v=29').then(r=>r.json()).then(data=>{
   for(const name of new Set(data.map(r=>r.seed)))seed.add(new Option(name,name))
   seed.disabled=false
   seed.onchange=()=>{
    const rows=data.filter(r=>!seed.value||r.seed===seed.value)
    for(const [i,mode] of Object.keys(P.modes).entries()){
     const cells=$('rows29').rows[i].cells
     const sum=key=>rows.reduce((n,r)=>n+(r.mode===mode?r[key]:0),0)
     cells[1].textContent=sum('alive')
     cells[2].textContent=sum('births').toLocaleString('en-US')
     cells[3].textContent=(100*sum('correct')/sum('pairs')).toFixed(1)+'%'
    }
   }
  }).catch(()=>{seed.disabled=true})
 }
 function start(refreshAll){
  study()
  $('add29').onclick=()=>{configureColumn('v29');sync();refreshAll();update();render();save()}
  $('animal29').onchange=select
  for(const id of ['site29','depth29','bloom29'])$(id).onchange=run
  $('scrub29').oninput=plot
  new ResizeObserver(plot).observe($('plot29'))
  $('z29').oninput=slice
  $('field29').ontoggle=slice
  $('here29').onclick=resetPoint
  $('overlay29').onclick=()=>{
   p.overlay=p.overlay==='bloom'?'all':'bloom'
   $('languageLab').close();deck.navigate('experiment');sync();render();save()
  }
  $('map29').onclick=e=>{
   const r=$('map29').getBoundingClientRect()
   point.x=Math.max(0,Math.min(W-1,W*(e.clientX-r.left)/r.width))
   point.y=Math.max(0,Math.min(719,720*(e.clientY-r.top)/r.height))
   slice()
  }
  $('map29').onkeydown=e=>{
   const step={ArrowUp:[0,-30],ArrowDown:[0,30],ArrowLeft:[-30,0],ArrowRight:[30,0]}[e.key]
   if(!step)return
   e.preventDefault()
   point.x=(point.x+step[0]+W)%W;point.y=(point.y+step[1]+720)%720
   slice()
  }
 }
 return {start,refresh}
})()
