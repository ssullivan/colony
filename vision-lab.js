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
  let j=maps.reduce((n,r,i)=>Math.abs(r.output)>Math.abs(maps[n].output)?i:n,0)
  const box=document.createElement('dialog')
  box.id='visionLab'
  box.setAttribute('aria-labelledby','labTitle')
  box.innerHTML='<div class="vlBar"><span>PAUSED &nbsp; / &nbsp; '+(c.hunter?'Hunter':'Grazer')+' #'+c.id+' &nbsp; · &nbsp; Tick '+copy.t+'</span><form method="dialog"><button>Back to eyes ×</button></form></div>'+
   '<h2 id="labTitle">Inside the visual encoder</h2>'+
   '<p>A fresh preview from a copy of this fish. The live exposure can differ. Pick a neuron to see which patches shaped its output.</p>'+
   '<div class="vlGrid"><section><div class="vlRow"><b>01 &nbsp; Two views</b><select id="traceLayer" aria-label="Trace layer"><option value="weight">Contribution</option><option value="raw">Raw pixels</option><option value="light">Patch brightness</option>'+
   [0,1,2,3].map(i=>'<option value="'+i+'">Detail '+(i+1)+'</option>').join('')+'</select></div>'+
   '<div class="vlEyes">'+['Left','Right'].map((side,i)=>'<button data-eye="'+i+'"><canvas width="256" height="256" aria-label="'+side+' eye"></canvas><span></span></button>').join('')+'</div>'+
   '<div id="vlKey"></div><p id="vlPatch"></p>'+
   '<b>02 &nbsp; Twelve outputs per eye</b><div id="vlNodes"></div>'+
   '<p id="vlRoute"></p></section>'+
   '<section><b>03 &nbsp; Follow one signal</b><div id="vlSum"></div>'+
   '<p>The weighted patches add up to a single input. The tanh curve limits the output to ±1.</p>'+
   '<div class="vlRow"><b>04 &nbsp; Replay</b><select id="vlMute" aria-label="Silence in copy"><option value="one">Mute selected</option><option value="pair">Mute pair</option><option value="side">Mute eye</option><option value="all">Mute all 24</option></select></div>'+
   '<p id="vlState" aria-live="polite"></p><table><thead><tr><th>Command</th><th>Original</th><th>Muted</th><th>Change</th></tr></thead><tbody></tbody></table>'+
   '<p>The copy reconsiders the same scene with those outputs set to zero. Commands are compared before movement. Focus uses world units.</p></section></div>'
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
  box.append(report)
  for(const side of [0,1])for(let i=0;i<12;i++){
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
   $('vlPatch').textContent=title(2*(j>>1)+side)+' · Patch '+(1+index%32)+', '+(1+(index>>5))+' · Contribution '+fmt(term)
  }
  eyes.forEach((b,side)=>{
   b.onclick=()=>{j=2*(j>>1)+side;render()}
   b.firstChild.onpointermove=e=>{
    const rect=e.target.getBoundingClientRect()
    const x=Math.floor((e.clientX-rect.left)*32/rect.width),y=Math.floor((e.clientY-rect.top)*32/rect.height)
    if(x>=0&&y>=0&&x<32&&y<32)patch(side,32*y+x)
   }
  })
  function paint(){
   const mode=layer.value,size=['raw','coarse','loss'].includes(mode)?256:32
   const data=eyes.map((_,side)=>{
    const bytes=side?a.eyes.right:a.eyes.left
    if(mode==='weight')return maps[2*(j>>1)+side].terms
    if(mode==='coarse')return Uint8Array.from(bytes,v=>17*Math.round(v/17))
    if(mode==='loss')return Uint8Array.from(bytes,v=>Math.round(255*Math.abs(v-17*Math.round(v/17))/8))
    if(mode==='raw')return fine?bytes:Uint8Array.from({length:65536},(_,n)=>17*((bytes[n>>1]>>((1-n%2)*4))&15))
    const sums=Retina.graySums(bytes),detail=a.fields[side].detail
    let k=0
    return Float64Array.from(sums,s=>mode==='light'?s*(fine?1:17)/64:s?detail[4*(k++)+Number(mode)]:0)
   })
   const signed=size===32&&mode!=='light'
   let max=0
   if(signed)for(const d of data)for(const x of d)max=Math.max(max,Math.abs(x))
   $('vlKey').textContent=mode==='loss'?'Absolute rounding error · black = 0, white = 8 of 255. Display only.':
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
   const other=probe(mute),baseline=values(a)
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
   $('vlRoute').textContent='All outputs reach the workspace and recurrent pathways.'+(j<6?' This one also enters the core observation.':'')+(j<4?' It is a direct prediction target.':'')
   paint();patch(j%2,peak);replay()
  }
  layer.onchange=paint
  scope.onchange=replay
  render()
  box.showModal()
 }
 return {open}
})()
