'use strict'

// These canvases unpack the bits submitted to the visual encoder. No scene
// rendering, tone mapping, depth cues or object annotations happen here.
const CameraView=(()=>{
 const cache=new WeakMap()
 let latest
 function panels(){
  return '<div class="retinas">'+['Left','Right'].map(side=>
   '<figure><figcaption>'+side+' eye <span></span></figcaption>'+
   '<canvas width="256" height="256" aria-label="'+side+' eye, binary camera"></canvas>'+
   '<p></p></figure>').join('')+'</div>'
 }
 function colorView(figure,f,side,bytes,image){
  const channels=f.cones[side]
  let select=figure.querySelector('select')
  if(!select){
   select=document.createElement('select')
   select.setAttribute('aria-label',side?'Right receptor':'Left receptor')
   select.style.cssText='width:100%;font:inherit;background:#103c46;color:#dcfbf8;padding:5px;border:1px solid #4e777d;border-radius:6px'
   select.onchange=()=>paint(figure.closest('#eyes117,#lensViewer'),latest)
   figure.append(select)
  }
  if(select.dataset.fish!==String(f.id)){
   select.dataset.fish=f.id
   select.replaceChildren(new Option('False color · '+channels.length+' bands','all'))
   channels.forEach((c,j)=>select.add(new Option('Band '+(j+1)+' · '+Math.round(c.peak)+' nm',j)))
  }
  const all=select.value==='all'
  const palette=channels.map(c=>{
   const w=Spectral.weights(c)
   return w.map(x=>Math.round(220*Math.sqrt(x)))
  })
  // The legend uses peak hues to display each active photoreceptor.
  // Selecting a single plane displays its exact binary signal.
  const colors=Array.from({length:1<<channels.length},(_,mask)=>{
   const rgb=[0,0,0]
   for(let i=0;i<channels.length;i++)if(mask&(1<<i))
    for(let j=0;j<3;j++)rgb[j]+=palette[i][j]
   return rgb
  })
  let n=0
  for(let j=0;j<65536;j++){
   let mask=0
   for(let k=0;k<channels.length;k++)
    if(bytes[k*8192+(j>>3)]&(128>>(j&7)))mask|=1<<k
   if(!all)mask&=1<<Number(select.value)
   if(mask)n++
   for(let k=0;k<3;k++)image.data[j*4+k]=all?colors[mask][k]:mask?255:0
   image.data[j*4+3]=255
  }
  select.title=channels.map(c=>Math.round(c.peak)+' nm, width '+Math.round(c.width)+', low-light gain '+c.gain.toFixed(2)).join(' / ')
  return n
 }
 function paint(box,f){
  box.querySelectorAll('figure').forEach((figure,i)=>{
   const canvas=figure.querySelector('canvas')
   let image=cache.get(canvas)
   const ctx=canvas.getContext('2d',{alpha:false})
   if(!image){
    image=ctx.createImageData(256,256)
    cache.set(canvas,image)
   }
   const bytes=i?f.right:f.left
   const pixels=new Uint32Array(image.data.buffer)
   let n=0
   if(f.cones)n=colorView(figure,f,i,bytes,image)
   else for(let j=0;j<bytes.length;j++){
    const byte=bytes[j]
    for(let k=0;k<8;k++){
     const on=byte>>(7-k)&1
     pixels[j*8+k]=on?0xffffffff:0
     n+=on
    }
   }
   ctx.putImageData(image,0,0)
   figure.querySelector('span').textContent=n.toLocaleString('en-US')+' lit'
   figure.querySelector('p').textContent=f.focus[i].toFixed(1)+' → '+f.command[i].toFixed(1)
  })
  box.querySelector('.eyeTick').textContent='#'+f.id+' · '+(f.preview?'Preview':('Stroke '+f.t))
 }
 function state(){
  $('holdEyes').textContent=paused?'Resume':'Pause'
  $('eyeState').textContent=paused?'Paused':'Live'
 }
 function expand(){
  if(!latest)return
  const dialog=$('lensViewer')
  state()
  paint(dialog,latest)
  dialog.showModal()
 }
 function inspect(c,a){
  const pane=$('eyes117')
  if(!pane)return
  pane.hidden=!c.plasticMind?.unified
  if(pane.hidden)return
  if(!pane.childNodes.length){
   pane.innerHTML='<header><strong>Through the eyes</strong><button type="button">Enlarge ↗</button></header>'+
    '<div class="eyeTick"></div>'+panels()+'<small>Focus → target in world units · 256 × 256 per eye</small>'
   pane.querySelector('button').onclick=expand
  }
  const committed=Retina.last(c.plasticMind)
  if(committed&&committed===latest?.source)return
  const f=committed||{...a.eyes,command:a.neural113.lens.target,preview:true}
  latest={...f,id:c.id,source:committed}
  if($('lensViewer').open){paint($('lensViewer'),latest);state()}
  else paint(pane,latest)
 }
 function start(){
  const dialog=document.createElement('dialog')
  dialog.id='lensViewer'
  dialog.setAttribute('aria-labelledby','throughEyes')
  dialog.innerHTML='<header><span id="eyeState"></span><span class="eyeTick"></span><form method="dialog"><button aria-label="Close camera viewer">Close ×</button></form></header>'+
   '<h2 id="throughEyes">Through the eyes</h2><p>256 × 256 · One bit per pixel · Focus distance → target</p>'+
   panels()+'<nav><button id="holdEyes"></button><button id="switchEyes">Next fish →</button>'+
   '<button id="saveEyes">Save bits ↓</button><a href="brain.html#vision" target="_blank" rel="noopener">Vision guide ↗</a></nav>'+
   '<small>White pixels reached the light threshold. Open or dim water can leave an eye entirely black. A preview shows the next exposure until the fish takes a stroke.</small>'
  if(Spectral.enabled){
   dialog.querySelector('h2').textContent='Evolving color vision'
   dialog.querySelector('h2 + p').textContent='256 × 256 per band · Focus distance → target'
   dialog.querySelector('small').textContent='False color combines active bands using their inherited peak hues. Select one band to see its exact black-and-white response. These are sensor readings. Their interpretation is learned.'
   dialog.querySelector('#saveEyes').textContent='Save planes ↓'
   dialog.querySelector('nav a').href='COLOR-VISION.md'
  }
  document.body.append(dialog)
  dialog.onclose=()=>{
   if(latest&&selected?.id===latest.id)paint($('eyes117'),latest)
   render()
  }
  $('holdEyes').onclick=()=>{
   const controls=['holdEyes','saveEyes','switchEyes'].map($)
   for(const control of controls)control.disabled=true
   $('eyeState').textContent='Finishing stroke…'
   live97.after(()=>{
    $('play').click();state()
    for(const control of controls)control.disabled=false
   })
  }
  $('switchEyes').onclick=()=>browse(1)
  $('saveEyes').onclick=()=>{
   const f=latest,a=document.createElement('a')
   const payload=f.cones?[JSON.stringify({format:'cones-256-v1',id:f.id,tick:f.t,focus:f.focus,command:f.command,cones:f.cones,
    left:btoa(String.fromCharCode(...f.left)),right:btoa(String.fromCharCode(...f.right))})]:[f.left,f.right]
   a.href=URL.createObjectURL(new Blob(payload,{type:f.cones?'application/json':'application/octet-stream'}))
   a.download=(f.cones?'cones-256-v1-':'stereo-b1-256-v1-')+f.id+'-'+(f.preview?'preview':f.t)+(f.cones?'.json':'.bin')
   a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
 }
 return {inspect,start,expand}
})()
