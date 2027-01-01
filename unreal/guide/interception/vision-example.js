// The support values come from cube_outline.outline on the original 256² stereo
// frames, before WebP compression or learned dilation correction.
const el = id => document.getElementById(id)
const raw = document.createElement('canvas')
raw.width = raw.height = 256
const source = raw.getContext('2d', {willReadFrequently:true})
const sheets = Array.from({length:3}, (_, i) => {
  const img = new Image()
  img.onload = () => draw()
  img.onerror = () => { el('notice').textContent = 'Camera sheet unavailable. Reload to retry.' }
  img.src = 'data/policy/cube-632482987-surface_inverse-'+i+'.webp'
  return img
})
let flat = false, animation = 0
const stop = cubeSupports.length
const max = Number(el('seek').max)
const widths = cubeSupports.map(pair => pair[0][0]+pair[0][16])

// Solve r_out = r_in (0.25 + 0.75 r_in²) for the square radial warp.
function camera(x,y) {
  const r = Math.max(Math.abs(x),Math.abs(y))/128
  let k = 1
  for(let i=0;i<8;i++) k -= (k*(.25+.75*k*k*r*r)-1)/(.25+2.25*k*k*r*r)
  return [128+x*k,128+y*k]
}
const lookup = new Uint32Array(256*256)
for (let i=0;i<lookup.length;i++) {
  const [x,y] = camera(i%256-127.5,Math.floor(i/256)-127.5)
  lookup[i] = Math.floor(y)*256+Math.floor(x)
}

// Intersect the 32 measured half-planes in rectilinear coordinates.
function envelope(supports) {
  let polygon = [[-128,-128],[128,-128],[128,128],[-128,128]]
  supports.forEach((d,i) => {
    const a = i*Math.PI/16
    const side = p => p[0]*Math.cos(a)+p[1]*Math.sin(a)-d
    const out = []
    polygon.forEach((p,j) => {
      const q = polygon[(j+1)%polygon.length], u = side(p), v = side(q)
      if (u<=0) out.push(p)
      if ((u>0)!==(v>0)) out.push(p.map((x,k)=>x+(q[k]-x)*u/(u-v)))
    })
    polygon = out
  })
  return polygon
}
function eye(id,index,tick) {
  const ctx = el(id).getContext('2d')
  ctx.setTransform(2,0,0,2,0,0)
  ctx.fillStyle = '#031117'
  ctx.fillRect(0,0,256,256)
  const image = sheets[Math.floor(tick/32)]
  if(tick>=stop || !image.naturalWidth) {
    ctx.fillStyle = '#ffca82'
    ctx.font = '15px system-ui'
    ctx.textAlign = 'center'
    ctx.fillText(tick>=stop?'Camera blanked':'Loading…',128,130)
    return
  }
  const tile = tick%32
  source.drawImage(image,(tile%4)*512+index*256,Math.floor(tile/4)*256,256,256,0,0,256,256)
  if(flat) {
    const input = new Uint32Array(source.getImageData(0,0,256,256).data.buffer)
    const frame = source.createImageData(256,256)
    const pixels = new Uint32Array(frame.data.buffer)
    for(let i=0;i<pixels.length;i++) pixels[i] = input[lookup[i]]
    source.putImageData(frame,0,0)
  }
  ctx.drawImage(raw,0,0)
  if(!el('edges').checked) return
  const path = envelope(cubeSupports[tick][index])
  ctx.beginPath()
  path.forEach((p,i)=>{
    const q = path[(i+1)%path.length]
    for(let k=0;k<16;k++) {
      const [x,y] = p.map((v,j)=>v+(q[j]-v)*k/16)
      ctx.lineTo(...(flat?[128+x,128+y]:camera(x,y)))
    }
  })
  ctx.closePath()
  ctx.lineWidth=2.3
  ctx.strokeStyle='#082f35'
  ctx.stroke()
  ctx.lineWidth=1.05
  ctx.strokeStyle='#75ead4'
  ctx.stroke()
}
function graph(tick) {
  const c = el('plot'), w = c.clientWidth
  c.width=w*2
  c.height=160
  const ctx=c.getContext('2d')
  ctx.scale(2,2)
  const x=i=>32+(w-36)*i/max, y=v=>59-(v-20)*1.65
  ctx.fillStyle='#ffca8220'
  ctx.fillRect(x(stop),0,w-x(stop),66)
  for(const v of [20,35,50]) {
    ctx.fillStyle='#b8d2d7'
    ctx.font='12px monospace'
    ctx.fillText(v,4,y(v)+4)
    ctx.fillStyle='#24505c'
    ctx.fillRect(30,y(v),w-30,1)
  }
  ctx.beginPath()
  widths.forEach((v,i)=>ctx.lineTo(x(i),y(v)))
  ctx.strokeStyle='#75ead4'
  ctx.lineWidth=2
  ctx.stroke()
  ctx.fillStyle='#ffca82'
  ctx.fillRect(x(tick)-1,0,2,66)
  if(tick<stop) {
    ctx.beginPath()
    ctx.arc(x(tick),y(widths[tick]),4,0,Math.PI*2)
    ctx.fill()
  }
  ctx.fillStyle='#b8d2d7'
  for(const seconds of [0,1,2,3,4]) ctx.fillText(seconds+'s',x(seconds*20)-7,79)
}
function draw() {
  const tick=Number(el('seek').value)
  eye('left',0,tick)
  eye('right',1,tick)
  graph(tick)
  el('time').textContent=(tick/20).toFixed(2)+' s'
  el('seek').setAttribute('aria-valuetext',el('time').textContent)
  el('value').textContent=tick<stop?widths[tick].toFixed(2)+' px':'No measurement'
}
function pause() {
  cancelAnimationFrame(animation)
  animation=0
  el('play').textContent='Play'
}
el('play').onclick=()=>{
  if(animation) return pause()
  const start=performance.now(), first=+el('seek').value%max
  function advance(now) {
    const next=Math.min(max,first+Math.floor((now-start)/50))
    if(next!==+el('seek').value) {
      el('seek').value=next
      draw()
    }
    if(next===max) pause()
    else animation=requestAnimationFrame(advance)
  }
  el('play').textContent='Pause'
  animation=requestAnimationFrame(advance)
}
el('edges').onchange=draw
el('seek').oninput=()=>{pause();draw()}
function selectTime(event) {
  const rect=el('plot').getBoundingClientRect()
  pause()
  el('seek').value=Math.round((event.clientX-rect.left-32)*max/(rect.width-36))
  draw()
}
el('plot').onpointerdown=event=>{
  el('plot').setPointerCapture(event.pointerId)
  selectTime(event)
}
el('plot').onpointermove=event=>{
  if(el('plot').hasPointerCapture(event.pointerId)) selectTime(event)
}
for(const button of document.querySelectorAll('[data-tick]')) button.onclick=()=>{
  pause()
  el('seek').value=button.dataset.tick
  draw()
}
for(const id of ['flat','warped']) el(id).onclick=()=>{
  flat=id==='flat'
  el('flat').setAttribute('aria-pressed',String(flat))
  el('warped').setAttribute('aria-pressed',String(!flat))
  draw()
}
window.addEventListener('resize',draw)
draw()
