// The browser only reads compacted observations and offline scoring data.
const lab = document.body.dataset.lab
const calibration = lab === 'calibration', translating = lab === 'translation'
const spin = lab === 'rotation' || calibration || translating, moving = lab === 'moving'
const $ = id => document.getElementById(id)
const cases = {
  translation: {ring:'Vertical ring · run 1', lift:'Vertical ring · run 2', slide:'Horizontal ring', rise:'Vertical sphere'},
  calibration: {tilt55:'+55° · 3 s', tilt70:'−70° · 6 s', tilt20:'+20° · 6 s', tilt37:'−37° · 3 s'},
  moving: {loop:'Looping sphere', accelerate:'Accelerating ring', zigzag:'Zigzag sphere', rectangle:'Rectangular ring path'},
  rotation: {direct:'Direct approach', wait:'Wait for the return', late:'Late arrival'},
  pulses: {minimum:'Minimum · 20 cm', medium:'Midpoint · 31.25 cm'},
}[lab]
const names = {H:spin?'Hybrid baseline':'Hybrid', R:'Rotation memory', W:'Contact planner', B:calibration?'Default · memory + planner':'Memory + planner', L:translating?'Moving-center planner':'Learned timing correction', V:'Learned boundary'}
const arms = translating ? ['L'] : calibration ? ['B','L'] : spin ? ['H','R','W','B'] : ['V','H']
const sea = '#75ead4', gold = '#ffca82', rose = '#ff9fc5', muted = '#b8d2d7', line = '#24505c'
const fmt = (v, unit='', precision=2) => v == null ? '—' : v.toFixed(precision)+unit
const sec = t => fmt(t,' s'), deg = t => fmt(t,'°',1)
const frameTime = n => n==null ? '—' : sec(n / 20)
const hit = r => spin ? r.marked : moving ? r.touched : r.timed
const targetSize = () => slug === 'minimum' ? 20 : 31.25
const labels = {short:'Short pursuit', cut:'Cut across', wait:'Wait planned', glide:'Glide', economy:'Reduced speed', approach:'Approach', launch:'Launch', reverse:'Reverse', brake:'Brake'}
let token = 0, slug, data, streams, index, generation = 0
let playing = false, raf, lastTime, carry
const cache = new Map()

function button(parent, label, fn, active) {
  const b = document.createElement('button')
  b.textContent = label
  b.onclick = fn
  if (active != null) b.setAttribute('aria-pressed',active)
  $(parent).append(b)
  return b
}
for(const [id,title] of Object.entries(cases)) {
  const b = button('cases', title, () => {location.hash = id}, false)
  b.dataset.case = id
}

async function readScene() {
  const id = location.hash.slice(1)
  slug = Object.hasOwn(cases,id) ? id : Object.keys(cases)[0]
  const version = ++generation
  pause()
  ++token
  data = null
  cache.clear()
  $('notice').textContent = 'Loading the recording…'
  $('viewer').hidden = true
  $('notice').hidden = false
  for(const b of $('cases').children) b.setAttribute('aria-pressed',b.dataset.case===slug)
  try {
    const group = await Promise.all(arms.map(async arm => {
      const r = await fetch('data/'+slug+'-'+arm+'.json')
      if (!r.ok) throw Error('Recording unavailable')
      return [arm, await r.json()]
    }))
    if (version !== generation) return
    streams = Object.fromEntries(group)
    $('choices').replaceChildren()
    for (const arm of arms) {
      const r = streams[arm].result
      const b = button('choices',names[arm],() => choose(arm,index),false)
      b.dataset.arm = arm
      b.disabled = translating
      const score = document.createElement('span')
      score.className = hit(r) ? 'good' : 'warm'
      score.textContent = !r.touched ? 'Timeout' : (hit(r)?'Hit':'Miss')+' at '+sec(r.first_s)
        +(spin?' · '+deg(r.error_deg):moving?'':' · '+fmt(r.touch_radius_cm,' cm'))
      b.append(score)
    }
    $('notice').hidden = true
    $('viewer').hidden = false
    choose(translating?'L':spin?'B':'H', {tilt55:45,tilt70:110,tilt20:85,tilt37:104,wait:75, direct:45, late:70, minimum:65, medium:65}[slug] ?? 40)
  } catch (e) {
    if (version !== generation) return
    $('notice').textContent = 'Could not load this swim. '
    button('notice','Try again',readScene)
    console.error(e)
  }
}
function choose(arm,n) {
  pause()
  data = streams[arm]
  cache.clear()
  const {frames,result,holds=[],schedule={}} = data
  for(const b of $('choices').children) b.setAttribute('aria-pressed',arm===b.dataset.arm)
  $('slider').max = frames.length
  const moments = [['Start',0]]
  if (moving) {
    if (slug==='loop') moments.push(['Compare aim',80])
    const coast = frames.findIndex(p=>p.glide)
    if (coast>=0) moments.push(['Glide',coast])
    moments.push(['Last second',frames.length-20])
  } else if (spin) {
    const first = frames.findIndex(p=>p.fix)
    if (first>=0) moments.push(['First fix',first])
    for(const w of holds) {
      moments.push(['Hold',w.start_s*20])
      if (w.far_s!=null && w.far_s!==w.start_s) moments.push(['Far side',w.far_s*20])
      if (w.back_s!=null) moments.push(['Near side',w.back_s*20])
      if (w.fix_s!=null) moments.push(['Seen again',w.fix_s*20])
    }
    if ((calibration || translating) && schedule.planned_contact_s!=null && schedule.planned_contact_s*20<frames.length)
      moments.push(['Expected touch',schedule.planned_contact_s*20])
    if (schedule.commit_s!=null) {
      moments.push(['Launch',schedule.commit_s*20])
      if (schedule.lead_s && !holds.length) moments.push(['Near side',(schedule.commit_s+schedule.lead_s)*20])
    }
  } else {
    const last = frames.findLastIndex(p=>Math.abs(p.pulse_cm-targetSize()) < .001)
    if (last>=0) moments.push(['Last size match',last])
    moments.push(['Last cycle',frames.length-48])
  }
  moments.push([result.touched?'First touch':'End',frames.length])
  $('events').replaceChildren()
  for(const [label,t] of moments.sort((a,b)=>a[1]-b[1])) {
    button('events',label+' · '+frameTime(t),()=>{pause();show(Math.round(t))})
  }
  $('meta').textContent = 'Case '+result.seed+' · '+cases[slug]+' · '+(moving?'Recorded telemetry':'Recorded stereo, compressed for display')+
    '. One step is 50 ms. The last observation stays on screen at contact. Switch controllers to compare elapsed time. Use the arrow keys to step through the swim.'
  show(n)
}

function show(n) {
  const {frames,result:r,schedule={}} = data
  index = Math.max(0,Math.min(frames.length,n))
  const i = Math.min(frames.length-1,index), p = frames[i]
  const end = index===frames.length
  $('slider').value = index
  $('slider').setAttribute('aria-valuetext',frameTime(index))
  $('time').textContent = frameTime(index)
  $('name').textContent = names[r.arm]
  $('phase').textContent = end ? (!r.touched?'Timeout':hit(r)?'Hit':'Miss')
    : p.escape?'Escape':p.glide?'Glide':p.wait?'Brake / hold':labels[p.phase]||p.phase
  const fields = [['Forward speed',fmt(p.speed,' m/s')],['Tail command',fmt(p.tail)],['Stopping travel',fmt(p.stop,' m')]]
  if (spin) fields.push(['Last fix',p.age==null?'—':sec(p.age)+' ago'],['Mark error',deg(p.error)],[translating && slug!=='rise'?'Sector angle':'Facing angle',deg(p.angle)])
  else if (moving) fields.push(['Range',fmt(p.range_m,' m')],['Target height',fmt(p.xyz[5],' m')],['Aim height',fmt(p.aim?.[2],' m')])
  else fields.push(['Estimated radius',fmt(p.radius==null?null:p.radius*100,' cm')],['Actual radius',fmt(p.pulse_cm,' cm')],['Requested',fmt(targetSize(),' cm')])
  fields.push(['Control time',fmt(p.control,' ms',1)],['Launch plan',frameTime(p.release)],['Contact plan',frameTime(p.deadline)])
  $('facts').replaceChildren(...fields.map(([label,value])=>{
    const item = document.createElement('div'), b = document.createElement('b')
    b.textContent = value
    item.append(label,b)
    return item
  }))
  if (moving) {
    paths(frames,i)
    $('sight').textContent = 'Measured tracks from Unreal. The cross shows the aim from onboard estimates. No camera frames were saved for these runs.'
    $('story').textContent = 'The forward axis starts at the fish. Height and rightward offset are measured from its starting pose. The two views use different scales.'
  } else {
    const caption = (spin?(p.fix?'Stereo fix':p.bearing!=null?'From memory':'No mark estimate')+' · ':'')+'Exposure '+frameTime(i)
    eyes(i,p,caption)
    $('story').textContent = spin ? (
      (schedule.planned_contact_s==null?'':'At launch, contact was expected at '+sec(schedule.planned_contact_s)+'. ')+
      (r.touched?'First touch landed '+deg(r.error_deg)+' from the mark center. The limit is 25.71°.':'No physical contact before the 16.75 s deadline.')
    ) : (r.touched?'At first touch, the radius was '+fmt(r.touch_radius_cm,' cm',5)+'. The difference was '+fmt(Math.abs(r.touch_radius_cm-targetSize())*10,' mm',2)+'.':'No physical contact before the 10.75 s deadline.')
  }
  plot()
}

function imageSheet(k) {
  if (!cache.has(k)) {
    const image = new Image()
    image.src = 'data/'+slug+'-'+data.result.arm+'-'+k+'.webp'
    cache.set(k,image)
  }
  return cache.get(k)
}
function eyes(i,p,caption) {
  const {count,columns} = data.sheet, k = Math.floor(i/count), position = i%count
  const revision = ++token, canvas = $('frame'), c = canvas.getContext('2d')
  c.setTransform(2,0,0,2,0,0)
  for(const j of cache.keys()) if (j<k-1 || j>k+1) cache.delete(j)
  const image = imageSheet(k)
  function paint() {
    if (revision!==token) return
    c.drawImage(image, position%columns*512, Math.floor(position/columns)*256,512,256,0,0,512,256)
    c.fillStyle = '#071a24'
    c.fillRect(255,0,2,256)
    if ($('overlay').checked) for(const [kind,points] of p.outlines) {
      c.strokeStyle = kind==='boundary'?sea:kind==='recovered_rim'?rose:gold
      c.lineWidth = 1.1
      c.beginPath()
      for(const [x,y] of points)c.lineTo(x+.5,y+.5)
      c.stroke()
    }
    $('sight').textContent = caption
    if (position >= count-12 && (k+1)*count < data.frames.length) imageSheet(k+1)
  }
  if (image.complete && image.naturalWidth) paint()
  else {
    c.clearRect(0,0,512,256)
    $('sight').textContent = 'Loading the stereo frames…'
    image.decode().then(paint,()=>{
      if (revision===token) $('sight').textContent='This camera frame could not load. The telemetry is still available.'
    })
  }
}
function paths(frames,i) {
  const c = $('frame').getContext('2d')
  c.setTransform(2,0,0,2,0,0)
  c.fillStyle='#061721';c.fillRect(0,0,512,256)
  c.font = '13px system-ui';c.lineWidth=1
  // Orthogonal projections. Meter ranges are shared across both controllers.
  const height = slug==='zigzag'?4:1.5
  const top = p => [22+p[0]*33,129+p[1]*58]
  const back = p => [394+p[1]*68,129-p[2]*92/height]
  function segment(x,y,a,b) {
    c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke()
  }
  c.strokeStyle=line;c.fillStyle=muted
  c.fillText('Above · forward →',20,19);c.fillText('Behind · height (m) ↑',292,19)
  for(let j=0;j<=8;j+=2) {
    segment(22+33*j,40,22+33*j,218)
    c.fillText(j+' m',15+33*j,241)
  }
  for(let j=-1;j<=1;j++) {
    segment(22,129+j*58,286,129+j*58)
    segment(394+j*68,37,394+j*68,221)
    segment(310,129+j*92,477,129+j*92)
    c.fillText(j+' m',380+j*68,241)
    c.fillText(String(-j*height),480,133+j*92)
  }
  for(const project of [top,back]) {
    for(const offset of [0,3]) {
      c.fillStyle=c.strokeStyle=offset?gold:sea
      c.lineWidth=2
      c.setLineDash(offset?[4,3]:[])
      c.beginPath()
      for(let j=0;j<=i;j++)c.lineTo(...project(frames[j].xyz.slice(offset)))
      c.stroke()
      c.setLineDash([])
      c.beginPath();c.arc(...project(frames[i].xyz.slice(offset)),offset?6:4,0,Math.PI*2);c.fill()
    }
    if ($('overlay').checked && frames[i].aim) {
      const [x,y]=project(frames[i].aim)
      c.strokeStyle=rose;c.lineWidth=2.4
      segment(x-8,y,x+8,y);segment(x,y-8,x,y+8)
    }
  }
}

function plot() {
  if (!data) return
  const {frames} = data, n=frames.length, canvas=$('plot')
  const w=canvas.clientWidth
  if(!w) return
  const ratio=Math.min(2,window.devicePixelRatio||1)
  canvas.width=w*ratio
  canvas.height=236*ratio
  const c=canvas.getContext('2d')
  c.scale(ratio,ratio)
  c.font='12px system-ui'
  const left=62, dx=(w-left-9)/n, x=i=>left+i*dx
  c.fillStyle='#20404c'
  frames.forEach((p,i)=>{if(p.wait)c.fillRect(x(i),10,dx+.5,194)})
  function chart(top,low,high,ticks,series) {
    const y=v=>top+76*(high-Math.max(low,Math.min(high,v)))/(high-low)
    for(const [v,label] of ticks){
      c.fillStyle=muted;c.fillText(label,1,y(v)+4)
      c.fillStyle=line;c.fillRect(left,y(v),dx*n,1)
    }
    for(const [field,scale,color] of series){
      c.beginPath();c.strokeStyle=color;c.lineWidth=2;c.setLineDash(color===gold?[5,3]:[])
      let pen=false
      frames.forEach((p,i)=>{
        if(p[field]==null){pen=false;return}
        const v=y(p[field]*scale)
        if(pen)c.lineTo(x(i),v)
        else c.moveTo(x(i),v)
        pen=true
      })
      c.stroke();c.setLineDash([])
    }
  }
  chart(12,-.5,1.75,[[1.6,'1.6 m/s'],[0,'0']], [['speed',1,sea],['travel',1,gold]])
  if (spin) {
    chart(124,0,180,[[180,'180°'],[90,'90°'],[0,'0°']], [['bearing',1,sea],['angle',1,gold]])
    c.fillStyle=sea;frames.forEach((p,i)=>{if(p.fix)c.fillRect(x(i),103,3,5)})
  } else if (moving) {
    chart(124,0,8,[[8,'8 m'],[4,'4 m'],[0,'0 m']], [['range_m',1,gold]])
  } else {
    const high=Math.max(45,...frames.map(p=>Math.ceil((p.radius||0)*10)*10))
    chart(124,0,high,[[high,high+' cm'],[targetSize(),targetSize()+' cm'],[0,'0 cm']], [['radius',100,sea],['pulse_cm',1,gold]])
    c.setLineDash([2,3]);c.strokeStyle=rose;c.beginPath()
    const y=200-76*targetSize()/high
    c.moveTo(left,y);c.lineTo(x(n),y);c.stroke()
  }
  c.fillStyle=muted
  const step = Math.max(1,Math.ceil(n/(20*Math.max(2,Math.floor((w-left)/75)))))*20
  for(let i=0;i<n;i+=step)c.fillText(i/20+' s',Math.min(w-25,x(i)-4),227)
  c.fillStyle='white';c.fillRect(x(index)-1,8,2,198)
}

function pause(){
  playing=false
  cancelAnimationFrame(raf)
  $('play').textContent='Play'
}
function advance(time){
  if(!playing)return
  carry+=(time-lastTime)*Number($('rate').value)
  lastTime=time
  if(carry>=50) {
    const steps=Math.floor(carry/50)
    carry-=steps*50
    show(index+steps)
  }
  if(index===data.frames.length)pause()
  else raf=requestAnimationFrame(advance)
}
$('play').onclick=()=>{
  if(playing)return pause()
  if(index===data.frames.length)show(0)
  playing=true;lastTime=performance.now();carry=0
  $('play').textContent='Pause'
  raf=requestAnimationFrame(advance)
}
$('slider').oninput=()=>{pause();show(Number($('slider').value))}
$('overlay').onchange=()=>show(index)
$('plot').onclick=e=>{
  pause()
  show(Math.round((e.offsetX-62)/($('plot').clientWidth-71)*data.frames.length))
}
document.addEventListener('keydown',e=>{
  if(!data||e.target.matches('select,input')||e.altKey||e.metaKey||e.ctrlKey)return
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();pause();show(index+(e.key==='ArrowRight'?1:-1))
  }
})
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
window.addEventListener('resize',plot)
window.addEventListener('hashchange',readScene)
readScene()
