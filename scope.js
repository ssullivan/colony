'use strict'

function layerNames(net){
 const count=net.layers.length-4
 return ['Senses','Perception','Memory',...Array.from({length:count},(_,i)=>count>1?'Plan '+(i+1):'Plan'),'Decision','Output']
}

// Both canvases use the same coordinates for painting and hit testing.
function drawDeep(canvas,c,action,selected=null,muted=false){
 const g=canvas.getContext('2d'), layers=action.deep.activity
 const names=layerNames(c.deep)
 const {width:w,height:h}=canvas
 const dx=(w-112)/(layers.length-1)
 const coords=layers.map((values,i)=>values.map((_,k)=>({
  x:56+dx*i,y:42+(k+.5)*(h-105)/values.length
 })))
 g.clearRect(0,0,w,h)
 for(let i=0;i<c.deep.layers.length;i++){
  const rows=c.deep.layers[i]
  for(let j=0;j<rows.length;j++){
   const dest=j%layers[i+1].length
   const to=coords[i+1][dest]
   for(let k=1;k<rows[j].length;k+=2){
    const src=rows[j][k]
    const from=src<0?coords[i+1][-src-1]:coords[i][src]
    const focus=selected&&((selected.layer===i&&selected.unit===dest)||
     (selected.layer===i-1&&src===selected.unit))
    const value=rows[j][k+1]*(src<0?(c.gated?.[-src-1]||0):layers[i][src])/48
    g.strokeStyle=value<0?'#b6512e':'#0c796d'
    g.globalAlpha=focus ? .8 : selected ? .055 : .09+.38*Math.min(1,Math.abs(value))
    g.lineWidth=focus?3:1.6
    g.beginPath();g.moveTo(from.x,from.y)
    if(src<0)g.bezierCurveTo(to.x+48,from.y-18,to.x+48,to.y+18,to.x,to.y)
    else g.lineTo(to.x,to.y)
    g.stroke()
   }
  }
 }
 g.globalAlpha=1
 layers.forEach((values,i)=>{
  const radius=Math.min(16,(h-105)/values.length*.42)
  coords[i].forEach(({x,y},j)=>{
   const focus=selected?.layer===i-1&&selected.unit===j
   const kind=i?cortex.gene(c.deep,i-1,j)&7:0
   shape(g,x,y,radius,kind)
   g.fillStyle=focus&&muted?'#e7b294':'#f7f6ef';g.fill()
   g.lineWidth=focus?4:1.8;g.strokeStyle=focus?'#122c2a':'#92ada3';g.stroke()
   shape(g,x,y,(radius-2)*Math.sqrt(Math.min(1,Math.abs(values[j]))),kind)
   g.fillStyle=values[j]<0?negative:positive;g.fill()
  })
  g.fillStyle='#193e36';g.textAlign='center';g.font='22px monospace'
  g.fillText(values.length,coords[i][0].x,26)
  g.font='23px Arial';g.fillText(names[i],coords[i][0].x,h-18,dx-6)
 })
 canvas.setAttribute('aria-label',names.map((n,i)=>n+' '+layers[i].length).join(', '))
 return coords
}

function brainType(c){return c.deep?'Deep':'v6'}
function setupScope(){
 const dialog=$('scope')
 let subject,origin,points,pick
 const number=v=>v.toFixed(2)
 function measure(c,lesion){
  const cue=Research.cue(c,lesion)
  const orbit=Trials.run(c.brain,Trials.modes.at(-1)[1],{deep:c.deep,moving:true,lesion})
  const food=trial(c.brain,null,c.deep,lesion)
  const cost=(c.build?.cost??0)*p.cost*100
  return [food+'/12',orbit.hits+'/12',cue.turns+'/12',percent(cue.contrast),cost.toFixed(2)]
 }
 function renderScope(){
  const muted=$('mute').checked
  const copy={...subject,lesion:muted?pick:null}
  const action=decide(p,copy)
  points=drawDeep($('circuit'),copy,action,pick,muted)
  responseCurve(copy.deep,pick)
  const state=action.deep.activity[pick.layer+1][pick.unit]
  $('unit').max=points[pick.layer+1].length
  $('unit').value=pick.unit+1
  $('region').value=pick.layer
  $('activation').textContent='Activity '+number(state)
  $('gate').textContent=pick.layer===1?'Update '+percent(action.deep.update[pick.unit])+' · Reset '+percent(action.deep.reset[pick.unit]):''
  const scores=muted?measure(subject,pick):subject.results
  const rows=['Food','Orbit','Delayed turn','Cue contrast','Extra energy / day']
  $('assays').innerHTML=rows.map((name,i)=>'<tr><th>'+name+'</th><td>'+origin.results[i]+'</td><td>'+subject.results[i]+'</td><td>'+scores[i]+'</td></tr>').join('')
  $('intervention').textContent=muted?'Muted':'Intact'
  const intact=decide(p,subject)
  const original=intact.base||[intact.turn,intact.thrust]
  const edited=action.base||[action.turn,action.thrust]
  $('outputChange').textContent='Proposed turn '+number(original[0])+' → '+number(edited[0])+' · thrust '+percent(original[1])+' → '+percent(edited[1])
  const head=subject.learned
  $('forecastPlot').hidden=!head?.steps
  if(head&&head.steps){
   const y=Plasticity.predict(head,action,action.turn,action.thrust)
   drawPredictions(action.inputs,y)
   const bar=v=>percent(Math.max(0,v))
   $('prediction').textContent='Next tick · food L / ahead / R '+y.slice(0,3).map(bar).join(' / ')+
    ' · feeding '+bar(y[13])+' · danger '+bar(y[14])+' · energy change '+number(y[12]*23)+
    ' · critic '+number(Plasticity.dot(head.critic,0,Plasticity.features(action)))
  }else $('prediction').textContent='The motion and sensor models need experience. Enable Forecast and run the pond.'
 }
 function open(picked={layer:1,unit:0}){
  if(!selected?.deep)return
  subject={...selected}
  const root=p.origins[subject.root]
  origin={...root,build:cortex.size(root.deep)}
  origin.results=measure(origin)
  subject.results=measure(subject)
  $('scopeTitle').textContent='Swimmer #'+subject.id+' · neural lab'
  $('lineage').textContent='Ancestor #'+origin.id+' · '+subject.build.units+' units · '+subject.build.edges+' links · '+subject.deep.edit
  $('region').innerHTML=layerNames(subject.deep).slice(1).map((name,i)=>'<option value="'+i+'">'+name+'</option>').join('')
  $('mute').checked=false
  pick=picked
  dialog.showModal()
  renderScope()
 }
 $('scopeOpen').onclick=()=>open()
 $('region').onchange=()=>{pick={layer:+$('region').value,unit:0};renderScope()}
 $('unit').onchange=()=>{
  pick.unit=Math.max(0,Math.min(+$('unit').max-1,Math.round(+$('unit').value)-1))
  renderScope()
 }
 $('mute').onchange=renderScope
 $('circuit').onclick=e=>{
  const canvas=e.currentTarget,box=canvas.getBoundingClientRect()
  const x=(e.clientX-box.left)*canvas.width/box.width
  const y=(e.clientY-box.top)*canvas.height/box.height
  let best=Infinity
  points.slice(1).forEach((col,layer)=>col.forEach((pt,unit)=>{
   const d=(pt.x-x)**2+(pt.y-y)**2
   if(d<best){best=d;pick={layer,unit}}
  }))
  renderScope()
 }
 return open
}

function drawShare(p,count){
 const hidden=p.architecture!=='mixed'
 $('brainHistory').hidden=hidden
 if(hidden||selected)return
 const data=p.history.filter(d=>d.t>=(p.brainStart||0)&&d.deep!=null&&d.n)
 data.push({t:p.t,n:p.cells.length,deep:count})
 const start=data[0].t
 const g=$('share').getContext('2d')
 const x=t=>660*(t-start)/Math.max(1000,p.t-start)
 g.clearRect(0,0,660,134)
 g.fillStyle='#147765'
 g.fillRect(0,10,x(p.t),110)
 g.fillStyle='#9166ac'
 g.beginPath()
 g.moveTo(0,10)
 for(const d of data)g.lineTo(x(d.t),10+110*d.deep/(d.n||1))
 g.lineTo(x(p.t),10)
 g.fill()
 g.strokeStyle='#ffffff88'
 g.setLineDash([7,7])
 g.beginPath();g.moveTo(0,65);g.lineTo(x(p.t),65);g.stroke()
 $('brainDays').textContent=Math.floor((p.t-start)/100)+' days'
 const ratio=count/(p.cells.length||1)
 $('v6Share').textContent='Classic '+(p.cells.length?percent(1-ratio):'—')
 $('v10Share').textContent='Deep '+(p.cells.length?percent(ratio):'—')
}

function drawPredictions(inputs,y){
 const canvas=$('sensorPlot'),g=canvas.getContext('2d')
 const names=['FL','F↑','FR','PL','PR','Hun','WL','W↑','WR','A','B','C']
 g.clearRect(0,0,760,196)
 g.font='22px monospace'
 g.textAlign='center'
 for(let i=0;i<12;i++){
  const x=36+62*i
  g.fillStyle='#e1e6da';g.fillRect(x-22,18,44,136)
  g.fillStyle=positive;g.fillRect(x-22,154,21,-136*inputs[i])
  g.fillStyle='#9166ac';g.fillRect(x+1,154,21,-136*Math.max(0,y[i]))
  g.fillStyle='#193e36';g.fillText(names[i],x,183)
 }
 canvas.setAttribute('aria-label',inputs.map((v,i)=>INPUTS[i]+' '+percent(v)+' to '+percent(Math.max(0,y[i]))).join(', '))
}
