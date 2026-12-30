const $=id=>document.getElementById(id)
const cases={slow:'Diagonal · 25.5 s',quick:'Horizontal · 1.9 s',miss:'Vertical · 13.5 s',return:'Fixed · 25.5 s',diagonal:'Earlier diagonal',horizontal:'Earlier horizontal',fixed:'Earlier fixed',vertical:'Earlier vertical'}
const names={adaptive:'Adaptive',anchor:'Anchor',guard:'Guard'}
const details={adaptive:'Adjusts speed as new sightings refine its estimate.',anchor:'Aims for a return of the paint and keeps room for the final approach.',guard:'Checks the uncertainty of the return time and steers toward the predicted crossing.'}
names.intercept='Intercept · default'
details.intercept='Reserves room for the final approach and accounts for forward travel during slow crossings.'
const sea='#75ead4',gold='#ffca82',muted='#b8d2d7'
const fmt=(x,u=' s')=>x==null?'—':x.toFixed(2)+u
const angle=v=>v?Math.acos(Math.min(1,Math.max(-1,-v[0])))*180/Math.PI:null
const button=(parent,title,fn)=>{
  const b=document.createElement('button')
  b.textContent=title
  b.onclick=fn
  $(parent).append(b)
  return b
}
let scene,arm,run,frame=0,slug,generation=0,playing=false,raf
const images=new Map()
for(const [id,title] of Object.entries(cases)){
  button('cases',title,()=>{location.hash=id}).dataset.id=id
}
function pause(){
  playing=false
  cancelAnimationFrame(raf)
  $('play').textContent='Play'
}
async function load(){
  pause()
  const version=++generation
  const key=location.hash.slice(1)
  slug=Object.hasOwn(cases,key)?key:'slow'
  run=null
  $('notice').hidden=false
  $('viewer').hidden=true
  $('notice').textContent='Loading the recording…'
  for(const b of $('cases').children)b.setAttribute('aria-pressed',b.dataset.id===slug)
  try{
    const response=await fetch('data/arrival/'+slug+'.json')
    if(!response.ok)throw Error(response.status)
    const streams=await response.json()
    if(version!==generation)return
    scene=streams
    $('choices').replaceChildren()
    $('choices').classList.toggle('paired',!!scene.intercept)
    for(const [k,title] of Object.entries(names)){
      if(!scene[k])continue
      const s=scene[k],b=button('choices',title,()=>choose(k,seconds()))
      b.dataset.id=k
      const line=document.createElement('span')
      line.className=s.hit?'good':'warm'
      line.textContent=(s.hit?'Hit':'Miss')+' at '+fmt(s.seconds)+' · '+fmt(s.error,'°')
      b.append(line)
    }
    $('notice').hidden=true
    $('viewer').hidden=false
    const preferred=scene.intercept?'intercept':'guard'
    choose(preferred,scene[preferred].seconds-3)
  }catch(err){
    if(version!==generation)return
    $('notice').textContent='Could not load this swim. '
    button('notice','Try again',load)
  }
}
const seconds=()=>frame===run.frames.length?run.seconds:frame/20
const stepAt=t=>t>=run.seconds?run.frames.length:Math.max(0,Math.floor(t*20+1e-6))
function choose(key,t){
  pause()
  arm=key
  run=scene[arm]
  images.clear()
  for(const b of $('choices').children)b.setAttribute('aria-pressed',b.dataset.id===key)
  $('name').textContent=names[arm]
  $('slider').max=run.frames.length
  $('events').replaceChildren()
  const jumps=[['Start',0],['First sighting',run.frames.findIndex(r=>r.fix)],['Last sighting',run.frames.findLastIndex(r=>r.fix)],['−1 s',stepAt(run.seconds-1)],['−0.5 s',stepAt(run.seconds-.5)],['Touch',run.frames.length]]
  for(const [title,i] of jumps)if(i>=0)button('events',title,()=>{pause();show(i)}).dataset.i=i
  show(stepAt(t))
}
function picture(i){
  const tile=Math.floor(i/32),c=$('frame').getContext('2d')
  const sheet=n=>{
    if(!images.has(n)){
      const image=new Image()
      images.set(n,image)
      image.src='data/arrival/'+slug+'-'+arm+'-'+n+'.webp'
    }
    return images.get(n)
  }
  const image=sheet(tile)
  const draw=()=>{
    if(images.get(tile)!==image||Math.min(frame,run.frames.length-1)!==i)return
    if(image.naturalWidth)c.drawImage(image,(i%4)*512,(Math.floor(i/4)%8)*256,512,256,0,0,512,256)
    else {c.fillStyle=muted;c.font='16px system-ui';c.fillText('Camera frame unavailable',20,40)}
  }
  if(image.complete)draw()
  else {c.clearRect(0,0,512,256);image.onload=image.onerror=draw}
  if((tile+1)*32<run.frames.length)sheet(tile+1)
}
const discs=['Estimated now','Unreal now','Paint at touch','Contact point']
for(const title of discs){
  const item=document.createElement('div')
  item.innerHTML=title+'<canvas width="300" height="300"></canvas>'
  $('surface').append(item)
}
function disk(index,v,contact){
  const c=$('surface').children[index].querySelector('canvas').getContext('2d')
  const circle=(x,y,r,color,fill=true)=>{
    c.beginPath();c.arc(x,y,r,0,2*Math.PI)
    c.fillStyle=c.strokeStyle=color;c.lineWidth=4
    if(fill)c.fill();else c.stroke()
  }
  c.clearRect(0,0,300,300)
  circle(150,150,132,'#193c49')
  circle(150,150,132,'#38717d',false)
  for(const [x,y] of [[18,150],[150,18]]){
    c.beginPath();c.moveTo(x,y);c.lineTo(300-x,300-y);c.strokeStyle='#315862';c.lineWidth=2;c.stroke()
  }
  if(v){
    const color=index===0?sea:gold
    // Orthographic view of a spherical cap. Only shade its visible surface.
    const radius=132,cap=Math.cos(Math.PI/7)
    c.fillStyle=color+'44'
    for(let row=-radius;row<=radius;row+=2){
      const z=row/radius
      let start=null
      for(let col=-radius;col<=radius+2;col+=2){
        const y=col/radius,r2=1-y*y-z*z
        const inside=r2>=0 && -Math.sqrt(r2)*v[0]+y*v[1]+z*v[2]>=cap
        if(inside&&start===null)start=col
        if(!inside&&start!==null){c.fillRect(150+start,150-row,col-start,2);start=null}
      }
    }
    circle(150+132*v[1],150-132*v[2],8,color,v[0]<0)
  }
  else {c.fillStyle=muted;c.font='22px system-ui';c.fillText('No estimate',90,140)}
  if(contact){
    const x=150+132*contact[1],y=150-132*contact[2]
    c.strokeStyle='white';c.lineWidth=5;c.beginPath()
    c.moveTo(x-11,y-11);c.lineTo(x+11,y+11);c.moveTo(x+11,y-11);c.lineTo(x-11,y+11);c.stroke()
  }
}
function plot(){
  if(!run)return
  const el=$('plot'),w=el.clientWidth,d=devicePixelRatio||1
  el.width=w*d;el.height=236*d
  const c=el.getContext('2d');c.scale(d,d)
  const x=t=>53+(w-62)*t/run.seconds
  c.fillStyle=muted;c.font='12px system-ui'
  for(const [y,label] of [[16,'1.6 m/s'],[88,'0'],[120,'180°'],[162,'90°'],[204,'0°']]){
    c.fillText(label,1,y+4);c.fillRect(53,y,w-62,.25)
  }
  run.frames.forEach((r,i)=>{
    if(r.phase==='hold'){c.fillStyle='#75ead424';c.fillRect(x(i/20),8,(w-62)/run.seconds/20,197)}
    if(r.fix){c.fillStyle=sea;c.fillRect(x(i/20),106,1,5)}
  })
  function trace(color,value){
    c.beginPath();let last=null
    run.frames.forEach((r,i)=>{
      const y=value(r)
      if(y!=null)c[last==null?'moveTo':'lineTo'](x(i/20),y)
      last=y
    })
    c.lineWidth=2;c.strokeStyle=color;c.stroke()
  }
  trace(sea,r=>88-45*r.speed)
  trace(gold,r=>204-angle(r.actual)*84/180)
  trace(sea,r=>r.estimate?204-angle(r.estimate)*84/180:null)
  c.fillStyle=muted
  const dt=Math.ceil(run.seconds/Math.max(2,Math.floor((w-62)/65)))
  for(let i=0;i<run.seconds;i+=dt)c.fillText(i+' s',x(i)-5,226)
  c.fillStyle='white';c.fillRect(x(seconds()),8,2,198)
}
function show(n){
  frame=Math.min(run.frames.length,Math.max(0,n))
  const i=Math.min(frame,run.frames.length-1),r=run.frames[i]
  $('slider').value=frame
  $('time').textContent=fmt(seconds())
  $('fix').textContent=r.fix?'Paint seen':r.outline?'Outline only':'No outline'
  $('phase').textContent=frame===run.frames.length?'First touch':r.phase
  $('sight').textContent='Exposure '+fmt(i/20)+' · Tilt '+run.tilt+'° · '+run.period+' s per turn · Run '+run.seed
  $('facts').replaceChildren()
  for(const [title,value] of [['Closing speed',fmt(r.speed,' m/s')],['Estimated turn',fmt(r.period)],['Control time',fmt(r.control,' ms')],['Front angle',fmt(angle(r.estimate),'°')],['Planned arrival',fmt(r.eta==null?null:r.eta+i/20)],['Touch error',fmt(run.error,'°')]]){
    const item=document.createElement('div')
    item.innerHTML=title+'<b>'+value+'</b>'
    $('facts').append(item)
  }
  $('story').textContent=details[arm]+' '+(run.hit?'Hit':'Miss')+' at '+fmt(run.seconds)+'.'
  for(const b of $('events').children)b.setAttribute('aria-pressed',frame===Number(b.dataset.i))
  picture(i)
  disk(0,r.estimate);disk(1,r.actual);disk(2,run.mark);disk(3,run.mark,run.nose)
  plot()
}
$('slider').oninput=e=>{pause();show(Number(e.target.value))}
$('plot').onclick=e=>{pause();show(stepAt((e.offsetX-53)/($('plot').clientWidth-62)*run.seconds))}
$('play').onclick=()=>{
  if(playing)return pause()
  if(frame===run.frames.length)show(0)
  playing=true
  $('play').textContent='Pause'
  let last=performance.now(),time=seconds()
  function tick(now){
    time+=(now-last)*Number($('rate').value)/1000
    last=now
    if(stepAt(time)!==frame)show(stepAt(time))
    if(time>=run.seconds)pause()
    else raf=requestAnimationFrame(tick)
  }
  raf=requestAnimationFrame(tick)
}
addEventListener('hashchange',load)
addEventListener('resize',plot)
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
document.addEventListener('keydown',e=>{
  if(!run||e.target.matches('input,select')||e.altKey||e.ctrlKey||e.metaKey)return
  if(['ArrowRight','ArrowLeft'].includes(e.key)){pause();e.preventDefault();show(frame+(e.key==='ArrowRight'?1:-1))}
})
load()
