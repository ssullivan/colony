'use strict'

// The raw view unpacks the committed exposure. The optional patch views
// display the inputs and responses of that stroke, without a new decision.
const CameraView=(()=>{
 const cache=new WeakMap()
 let latest
 function panels(){
  return '<div class="retinas">'+['Left','Right'].map(side=>
   '<figure><figcaption>'+side+' eye <span></span></figcaption>'+
   '<canvas width="256" height="256" aria-label="'+side+' eye camera"></canvas>'+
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
 const fine=Spectral.grayBits===8
 const tones=Uint32Array.from({length:fine?256:16},(_,i)=>0xff000000+0x010101*i*(fine?1:17))
 function grayView(bytes,image,mode,detail,gains){
  if(mode==='attention'&&gains){
   // Composite on the same committed frame. Keep both eyes and all
   // strokes on a fixed scale. Unit gain leaves each pixel untouched.
   grayView(bytes,image,'pixels')
   for(let i=0;i<64;i++){
    const diff=gains[i]-1,alpha=.66*Math.tanh(2*Math.abs(diff))
    const rgb=diff<0?[255,162,72]:[92,253,223]
    for(let y=0;y<32;y++){
     const row=4*((i>>3)*8192+y*256+(i&7)*32)
     for(let j=row;j<row+128;j+=4){
      const base=image.data[j]*(1-alpha)
      for(let k=0;k<3;k++)image.data[j+k]=base+rgb[k]*alpha
     }
    }
   }
   return 'Peak ×'+Math.max(...gains).toFixed(2)
  }
  if(mode==='attention')mode='pixels'
  const pixels=new Uint32Array(image.data.buffer)
  if(mode==='pixels'){
   if(fine){
    const seen=new Uint8Array(256)
    let levels=0
    for(let j=0;j<65536;j++){
     const v=bytes[j]
     pixels[j]=tones[v]
     if(!seen[v]){levels++;seen[v]=1}
    }
    return levels+' / 256 shades'
   }
   let mask=0
   for(let j=0;j<bytes.length;j++){
    const a=bytes[j]>>4,b=bytes[j]&15
    pixels[2*j]=tones[a];pixels[2*j+1]=tones[b]
    mask|=(1<<a)|(1<<b)
   }
   let levels=0
   while(mask){levels++;mask&=mask-1}
   return levels+' / 16 shades'
  }
  const sums=Retina.graySums(bytes)
  let n=0
  for(let j=0;j<1024;j++){
   const sum=sums[j]
   if(mode==='mean')pixels[j]=0xff000000+0x010101*Math.round(sum*(fine?1:17)/64)
   else{
    const v=sum?detail[n*4+Number(mode)]:0
    const intensity=Math.tanh(90*Math.abs(v))
    const tint=v>=0?[85,239,222]:[255,170,79]
    for(let k=0;k<3;k++)image.data[j*4+k]=tint[k]*intensity
    image.data[j*4+3]=255
   }
   if(sum)n++
  }
  return n+' lit patches'
 }
 function paint(box,f){
  const mode=box.querySelector('#eyeLayer')?.value||'pixels'
  const size=mode==='pixels'||mode==='attention'?256:32
  box.querySelectorAll('figure').forEach((figure,i)=>{
   const canvas=figure.querySelector('canvas')
   let image=cache.get(canvas)
   const ctx=canvas.getContext('2d',{alpha:false})
   if(!image||image.width!==size){
    canvas.width=canvas.height=size
    image=ctx.createImageData(size,size)
    cache.set(canvas,image)
   }
   const bytes=i?f.right:f.left
   const label=f.cones?colorView(figure,f,i,bytes,image).toLocaleString('en-US')+' lit':
    grayView(bytes,image,mode,f.detail?.[i],f.gains?.[i])
   ctx.putImageData(image,0,0)
   figure.querySelector('span').textContent=label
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
  const f=committed||{...a.eyes,detail:a.eyes.cones?null:a.fields.map(b=>b.detail),
   gains:a.fields[0]?.vc?a.fields.map(b=>b.vc.gain):null,command:a.neural113.lens.target,preview:true}
  latest={...f,id:c.id,source:committed}
  if($('lensViewer').open){paint($('lensViewer'),latest);state()}
  else paint(pane,latest)
 }
 function start(){
  const dialog=document.createElement('dialog')
  dialog.id='lensViewer'
  dialog.setAttribute('aria-labelledby','throughEyes')
  dialog.innerHTML='<header><span id="eyeState"></span><span class="eyeTick"></span><form method="dialog"><button aria-label="Close camera viewer">Close ×</button></form></header>'+
   '<h2 id="throughEyes">Through the eyes</h2><p>256 × 256 · '+Spectral.grayBits+' bits per pixel · Focus distance → target</p>'+
   panels()+'<nav><button id="holdEyes"></button><button id="switchEyes">Next fish →</button>'+
   '<button id="saveEyes">Save eyes ↓</button><a href="brain.html#vision" target="_blank" rel="noopener">Vision guide ↗</a></nav>'+
   '<small>Both eyes use the same brightness scale. Open or dim water can leave an eye black. Save eyes always exports the raw pair. A preview precedes the first available stroke.</small>'
  if(Spectral.enabled){
   dialog.querySelector('h2').textContent='Evolving color vision'
   dialog.querySelector('h2 + p').textContent='256 × 256 per band · Focus distance → target'
   dialog.querySelector('small').textContent='False color combines active bands using their inherited peak hues. Select one band to see its exact black-and-white response. These are sensor readings. Their interpretation is learned.'
   dialog.querySelector('#saveEyes').textContent='Save planes ↓'
   dialog.querySelector('nav a').href='COLOR-VISION.md'
  }else{
   dialog.classList.add('grayEyes')
   const trace=document.createElement('button')
   trace.id='traceVision'
   trace.textContent='Vision lab ↗'
   trace.onclick=()=>{
    trace.disabled=true
    live97.after(()=>{
     trace.disabled=false
     if(!selected||!dialog.open)return
     if(!paused)$('play').click()
     state()
     VisionLab.open(p,selected)
    })
   }
   dialog.querySelector('nav a').before(trace)
   const tools=document.createElement('div')
   tools.className='eyeTools'
   tools.innerHTML='<select id="eyeLayer" aria-label="Visual processing stage">'+
    '<option value="pixels">Raw pixels</option><option value="mean">Patch brightness</option>'+
    [0,1,2,3].map(i=>'<option value="'+i+'">Detail filter '+(i+1)+'</option>').join('')+
    '</select><div id="eyeScale"><span>0</span>'+
    Array.from({length:16},(_,k)=>'<i style="background:rgb('+[k*17,k*17,k*17].join(',')+')"></i>').join('')+
    '<span>15</span></div><span id="eyeExplanation" hidden></span>'
   if(fine)tools.querySelector('#eyeScale').innerHTML='<span>0</span><i style="width:110px;background:linear-gradient(to right,black,white)"></i><span>255</span>'
   dialog.querySelector('.retinas').before(tools)
   const selector=tools.querySelector('select')
   if(['hybrid','attention','sparse'].includes(VisualCortex.mode))selector.add(new Option('Live attention','attention'))
   selector.onchange=()=>{
    const mode=selector.value,raw=mode==='pixels'
    $('eyeScale').hidden=!raw
    $('eyeExplanation').hidden=raw
    $('eyeExplanation').textContent=mode==='attention'?'8 × 8 on raw pixels · teal boosts, amber reduces · peak gain per eye':
     mode==='mean'?'32 × 32 · Average light in each 8 × 8 patch':
     '32 × 32 · Teal is positive, amber is negative. Black is neutral.'
    paint(dialog,latest)
   }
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
   a.download=PondStorage.format+'-'+f.id+'-'+(f.preview?'preview':f.t)+(f.cones?'.json':'.bin')
   a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
 }
 return {inspect,start,expand}
})()
