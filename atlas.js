'use strict'

// Shared silhouettes for the live network, the lab and the population key.
function shape(g,x,y,r,kind){
 g.beginPath()
 if(kind===0){g.arc(x,y,r,0,TAU);return}
 const corners=[0,3,5,4,8,6,4,12][kind]
 for(let i=0;i<corners;i++){
  const angle=TAU*i/corners-Math.PI/2+(kind===6?Math.PI/4:kind===7?Math.PI/12:0)
  const radius=kind===4&&i%2 ? .48*r : kind===7&&i%3===1 ? .41*r : r
  g.lineTo(x+radius*Math.cos(angle),y+radius*Math.sin(angle))
 }
 g.closePath()
}

function responseCurve(brain,{layer,unit}){
 const code=cortex.gene(brain,layer,unit)
 const kind=code&7,gain=(code>>3)/20
 const bias=brain.layers[layer][unit+(layer===1?32:0)][0]/48
 const motor=layer===brain.layers.length-1
 $('functionName').textContent=cortex.types[kind]+(layer===1?' · Memory proposal':'')
 $('functionDetails').textContent='Gain '+gain.toFixed(2)+' · Bias '+bias.toFixed(2)
 const canvas=$('transfer'),g=canvas.getContext('2d')
 g.clearRect(0,0,360,128)
 g.strokeStyle='#acbbb0';g.lineWidth=1.5
 g.beginPath();g.moveTo(0,64);g.lineTo(360,64);g.moveTo(180,0);g.lineTo(180,128);g.stroke()
 g.strokeStyle='#157664';g.lineWidth=4
 g.beginPath()
 const scale=!motor&&[1,2,6].includes(kind)?19:52
 for(let x=0;x<=360;x++){
  const v=cortex.activate(code,(x-180)/45+bias,motor)
  g.lineTo(x,64-scale*v)
 }
 g.stroke()
 canvas.setAttribute('aria-label',cortex.types[kind]+' response for inputs from −4 to 4, gain '+gain+', bias '+bias.toFixed(2))
}

function setupAtlas(openScope){
 const dialog=$('atlas'),key=$('curves')
 const labels={all:'All deep brains',hunter:'Hunters',grazer:'Grazers',cave:'Cave',open:'Open water'}
 const colors=['#16745e','#975495']
 const share=(group,j)=>group.counts[j]/group.counts.reduce((a,b)=>a+b,0)
 let active=0,live
 function example(){
  for(const c of p.cells)if(c.deep){
   for(let layer=0;layer<c.deep.layers.length;layer++){
    for(let unit=0;unit<cortex.width(c.deep,layer);unit++){
     if((cortex.gene(c.deep,layer,unit)&7)===active)return {c,layer,unit}
    }
   }
  }
 }
 $('exampleUnit').onclick=()=>{
  const {c,layer,unit}=example()
  dialog.close()
  select(c)
  openScope({layer,unit})
 }
 cortex.types.forEach((type,j)=>{
  const button=document.createElement('button')
  button.innerHTML='<canvas width="44" height="44"></canvas>'+type+'<b></b>'
  const g=button.firstChild.getContext('2d')
  shape(g,22,22,20,j)
  g.fillStyle=colors[0];g.fill()
  button.onclick=()=>{active=j;paint()}
  key.append(button)
 })
 function paint(){
  const groups=$('split').value.split(',')
  const history=Object.entries(p.cohorts||{})
  const total=live.all
  $('exampleUnit').disabled=!example()
  $('exampleUnit').textContent=$('exampleUnit').disabled?'No living example':'Inspect '+cortex.types[active]+' ↗'
  const fmt=v=>(100*v).toFixed(1)+'%'
  Array.from(key.children).forEach((button,j)=>{
   button.setAttribute('aria-pressed',active===j)
   button.lastChild.textContent=total?fmt(share(total,j)):'—'
  })
  $('atlasCount').textContent=total?total.n+' living deep brains · '+total.counts.reduce((a,b)=>a+b,0)+' neurons':'No living deep brains'
  $('atlasTitle').textContent=cortex.types[active]+' across generations'
  const samples=groups.map(k=>history.filter(([,d])=>d[k]).map(([gen,d])=>({x:+gen,y:share(d[k],active)})))
  const g=$('distribution').getContext('2d')
  const peak=Math.max(.01,Math.ceil(Math.max(0,...samples.flat().map(v=>v.y))*100)/100)
  const first=+(history[0]?.[0]||0)
  const last=+(history.at(-1)?.[0]||0)
  const X=x=>110+1000*(x-first)/Math.max(1,last-first),Y=y=>274-236*y/peak
  g.clearRect(0,0,1160,334)
  g.font='22px monospace';g.textAlign='right'
  for(let i=0;i<=4;i++){
   const v=i*peak/4
   g.fillStyle='#476155';g.fillText(fmt(v),96,Y(v)+7)
   g.strokeStyle='#c9d6c7';g.lineWidth=1.5;g.beginPath();g.moveTo(110,Y(v));g.lineTo(1110,Y(v));g.stroke()
  }
  g.textAlign='center'
  for(let gen=first;gen<=last;gen+=Math.max(1,Math.ceil((last-first)/10)))g.fillText(gen,X(gen),314)
  $('series').replaceChildren()
  groups.forEach((k,i)=>{
   const list=samples[i]
   g.lineWidth=4;g.strokeStyle=g.fillStyle=colors[i]
   g.beginPath()
   list.forEach(({x,y},j)=>{
    if(!j||list[j-1].x!==x-1)g.moveTo(X(x),Y(y))
    else g.lineTo(X(x),Y(y))
   })
   g.stroke()
   for(const {x,y} of list){g.beginPath();g.arc(X(x),Y(y),6,0,TAU);g.fill()}
   const item=document.createElement('span')
   item.style.color=colors[i]
   const n=history.reduce((s,[,d])=>s+(d[k]?.n||0),0)
   item.textContent=labels[k]+' · '+n+' recorded · '+(live[k]?fmt(share(live[k],active))+' now':'none living')
   $('series').append(item)
  })
  $('noBirths').hidden=samples.some(list=>list.length>0)
 }
 $('split').onchange=paint
 $('openAtlas').onclick=()=>{
  live={}
  for(const c of p.cells)if(c.deep){
   neurons.add(live,'all',c.deep)
   neurons.add(live,p.predation&&c.hunter?'hunter':'grazer',c.deep)
   neurons.add(live,sheltered(c)?'cave':'open',c.deep)
  }
  paint()
  dialog.showModal()
 }
}
