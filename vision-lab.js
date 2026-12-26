'use strict'
// Compute a fresh preview in a copy after the worker has returned the sea.
// No snapshots, recordings or extra passes while the aquarium is running.
const VisionLab=(()=>{
 const fine=Spectral.grayBits===8
 const labels=['Turn','Thrust','Dive','Pitch','Roll','Jaw','Focus L','Focus R']
 const values=a=>[...a.neural113.motor,a.actuators.jaw,...a.neural113.lens.target]
 const fmt=x=>Math.abs(x)<1e-10?'0':(x>0?'+':'−')+Math.abs(x).toFixed(4)
 const title=j=>'LR'[j%2]+(1+(j>>1))
 const color=(v,scale)=>{
  const k=Math.sqrt(Math.abs(v)/scale)
  return (v<0?[255,162,72]:[92,253,223]).map(x=>Math.round(x*k))
 }
 function open(pool,fish){
  const copy=structuredClone(pool),c=copy.cells.find(f=>f.id===fish.id)
  if(!c)return
  const probe=mute=>decide(copy,c,undefined,undefined,undefined,mute)
  const u=c.plasticMind.unified,a=probe(),maps=EyeTrace.trace(u,a)
  const net=u.spatial.cortex,width=maps.length/2,span=net?8:32
  let j=maps.reduce((n,r,i)=>Math.abs(r.output)>Math.abs(maps[n].output)?i:n,0)
  const box=document.createElement('dialog')
  box.id='visionLab'
  box.setAttribute('aria-labelledby','labTitle')
  box.innerHTML='<div class="vlBar"><span>PAUSED &nbsp; / &nbsp; '+(c.hunter?'Hunter':'Grazer')+' #'+c.id+' &nbsp; · &nbsp; Tick '+copy.t+'</span><form method="dialog"><button>Back to eyes ×</button></form></div>'+
   '<h2 id="labTitle">'+(net?'The Visual Cortex':'Inside the visual encoder')+'</h2>'+
   '<p>A fresh preview from a copy of this fish. The live exposure can differ. Pick a neuron to see which patches shaped its output.</p>'+
   '<div class="vlGrid"><section><div class="vlRow"><b>01 &nbsp; Two views</b><select id="traceLayer" aria-label="Trace layer"><option value="weight">Contribution</option><option value="raw">Raw pixels</option><option value="light">Patch brightness</option>'+
   [0,1,2,3].map(i=>'<option value="'+i+'">Detail '+(i+1)+'</option>').join('')+'</select></div>'+
   '<div class="vlEyes">'+['Left','Right'].map((side,i)=>'<button data-eye="'+i+'"><canvas width="256" height="256" aria-label="'+side+' eye"></canvas><span></span></button>').join('')+'</div>'+
   '<div id="vlKey"></div><p id="vlPatch"></p>'+
   '<b>02 &nbsp; '+width+' outputs per eye</b><div id="vlNodes"></div>'+
   '<p id="vlRoute"></p></section>'+
   '<section><b>03 &nbsp; Follow one signal</b><div id="vlSum"></div>'+
   '<p>The weighted patches add up to a single input. The tanh curve limits the output to ±1.</p>'+
   '<div class="vlRow"><b>04 &nbsp; Replay</b><select id="vlMute" aria-label="Silence in copy"><option value="one">Mute selected</option><option value="pair">Mute pair</option><option value="side">Mute eye</option><option value="all">Mute all '+maps.length+'</option></select></div>'+
   '<p id="vlState" aria-live="polite"></p><table><thead><tr><th>Command</th><th>Original</th><th>Replay</th><th>Change</th></tr></thead><tbody></tbody></table>'+
   '<p>Only the copy receives this change. Commands are compared before movement. Focus uses world units.</p></section></div>'
  document.body.append(box)
  // A deep link opens two dialogs without a user gesture. Some browsers
  // group their close requests together. Keep the paused camera underneath.
  box.addEventListener('keydown',e=>{
   if(e.key==='Escape'){e.preventDefault();box.close()}
  })
  box.onclose=()=>{
   box.remove()
   if(!$('lensViewer').open&&selected)CameraView.expand()
   $('traceVision').focus()
  }
  const options=document.createElement('div'),url=new URL(location.href)
  url.searchParams.set('gray',fine?'4':'8')
  url.hash='vision-lab'
  options.className='vlBar vlOptions'
  options.innerHTML='<span>'+Spectral.grayBits+'-bit grayscale · '+(fine?'256':'16')+' levels · separate saves</span>'
  const link=document.createElement('a')
  link.textContent='Open '+(fine?'4':'8')+'-bit lab ↗'
  link.href=url.href
  link.target='_blank';link.rel='noopener'
  options.append(link)
  box.querySelector('.vlGrid').before(options)
  const scope=$('vlMute'),layer=$('traceLayer'),nodes=$('vlNodes')
  const settings=document.createElement('div')
  settings.className='vlBar vlControls'
  settings.innerHTML='<select aria-label="Visual pathway" id="vcMode"></select><select aria-label="Features per eye" id="vcWidth"></select><a id="vcGo">Open sea ↗</a><a href="https://github.com/ssullivan/colony/tree/main/experiments/cortex" target="_blank" rel="noopener">Swim study ↗</a>'
  options.after(settings)
  const model=$('vcMode'),count=$('vcWidth')
  VisualCortex.modes.forEach((v,i)=>model.add(new Option(['Direct · default','Convolution','+ Attention','Hybrid · direct + attention','Hybrid + sparse'][i],v)))
  for(const n of [12,24,48])count.add(new Option(n+' / eye',n))
  model.value=VisualCortex.mode;count.value=width
  function destination(){
   const dest=new URL(location.href)
   count.disabled=model.value==='direct'
   if(count.disabled)count.value=12
   for(const key of ['features','cortex','cones'])dest.searchParams.delete(key)
   if(!count.disabled){
    dest.searchParams.set('cortex',model.value)
    dest.searchParams.set('features',count.value)
   }
   dest.hash='vision-lab'
   const current=model.value===VisualCortex.mode&&+count.value===width
   if(current)$('vcGo').removeAttribute('href')
   else $('vcGo').href=dest.href
   $('vcGo').textContent=current?'Current sea':'Open separate sea ↗'
  }
  model.onchange=count.onchange=destination
  destination()
  if(net){
   for(const [key,label] of Object.entries({first:'First filters',second:'Second filters',attention:'Spatial attention',target:'Current tiles',forecast:'Predicted next tiles'})){
    if(key!=='attention'||net.mode!=='conv')layer.add(new Option(label,key))
   }
   if(net.mode!=='conv'){
    layer.value='attention'
    scope.add(new Option('Flat attention','salience'))
    scope.value='salience'
   }
   scope.add(new Option('Mute filters','read'))
   if(net.sparse)scope.add(new Option('Mute sparse','sparse'))
   if(['hybrid','sparse'].includes(net.mode))scope.add(new Option('Mute direct','path'))
   const desc=document.createElement('p')
   desc.id='vcInfo'
   desc.textContent=net.mode+' · '+net.steps+' visual updates'+(net.steps?' · Last mean absolute tile error '+net.error.toFixed(4):'')+
    (net.sparse?' · '+a.fields.map(f=>f.vc.mb.wins.length).join(' / ')+' active visual cells':'')
   settings.after(desc)
  }
  if(fine){
   layer.add(new Option('4-bit preview','coarse'))
   layer.add(new Option('Rounding error','loss'))
  }
  const report=document.createElement('details')
  report.innerHTML='<summary>What survived compression? &nbsp; · &nbsp; 24 practice seas</summary>'+
   '<p>An independent reader guessed which object appeared in each scene. Four choices give a 25% chance score. The fish saw the same scenes at both precisions.</p>'+
   '<table><thead><tr><th>Reader input</th><th>4-bit</th><th>8-bit</th></tr></thead><tbody>'+
   [['Patches',53.94,54.05],['Sparse winners',59.64,59.33],['Direct outputs',51.82,51.92],['Combined outputs',51.24,51.11]].map(([name,x,y])=>
   '<tr><th>'+name+'</th>'+[x,y].map(v=>'<td><span style="--score:'+v+'%">'+v.toFixed(1)+'%</span></td>').join('')+'</tr>').join('')+
   '</tbody></table><p>The experimental sparse layer preserved useful distinctions. Its advantage disappeared at the twelve outputs. These are decoding scores. In the swimming trials, both the current and combined paths kept 191 of 192 founders alive.</p>'+
   '<a href="https://github.com/ssullivan/colony/blob/main/experiments/eye/README.md" target="_blank" rel="noopener">Methods and full results ↗</a>'
  const study=document.createElement('p')
  study.textContent='Across 24 practice seas, attention alone led to 81 food approaches and 75 shell approaches. Direct vision gave 67 of each. No pathway clearly improved food approaches.'
  box.append(study,report)
  for(const side of [0,1])for(let i=0;i<width;i++){
   const id=2*i+side,b=document.createElement('button')
   b.dataset.neuron=id
   b.title=title(id)+' · '+fmt(a.images[id])
   b.innerHTML='<span>'+title(id)+'</span><i></i>'
   b.querySelector('i').style.cssText='width:'+100*Math.abs(a.images[id])+'%;background:'+(a.images[id]>=0?'#68ecd0':'#ffb469')
   b.onclick=()=>{j=id;render()}
   nodes.append(b)
  }
  const eyes=Array.from(box.querySelectorAll('[data-eye]'))
  function patch(side,index){
   const term=maps[2*(j>>1)+side].terms[index]
   const gain=net&&layer.value==='attention'?a.fields[side].vc.gain[index]:null
   $('vlPatch').textContent=title(2*(j>>1)+side)+' · Patch '+(1+index%span)+', '+(1+Math.floor(index/span))+
    (gain==null?'':' · Gain ×'+gain.toFixed(2))+' · Contribution '+fmt(term)
  }
  eyes.forEach((b,side)=>{
   b.onclick=()=>{j=2*(j>>1)+side;render()}
   b.firstChild.onpointermove=e=>{
    const rect=e.target.getBoundingClientRect()
    const x=Math.floor((e.clientX-rect.left)*span/rect.width),y=Math.floor((e.clientY-rect.top)*span/rect.height)
    if(x>=0&&y>=0&&x<span&&y<span)patch(side,span*y+x)
   }
  })
  function paint(){
   const mode=layer.value,size=['raw','coarse','loss'].includes(mode)?256:({weight:span,first:16,second:8,attention:8,target:4,forecast:4}[mode]||32)
   const data=eyes.map((_,side)=>{
    const bytes=side?a.eyes.right:a.eyes.left
    const f=a.fields[side]
    if(mode==='attention')return f.vc.gain.map(v=>v-1)
    if(mode==='first'||mode==='second'){
     const v=f.vc[mode]
     return Float64Array.from({length:size*size},(_,k)=>Math.hypot(...v.subarray(4*k,4*k+4)))
    }
    if(mode==='target')return VisualCortex.target(f).map(x=>255*x)
    if(mode==='forecast'){
     const x=Array.from({length:width},(_,i)=>a.images[2*i+side]).concat(a.neural113.motor,1)
     return Float64Array.from({length:16},(_,i)=>255*x.reduce((v,q,k)=>v+q*net.predict[i*x.length+k],0))
    }
    if(mode==='weight')return maps[2*(j>>1)+side].terms
    if(mode==='coarse')return Uint8Array.from(bytes,v=>17*Math.round(v/17))
    if(mode==='loss')return Uint8Array.from(bytes,v=>Math.round(255*Math.abs(v-17*Math.round(v/17))/8))
    if(mode==='raw')return fine?bytes:Uint8Array.from({length:65536},(_,n)=>17*((bytes[n>>1]>>((1-n%2)*4))&15))
    const sums=Retina.graySums(bytes),detail=a.fields[side].detail
    let k=0
    return Float64Array.from(sums,s=>mode==='light'?s*(fine?1:17)/64:s?detail[4*(k++)+Number(mode)]:0)
   })
   const signed=size!==256&&size!==4&&mode!=='light'
   let max=0
   if(signed)for(const d of data)for(const x of d)max=Math.max(max,Math.abs(x))
   $('vlKey').textContent=mode==='attention'?'8 × 8 gain · teal above average, amber below · largest deviation '+max.toFixed(3):
    size===4?'4 × 4 brightness tiles · fixed scale 0 to 1 · forecasts clipped for display':
    mode==='first'||mode==='second'?size+' × '+size+' · strength across four filters · peak '+max.toPrecision(3):
    mode==='loss'?'Absolute rounding error · black = 0, white = 8 of 255. Display only.':
    mode==='coarse'?'Same exposure rounded to 16 shades. The brain still receives 256 levels.':
    !signed?'Black to white · same scale for both eyes':max?
    'Teal adds · amber subtracts · relative scale ±'+max.toPrecision(3):'No response in either eye. Try another neuron or fish.'
   eyes.forEach((b,side)=>{
    const canvas=b.firstChild
    canvas.width=canvas.height=size
    const ctx=canvas.getContext('2d'),d=ctx.createImageData(size,size)
    data[side].forEach((v,i)=>{
     const rgb=signed?color(v,max||1):[v,v,v]
     d.data.set(rgb,i*4);d.data[i*4+3]=255
    })
    ctx.putImageData(d,0,0)
    b.setAttribute('aria-pressed',j%2===side)
    const id=2*(j>>1)+side
    b.lastChild.textContent=title(id)+'  '+fmt(a.images[id])
   })
  }
  function replay(){
   const mute=maps.map((_,i)=>i).filter(i=>scope.value==='one'?i===j:scope.value==='pair'?(i>>1)===(j>>1):scope.value==='side'?i%2===j%2:true)
   const baseline=values(a)
   let other
   if(['read','path','sparse','salience'].includes(scope.value)){
    const w=net[scope.value],saved=w.slice()
    try{w.fill(0);other=probe()}finally{for(let i=0;i<w.length;i++)w[i]=saved[i]}
   }else other=probe(mute)
   const state=q=>(q.rest?'Asleep':'Awake')+' · '+q.neural113.record.rounds.length+(q.neural113.record.rounds.length===1?' pass':' passes')
   $('vlState').textContent=state(a)+' → '+state(other)
   box.querySelector('tbody').innerHTML=values(other).map((x,i)=>{
    const change=x-baseline[i]
    return '<tr><th>'+labels[i]+'</th><td>'+baseline[i].toFixed(3)+'</td><td>'+x.toFixed(3)+'</td><td class="'+(change<0?'vlNeg':'vlPos')+'">'+fmt(change)+'</td></tr>'
   }).join('')
  }
  function render(){
   for(const n of nodes.children)n.setAttribute('aria-pressed',Number(n.dataset.neuron)===j)
   const r=maps[j],peak=r.terms.reduce((best,v,i)=>Math.abs(v)>Math.abs(r.terms[best])?i:best,0)
   $('vlSum').innerHTML='<strong>'+title(j)+'</strong><span>Sum<br>'+fmt(r.sum)+'</span>→<span>Output<br>'+fmt(r.output)+'</span>'
   if(net)$('vlSum').nextElementSibling.textContent='Filters '+fmt(r.conv)+' · Direct '+fmt(r.direct)+' · Sparse '+fmt(r.sparse)+'. Contributions show the filter path before tanh.'
   $('vlRoute').textContent=(j>=24?'This extra output reaches the workspace.':'This output reaches the workspace and recurrent pathways.')+(j<6?' This one also enters the core observation.':'')+(j<4?' It is a direct prediction target.':'')
   paint();patch(j%2,peak);replay()
  }
  layer.onchange=render
  scope.onchange=replay
  render()
  box.showModal()
 }
 return {open}
})()
