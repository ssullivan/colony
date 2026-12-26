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
   for(let j=0;j<bytes.length;j++){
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
  paint(pane,latest)
  if($('lensViewer').open){paint($('lensViewer'),latest);state()}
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
  document.body.append(dialog)
  dialog.onclose=()=>render()
  $('holdEyes').onclick=()=>{$('play').click();state()}
  $('switchEyes').onclick=()=>browse(1)
  $('saveEyes').onclick=()=>{
   const f=latest,a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([f.left,f.right],{type:'application/octet-stream'}))
   a.download='stereo-b1-256-v1-'+f.id+'-'+(f.preview?'preview':f.t)+'.bin'
   a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
 }
 return {inspect,start,expand}
})()
