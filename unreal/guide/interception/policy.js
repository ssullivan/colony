const el = id => document.getElementById('duel-'+id)
const plot = el('plot'), seek = el('seek'), shape = el('shape')
const lanes = [
  {id:'teacher', arm:'guided', label:'Teacher', color:'#75ead4'},
  {id:'network', arm:'stereo_extended', label:'Network', color:'#ffca82'}
]
const seconds = t => t.toFixed(2)+' s'
let pairs, time, duration, previous, animation
let showTail=false
const images = new Map()
function pause(){
  cancelAnimationFrame(animation)
  animation = null
  el('play').textContent = 'Play'
}
function tile(url){
  if(!images.has(url)){
    if(images.size>=10) images.delete(images.keys().next().value)
    const img = new Image()
    images.set(url,img)
    img.src = url
  }
  return images.get(url)
}
function picture(lane,i){
  const {canvas,arm,stream} = lane
  if(stream.blankTail&&i>=stream.blackoutTick){
    lane.sheet=null
    const c=canvas.getContext('2d')
    c.fillStyle='#000'
    c.fillRect(0,0,512,256)
    c.fillStyle='#081f2a'
    c.fillRect(255,0,2,256)
    return
  }
  const n = Math.floor(i/32)
  const url = j=>'data/policy/'+shape.value.replace(/^(new|entry|aligned|detail|velocity|capacity|deadline|memory|radial|recovery|clock|earlier|turn|motor|limited|risk|sweep|rim|check|transfer|landing|joint|corner|arcback|flight|hull|validation|refined|stereo|rolling|calibration|windowed|unseen|choice|stress|pose|ranked|recheck|guarded|surfaces|profiles|spikes|rapidturn|retryturn|blinddense|clearance|patient|bothaxes|sparse|rapidspin|finishcube|reconsider|turnsearch|halfspin|flank|stride|cadence|recross|diagonal|peakturn|finalsteer|slant|entrychoice|inversefit)-/,'')+'-'+arm+'-'+j+'.webp'
  const img = tile(url(n))
  if((n+1)*32<(stream.blankTail?stream.blackoutTick:stream.speed.length)) tile(url(n+1))
  const c = canvas.getContext('2d')
  if(lane.sheet!==img) c.clearRect(0,0,512,256)
  lane.sheet = img
  function draw(){
    if(lane.sheet!==img) return
    if(img.naturalWidth){
      c.drawImage(img,512*(i%4),256*Math.floor(i%32/4),512,256,0,0,512,256)
      c.fillStyle='#081f2a'
      c.fillRect(255,0,2,256)
    }else{
      c.fillStyle=lane.color
      c.font='18px system-ui'
      c.fillText('Camera frame unavailable',24,128)
    }
  }
  if(img.complete) draw()
  else img.onload=img.onerror=draw
}
const left = 43, right = 14
function chart(){
  const width=plot.clientWidth, height=plot.clientHeight
  const ratio=window.devicePixelRatio||1
  if(!width || !duration) return
  if(plot.width!==Math.round(width*ratio)||plot.height!==Math.round(height*ratio)){
    plot.width=Math.round(width*ratio)
    plot.height=Math.round(height*ratio)
  }
  const c=plot.getContext('2d')
  c.setTransform(ratio,0,0,ratio,0,0)
  c.clearRect(0,0,width,height)
  const x=t=>left+(width-left-right)*t/duration
  const dark=lanes[0]?.stream?.blackoutTick
  if(dark!=null){
    c.fillStyle='rgba(255,202,130,.13)'
    for(const top of [29,143])c.fillRect(x(dark/20),top,x(duration)-x(dark/20),73)
  }
  const response=lanes.find(l=>l.stream.clock?.response)?.stream.clock
  if(response){
    const start=response.tick/20
    c.fillStyle='rgba(102,234,209,.13)'
    for(const top of [29,143])c.fillRect(x(start),top,x(start+.45)-x(start),73)
  }
  function line(x1,y1,x2,y2,color){
    c.strokeStyle=color
    c.lineWidth=1
    c.beginPath()
    c.moveTo(x1,y1)
    c.lineTo(x2,y2)
    c.stroke()
  }
  c.font='12px system-ui'
  const second=showTail?['tail','Tail command · 1 is full thrust',143,1,-1]:
    ['distance','Distance to target center · m',143,Math.ceil(Math.max(...lanes.map(l=>Math.max(...l.stream.distance))))]
  for(const [field,title,top,max,min=0] of [['speed','Swim speed · m/s',29,1.6],second]){
    const y=v=>top+73*(max-v)/(max-min)
    c.textAlign='left'
    c.fillStyle='#dbedf1'
    c.fillText(title,0,top-12)
    for(const v of [min,(max+min)/2,max]){
      c.textAlign='right'
      c.fillStyle='#b8d2d7'
      c.fillText(String(v),left-8,y(v)+4)
      line(left,y(v),x(duration),y(v),'#294551')
    }
    for(const {stream,color,index} of lanes){
      if(stream.restartTick!=null){
        const retry=x(stream.restartTick/20)
        c.setLineDash([5,2])
        line(retry,top,retry,top+73,'#ffcc83')
        c.setLineDash([])
      }
      if(stream.route){
        for(const tick of stream.routeChanges)line(x(tick/20),top,x(tick/20),top+10,'#ffcc83')
        const lock=x(stream.choiceTick/20)
        c.setLineDash([5,2])
        line(lock,top,lock,top+73,'#ffcc83')
        c.setLineDash([])
      }
      if(stream.advanceSeconds||stream.diagonal||stream.route){
        const start=x(stream.planTick/20)
        c.setLineDash([3,3])
        line(start,top,start,top+73,color)
        c.setLineDash([])
      }
      if(stream.finishTick!=null && !(stream===lanes[0].stream && (lanes[1].stream.advanceSeconds||lanes[1].stream.diagonal||lanes[1].stream.route))){
        const start=x(stream.finishTick/20)
        c.fillStyle='rgba(102,234,209,.21)'
        c.fillRect(start,top,x(stream.seconds)-start,73)
        line(start,top,start,top+73,'#75ead4')
      }
      if(stream.hull){
        const start=stream.hull.tick/20
        c.fillStyle='rgba(255,202,130,.10)'
        c.fillRect(x(start),top,x(stream.seconds)-x(start),73)
        c.setLineDash([4,3])
        const predicted=x(start+stream.hull.time)
        line(predicted,top,predicted,top+73,color)
        c.setLineDash([])
      }
      if(stream.flight){
        const left=x(stream.flight[0].tick/20),right=x((stream.flight.at(-1).tick+1)/20)
        c.fillStyle='rgba(255,202,130,.11)'
        c.fillRect(left,top,right-left,73)
        for(const step of stream.flight)line(x(step.tick/20),top,x(step.tick/20),top+4,color)
      }
      if(stream.planTick!=null||stream.clock||stream.landing||stream.corner){
        const trigger=x((stream.planTick??(stream.clock||stream.landing||stream.corner).tick)/20)
        c.setLineDash([4,3])
        line(trigger,top,trigger,top+73,color)
        c.setLineDash([])
      }
      c.beginPath()
      c.strokeStyle=color
      c.lineWidth=2
      stream[field].forEach((v,i)=>{if(v!==null)c.lineTo(x(i/20),y(v))})
      c.stroke()
      const v=stream[field][index]
      if(v!==null){
        c.fillStyle=color
        c.beginPath()
        c.arc(x(index/20),y(v),3.5,0,2*Math.PI)
        c.fill()
      }
    }
    line(x(time),top,x(time),top+73,'#edf7fa')
  }
  c.textAlign='center'
  c.fillStyle='#b8d2d7'
  const step=duration>10?(width<500?20:10):(width<500?2:1)
  for(let t=0;x(t)<width-16;t+=step)c.fillText(t+' s',x(t),237)
}
function show(t){
  time=Math.max(0,Math.min(t,duration))
  seek.value=time
  el('time').textContent=seconds(time)
  for(const lane of lanes){
    const {stream:s,id}=lane
    const i=lane.index=Math.min(Math.floor(time*20+1e-6),s.speed.length-1)
    picture(lane,i)
    if(s.flight){
      const update=s.flight.find(u=>u.tick===i)
      const cm=v=>(100*v).toFixed(1)+' cm'
      el('clock-note').textContent=update
        ? 'Predicted contact '+cm(update.point[0])+' along the paint path, '+cm(update.point[1])+' across. Aim adjustment '+cm(Math.hypot(...update.shift))+'.'
        : (i<s.flight[0].tick?'Feedback starts at '+seconds(s.flight[0].tick/20)+'.':'Feedback ended at '+seconds(s.flight.at(-1).tick/20)+'.')+' The shaded interval shows the steering updates.'
    }
    const state=time>=s.seconds?'Stopped':'L / R'
    const speed=i?s.speed[i].toFixed(2)+' m/s':'—'
    document.getElementById(id+'-data').textContent=state+' · '+speed+' · '+s.distance[i].toFixed(2)+' m to center'
  }
  chart()
}
function jump(t){pause();show(t)}
function select(){
  pause()
  const streams=pairs[shape.value]
  const period=shape.selectedOptions[0].dataset.period||'1.7'
  el('period').textContent='Unreal · '+period+' s per turn'
  const names={glimpse:'Glimpse',rapid:'Rapid',entry:'Entry',aligned:'Aligned',follow:'Follow',horizon:'Horizon',
    tangent:'Tangent',guided:'Guided teacher',stereo_extended:'Stereo network · 60 epochs'}
  names.arc_cube='Arc'
  names.paint_detail='Refined paint'
  names.arc_38='Fixed advance'
  names.velocity_arc='Velocity-based advance'
  names.deadline='Learned deadline'
  names.memory_split='Three memories'
  names.radial_entry='Radial approach'
  names.memory_recovery='Recovery training'
  names.clock_guided='1 s clock'
  names.clock_early='1.5 s clock'
  names.clock_turn='Full phase steering'
  names.clock_motor='Motor forecast'
  names.clock_limited='Bounded forecast'
  names.clock_risk='Contact risk'
  names.rim_entry='Edge clearance'
  names.landing='Learned aim'
  names.joint='Earlier approach'
  names.corner='Corner timing'
  names.return_arc='Return path'
  names.flight='Steering feedback'
  names.hull_plan='Hull planner'
  names.hull_refine='Three rounds'
  names.hull_outline='Stereo outline'
  names.hull_rolling='Rolling search'
  names.hull_calibrated='Learned edges'
  names.hull_fast2='Current turn'
  names.hull_return='Return window'
  names.hull_windows='Competing paths'
  names.hull_history='Longer history'
  names.hull_pose='Pose solver'
  names.hull_ranked='Ranked turns'
  names.hull_update='Late correction'
  names.hull_guarded='Protected approach'
  names.surface_plan='Surface planner'
  names.surface_sync='Revised approach'
  names.spike_margin='Combined errors'
  names.surface_quick='Wider spin range'
  names.surface_turn='One more turn'
  names.surface_fit='Stereo memory'
  names.surface_dense='Every frame'
  names.surface_clearance='Extra clearance'
  names.surface_patient='Five more updates'
  names.surface_axes='Two crossing axes'
  names.surface_sparse='Short sightings'
  names.surface_rapid='Fast rotation'
  names.surface_finish='Final steering'
  names.surface_reconsider='One more turn'
  names.surface_windows='Compare turns'
  names.surface_pairs='Paired glimpses'
  names.surface_flank='Early approach'
  names.surface_stride='Wider approach angles'
  names.surface_cadence='Translation prior'
  names.surface_cross='Crossing recovery'
  names.surface_diagonal='Diagonal timing'
  names.surface_peak='Route comparison'
  names.surface_polish='Final steering'
  names.surface_burst='Rapid tracking'
  names.surface_slant='Diagonal approach'
  names.surface_entry='Entry choice'
  names.surface_inverse='Inverse approach'
  names.wide_rapid='Larger network'
  names.wide_lead='Larger · 80 ms earlier'
  const first=['guided','follow','horizon','glimpse','arc_cube','arc_38','rapid','wide_rapid','memory_split','clock_guided','radial_entry','rim_entry','hull_plan','hull_refine','hull_outline','hull_rolling','hull_fast2','hull_return','hull_history','hull_pose','hull_ranked','surface_plan','surface_sync','spike_margin','surface_quick','surface_fit','surface_dense','surface_clearance','surface_axes','surface_sparse','surface_rapid','surface_finish','surface_reconsider','surface_windows','surface_pairs','surface_flank','surface_stride','surface_cadence','surface_diagonal','surface_peak','surface_burst','surface_slant','surface_entry'].find(arm=>streams[arm])
  const arms=[first,Object.keys(streams).find(arm=>arm!==first)]
  for(const lane of lanes){
    const j=lanes.indexOf(lane)
    lane.arm=arms[j]
    lane.label=streams.guided?['Teacher','Network'][j]:names[lane.arm]
    document.querySelectorAll('#duel .split h3')[j].textContent=names[lane.arm]
    document.querySelectorAll('#duel .key span')[j].textContent='━ '+lane.label
    const s=lane.stream=pairs[shape.value][lane.arm]
    const result=s.terminal==='timeout'?'Timeout':(s.terminal==='paint'?'Hit':'Miss')+' · '+s.angle.toFixed(2)+'°'
    document.getElementById(lane.id+'-score').textContent=result
    lane.canvas=document.getElementById(lane.id+'-eyes')
    lane.canvas.setAttribute('aria-label',lane.label+' left and right camera views')
    el(lane.id).textContent=lane.label+' · '+seconds(s.seconds)
    el(lane.id).onclick=()=>jump(s.seconds)
  }
  const times=lanes.map(l=>l.stream.seconds)
  showTail=lanes.every(l=>l.stream.tail)
  el('forecasts').hidden=!showTail
  const metric=()=>{
    el('metric').textContent=showTail?'Show distance':'Show tail command'
    plot.setAttribute('aria-label','Swim speed and '+(showTail?'tail command':'distance to target center')+' over elapsed seconds')
  }
  metric()
  if(showTail){
    el('metric').onclick=()=>{showTail=!showTail;metric();chart()}
    el('clock-note').textContent=lanes.map(({stream:s,label},i)=>{
      const b=el(i?'early-clock':'late')
      b.hidden=!(s.planTick!=null||s.clock||s.landing||s.corner||streams.flight||streams.hull_plan||streams.hull_outline||streams.hull_rolling||streams.hull_return||streams.hull_history||streams.hull_ranked)
      if(s.blackoutTick!=null&&!i){
        b.hidden=false
        const t=s.blackoutTick/20
        b.textContent='Eyes dark · '+seconds(t)
        b.onclick=()=>jump(t)
        return 'Both eyes go dark at '+seconds(t)+'. Shading marks the time without vision.'
      }
      if(streams.surface_plan||streams.spike_margin||streams.surface_quick||s.blackoutTick!=null){
        if(s.finishTick!=null){
          const t=s.finishTick/20
          b.textContent='Final steering · '+seconds(t)
          b.onclick=()=>jump(t)
          if(s.restartTick!=null){
            const retry=s.restartTick/20
            b.textContent='Replan · '+seconds(retry)
            b.onclick=()=>jump(retry)
            return 'At '+seconds(retry)+' the fish changes course against the sideways motion. Gold marks the new plan. Teal marks final steering at '+seconds(t)+'.'
          }
          if(s.inverse) return 'At '+seconds(s.choiceTick/20)+' the fish switches to a four-part approach. It adjusts steering from '+seconds(t)+' to clear the turning corner.'
          if(s.route==='entry_long'||s.route==='entry_short'){
            const span=s.route==='entry_long'?'1.85':'0.55'
            return 'At '+seconds(s.choiceTick/20)+' the fish chooses a '+span+' s steering window using the corrected distance. The last adjustment starts at '+seconds(t)+'.'
          }
          if(s.route==='slant'){
            return 'At '+seconds(s.choiceTick/20)+' the fish aims diagonally against the moving cube. Teal marks the final steering adjustment at '+seconds(t)+'.'
          }
          if(s.refined){
            const shift=s.correctionMm
            const distance=Math.abs(shift).toFixed(1)+' mm '+(shift>0?'closer':'farther away')
            if(streams.surface_slant)return 'The range model puts the cube '+distance+'. Teal marks the start of final steering at '+seconds(t)+'.'
            return 'The range model puts the cube '+distance+'. Both fish take the same route until '+seconds(t)+'. Teal marks the start of the revised steering commands.'
          }
          if(s.route){
            const lock=s.choiceTick/20
            const route={original:'original approach',short:'short steering window',long:'long steering window'}[s.route]
            b.textContent='Route chosen · '+seconds(lock)
            b.onclick=()=>jump(lock)
            return 'At '+seconds(lock)+' the fish commits to the '+route+'. Gold ticks mark route changes. The dashed gold line marks the decision and teal shows final steering at '+seconds(t)+'.'
          }
          if(s.diagonal){
            const offset=s.advanceSeconds||0
            const timing=Math.abs(offset)<.01?'on the current turn':seconds(Math.abs(offset))+(offset>0?' earlier':' later')
            return 'At '+seconds(s.planTick/20)+' the fish chooses a crossing '+timing+'. Teal marks final steering at '+seconds(t)+'.'
          }
          if(s.advanceSeconds){
            const how=s.flank?' with a sideways approach':''
            return 'At '+seconds(s.planTick/20)+' the fish aims one turn earlier'+how+'. Teal marks final steering from '+seconds(t)+'.'
          }
          return (s.turns?'The fish aims '+s.turns+(s.turns===1?' turn later. ':' turns later. '):'The fish takes the current turn. ')+'Teal marks the final steering commands from '+seconds(t)+'.'
        }
        if(s.turnTick!=null){
          const retry=s.turnTick/20
          b.textContent='Retry · '+seconds(retry)
          b.onclick=()=>jump(retry)
          return 'At '+seconds(retry)+' the fish plans for the next turn.'
        }
        if(s.planTick==null)return label+' used Glimpse through contact.'
        const t=s.planTick/20
        b.textContent=label+' · '+seconds(t)
        b.onclick=()=>jump(t)
        return label+' takes over at '+seconds(t)+'.'+(s.recoveredRate?' Sightings suggest '+s.recoveredRate.toFixed(2)+' rad/s.':'')
      }
      if(streams.hull_refine||streams.hull_rolling||streams.hull_return||streams.hull_history||streams.hull_ranked){
        const t=s.hull.tick/20
        b.textContent=label+' touch · '+seconds(s.seconds)
        b.onclick=()=>jump(s.seconds)
        const change=s.hull.revisions?' after '+s.hull.revisions+' revisions (initially '+s.hull.initial.toFixed(2)+'°)':''
        const delay=s.hull.initialDelay!=null&&s.hull.initialDelay!==s.hull.delay
          ?' Planned wait changed from '+seconds(s.hull.initialDelay)+' to '+seconds(s.hull.delay)+'.'
          :s.hull.delay?' Target window shifted by '+seconds(s.hull.delay)+'.':''
        const update=s.hull.update
        if(update){
          b.textContent='Recheck · '+seconds(update.tick/20)
          b.onclick=()=>jump(update.tick/20)
          const action=update.candidate<0?'No new fit. Kept the original commands.':
            'Updated estimate '+update.updated_deg.toFixed(2)+'°. '+(update.candidate===0?'Kept the original commands.':'Revised path '+update.revised_deg.toFixed(2)+'°.')
          return label+' at '+seconds(update.tick/20)+' · '+action+' Recheck took '+update.ms.toFixed(1)+' ms.'
        }
        const checks=s.hull.checks?' Checked '+s.hull.checks+' turns in '+(s.hull.ms/1000).toFixed(2)+' s of computation.':''
        return label+change+' predicted '+s.hull.angle.toFixed(2)+'° at '+seconds(t+s.hull.time)+'.'+delay+checks
      }
      if(streams.hull_plan){
        const plan=streams.hull_plan.hull
        const start=plan.tick/20
        b.textContent=i?'Plan · '+seconds(start):'Touch · '+seconds(streams.hull_plan.seconds)
        b.onclick=()=>jump(i?start:streams.hull_plan.seconds)
        if(!i)return 'Shading starts at commitment. The dashed line marks predicted touch.'
        return 'Forecast '+plan.angle.toFixed(2)+'° at '+seconds(start+plan.time)+'. Measured '+s.angle.toFixed(2)+'° at '+seconds(s.seconds)+'.'
      }
      if(streams.flight){
        const updates=streams.flight.flight
        const tick=i?updates[0].tick:updates.at(-1).tick
        b.textContent=(i?'First':'Last')+' update · '+seconds(tick/20)
        b.onclick=()=>jump(tick/20)
        return ''
      }
      if(streams.corner){
        if(i===0)return 'Reference swim with the original speed target.'
        if(!s.corner)return 'Steering changed at this spin rate. The timing adjustment was inactive.'
        const t=s.corner.tick/20
        b.textContent='Corner forecast · '+seconds(t)
        b.onclick=()=>jump(t)
        const ms=s.corner.advance*1000
        const change=ms===0?'unchanged':Math.abs(ms).toFixed(1)+' ms '+(ms>0?'earlier':'later')
        return 'Estimated gap needed when the face turns forward '+(100*s.corner.gap).toFixed(1)+' cm. Requested arrival '+change+'.'
      }
      if(s.landing){
        const t=s.landing.tick/20
        b.textContent='Aim forecast · '+seconds(t)
        b.onclick=()=>jump(t)
        return 'Predicted impact along the paint path '+(100*s.landing.along).toFixed(1)+' cm from center. Aim adjustment '+(100*s.landing.shift).toFixed(1)+' cm.'
      }
      if(streams.landing&&i===0)return 'Edge clearance used the original aim.'
      if(!s.clock)return label==='Glimpse'?'Glimpse used its original controls.':label+' did not trigger.'
      const t=s.clock.tick/20
      b.textContent=label+' forecast · '+seconds(t)
      b.onclick=()=>jump(t)
      const adjusted=s.clock.delta?.some(v=>v!==0)
      let note=label+' predicted touch at '+seconds(t+s.clock.eta)+(adjusted?' and adjusted the approach.':' and kept the original commands.')
      if(s.clock.response){
        const travel=stream=>stream.speed.slice(s.clock.tick+1,s.clock.tick+10).reduce((a,b)=>a+b,0)*5
        const cm=value=>(value>0?'+':'')+value.toFixed(2)+' cm'
        note+=' Shaded 0.45 s · predicted forward change '+cm(100*s.clock.response[2])+' · measured path change vs Glimpse '+cm(travel(s)-travel(streams.glimpse))+'.'
      }
      if(s.clock.choice){
        const choices={glimpse:'Glimpse',clock_turn:'full steering',clock_motor:'motor forecast'}
        note+=' Selected '+choices[s.clock.choice]+'.'
      }
      return note
    }).join(' ')
  }
  duration=Math.max(...times)
  seek.max=duration
  el('approach').onclick=()=>jump(Math.min(...times)-1)
  show(Math.min(...times)-2)
}
function tick(now){
  show(time+(now-previous)*Number(el('rate').value)/1000)
  previous=now
  if(time>=duration) pause()
  else animation=requestAnimationFrame(tick)
}
el('play').onclick=()=>{
  if(animation!=null)return pause()
  if(time>=duration)show(0)
  previous=performance.now()
  el('play').textContent='Pause'
  animation=requestAnimationFrame(tick)
}
el('start').onclick=()=>jump(0)
seek.oninput=()=>jump(Number(seek.value))
plot.onclick=e=>jump(duration*(e.offsetX-left)/(plot.clientWidth-left-right))
shape.onchange=select
new ResizeObserver(chart).observe(plot)
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
async function load(){
  try{
    const files=await Promise.all(['','-6.8','-22.1','-corrections','-speed','-entry','-aligned','-detail','-velocity_arc','-capacity','-deadline','-memory_split','-radial_entry','-memory_recovery','-clock_guided','-clock_early','-clock_turn','-clock_motor','-clock_limited','-clock_risk','-radial_fine','-rim_entry','-edge_check','-transfer-rim_entry','-transfer-landing','-transfer-joint','-transfer-corner','-transfer-return_arc','-transfer-flight','-transfer-hull_plan','-transfer-hull_fresh','-transfer-hull_refine','-transfer-hull_outline','-transfer-hull_rolling','-transfer-hull_calibrated','-transfer-hull_return','-transfer-hull_return_fresh','-transfer-hull_windows','-transfer-hull_windows_fresh','-transfer-hull_pose','-transfer-hull_ranked','-transfer-hull_update','-transfer-hull_guarded','-transfer-surface_sync','-transfer-surface_plan','-transfer-spike_margin','-transfer-surface_quick','-transfer-surface_turn','-transfer-surface_dense','-transfer-surface_clearance','-transfer-surface_patient','-transfer-surface_axes','-transfer-surface_sparse','-transfer-surface_rapid','-transfer-surface_finish','-transfer-surface_reconsider','-transfer-surface_windows','-transfer-surface_pairs','-transfer-surface_flank','-transfer-surface_stride','-transfer-surface_cadence','-transfer-surface_cross','-transfer-surface_diagonal','-transfer-surface_peak','-transfer-surface_polish','-transfer-surface_slant','-transfer-surface_entry','-transfer-surface_inverse'].map(async suffix=>{
      const response=await fetch('data/policy/pairs'+suffix+'.json')
      if(!response.ok)throw Error(response.status)
      return response.json()
    }))
    pairs=Object.assign({},...files.slice(0,3))
    const labels={torus:'Torus',spiky:'Spiky sphere',cube:'Cube',cylinder:'Cylinder',octahedron:'Octahedron'}
    const result={paint:'hit',miss:'miss',timeout:'timeout'}
    for(const [period,streams] of [['6.8',files[1]],['22.1',files[2]]]){
      const group=document.createElement('optgroup')
      group.label='Follow vs Horizon · '+period+' s'
      for(const [key,s] of Object.entries(streams)){
        const name=labels[key.split('-')[0]]
        const option=new Option(name+' · '+result[s.follow.terminal]+' → '+result[s.horizon.terminal],key)
        option.dataset.period=period
        group.append(option)
      }
      shape.append(group)
    }
    for(const [id,key] of [['cube','cube-629481071'],['slow','octahedron-1135451862'],['model','cube']]){
      el(id).onclick=()=>{shape.value=key;select()}
    }
    const corrections=document.createElement('optgroup')
    corrections.label='Horizon vs revised steering'
    for(const [key,s] of Object.entries(files[3])){
      const run=s.glimpse||s.tangent
      pairs['new-'+key]=s
      const label=labels[key.split('-')[0]]+' · '+run.period+' s '+run.axis+' '+run.tilt+'°'
      const option=new Option(label,'new-'+key)
      option.dataset.period=run.period
      corrections.append(option)
    }
    shape.append(corrections)
    for(const [prefix,label,group] of [['new-','Rapid',files[4]],['entry-','Entry',files[5]],['aligned-','Aligned',files[6]]]){
      const speed=document.createElement('optgroup')
      speed.label='Glimpse vs '+label+' · 1.1 s'
      for(const [key,s] of Object.entries(group)){
        pairs[prefix+key]=s
        const option=new Option(label+' · 1.1 s '+s.glimpse.axis+' '+s.glimpse.tilt+'°',prefix+key)
        option.dataset.period='1.1'
        speed.append(option)
      }
      shape.append(speed)
    }
    for(const [prefix,label,arm,streams] of [
      ['detail','Stereo paint refinement','paint_detail',files[7]],
      ['velocity','Terminal speed timing','velocity_arc',files[8]],
      ['capacity','Larger speed network','wide_rapid',files[9]],
      ['deadline','Learned deadline','deadline',files[10]],
      ['memory','Three recurrent streams','memory_split',files[11]],
      ['radial','Radial approach','radial_entry',files[12]],
      ['recovery','Recovery training','memory_recovery',files[13]],
      ['clock','Clock timing','clock_guided',files[14]],
      ['earlier','Earlier forecast','clock_early',files[15]],
      ['turn','Full phase steering','clock_turn',files[16]],
      ['motor','Motor forecast','clock_motor',files[17]],
      ['limited','Bounded forecast','clock_limited',files[18]],
      ['risk','Contact risk','clock_risk',files[19]],
      ['sweep','Fast cubes · radial approach','radial_entry',files[20]],
      ['rim','Fast cubes · edge clearance','rim_entry',files[21]],
      ['check','Edge clearance vs Glimpse','rim_entry',files[22]],
      ['transfer','New starts · clearance vs Glimpse','rim_entry',files[23]],
      ['landing','New starts · learned aim','landing',files[24]],
      ['joint','Earlier approach · wider clearance','joint',files[25]],
      ['corner','Timing from predicted corner clearance','corner',files[26]],
      ['arcback','Turn back toward the paint','return_arc',files[27]],
      ['flight','Continuous contact feedback','flight',files[28]],
      ['hull','Hull planner · development','hull_plan',files[29]],
      ['validation','Hull planner · new starts','hull_plan',files[30]],
      ['refined','One vs three searches','hull_refine',files[31]],
      ['stereo','Stereo outline','hull_outline',files[32]],
      ['rolling','Rolling search','hull_rolling',files[33]],
      ['calibration','Learned edges','hull_calibrated',files[34]],
      ['windowed','Return window · development','hull_return',files[35]],
      ['unseen','Return window · new starts','hull_return',files[36]],
      ['choice','Competing paths · development','hull_windows',files[37]],
      ['stress','Competing paths · new starts','hull_windows',files[38]],
      ['pose','Pose solver · half-second turns','hull_pose',files[39]],
      ['ranked','Ranked turns · half-second turns','hull_ranked',files[40]],
      ['recheck','Late correction · development','hull_update',files[41]],
      ['guarded','Protected approach · new starts','hull_guarded',files[42]],
      ['surfaces','Five moving shapes','surface_sync',files[43]],
      ['profiles','Glimpse and five shapes','surface_plan',files[44]],
      ['spikes','Spiky sphere · combined errors','spike_margin',files[45]],
      ['rapidturn','Wider spin range · four shapes','surface_quick',files[46]],
      ['retryturn','One more turn · cube','surface_turn',files[47]],
      ['blinddense','Blackout · every frame','surface_dense',files[48]],
      ['clearance','Blackout · extra clearance','surface_clearance',files[49]],
      ['patient','Blackout · five more updates','surface_patient',files[50]],
      ['bothaxes','Blackout · two crossing axes','surface_axes',files[51]],
      ['sparse','Blackout · short sightings','surface_sparse',files[52]],
      ['rapidspin','Blackout · 0.6 seconds per turn','surface_rapid',files[53]],
      ['finishcube','Cube · final steering','surface_finish',files[54]],
      ['reconsider','Cube · one more turn','surface_reconsider',files[55]],
      ['turnsearch','Cube · changed swims','surface_windows',files[56]],
      ['halfspin','Half-second turns','surface_pairs',files[57]],
      ['flank','Cube · early approach','surface_flank',files[58]],
      ['stride','Cube · wider angles','surface_stride',files[59]],
      ['cadence','Cube · translation prior','surface_cadence',files[60]],
      ['recross','Cube · recovery','surface_cross',files[61]],
      ['diagonal','Cube · diagonal timing','surface_diagonal',files[62]],
      ['peakturn','Cube · route comparison','surface_peak',files[63]],
      ['finalsteer','Cube · final steering','surface_polish',files[64]],
      ['slant','Cube · eight frames per turn','surface_slant',files[65]],
      ['entrychoice','Cube · entry choice','surface_entry',files[66]],
      ['inversefit','Cube · inverse approach','surface_inverse',files[67]]]){
      const group=document.createElement('optgroup')
      group.label=label
      for(const [key,s] of Object.entries(streams)){
        const run=s[arm], id=prefix+'-'+key
        pairs[id]=s
        const option=new Option(labels[key.split('-')[0]]+' · '+run.period+' s '+run.axis+(run.tilt==null?'':' '+run.tilt+'°'),id)
        option.dataset.period=run.period
        group.append(option)
      }
      shape.append(group)
      for(const link of document.querySelectorAll('[data-'+prefix+']')){
        link.onclick=()=>{shape.value=prefix+'-'+link.dataset[prefix];select()}
      }
    }
    const periodControl=document.getElementById('transfer-period')
    const modelControl=document.getElementById('transfer-model')
    function renderTransfer(){
      const prefix=modelControl.value
      const [group,a,b]={
        transfer:[files[23],'glimpse','rim_entry'],
        landing:[files[24],'rim_entry','landing'],
        joint:[files[25],'rim_entry','joint'],
        corner:[files[26],'rim_entry','corner'],
        arcback:[files[27],'rim_entry','return_arc'],
        flight:[files[28],'rim_entry','flight'],
        hull:[files[29],'rim_entry','hull_plan'],
        validation:[files[30],'rim_entry','hull_plan'],
        refined:[files[31],'hull_plan','hull_refine'],
        stereo:[files[32],'hull_refine','hull_outline'],
        rolling:[files[33],'hull_outline','hull_rolling'],
        calibration:[files[34],'hull_rolling','hull_calibrated'],
        windowed:[files[35],'hull_fast2','hull_return'],
        unseen:[files[36],'hull_fast2','hull_return'],
        choice:[files[37],'hull_return','hull_windows'],
        stress:[files[38],'hull_return','hull_windows'],
        pose:[files[39],'hull_history','hull_pose'],
        ranked:[files[40],'hull_pose','hull_ranked'],
        recheck:[files[41],'hull_ranked','hull_update'],
        guarded:[files[42],'hull_ranked','hull_guarded'],
        surfaces:[files[43],'surface_plan','surface_sync'],
        profiles:[files[44],'glimpse','surface_plan'],
        spikes:[files[45],'surface_sync','spike_margin'],
        rapidturn:[files[46],'spike_margin','surface_quick'],
        retryturn:[files[47],'surface_quick','surface_turn'],
        blinddense:[files[48],'surface_fit','surface_dense'],
        clearance:[files[49],'surface_dense','surface_clearance'],
        patient:[files[50],'surface_clearance','surface_patient'],
        bothaxes:[files[51],'surface_clearance','surface_axes'],
        sparse:[files[52],'surface_axes','surface_sparse'],
        rapidspin:[files[53],'surface_sparse','surface_rapid'],
        finishcube:[files[54],'surface_rapid','surface_finish'],
        reconsider:[files[55],'surface_finish','surface_reconsider'],
        turnsearch:[files[56],'surface_reconsider','surface_windows'],
        halfspin:[files[57],'surface_windows','surface_pairs'],
        flank:[files[58],'surface_pairs','surface_flank'],
        stride:[files[59],'surface_flank','surface_stride'],
        cadence:[files[60],'surface_stride','surface_cadence'],
        recross:[files[61],'surface_cadence','surface_cross'],
        diagonal:[files[62],'surface_flank','surface_diagonal'],
        peakturn:[files[63],'surface_diagonal','surface_peak'],
        finalsteer:[files[64],'surface_peak','surface_polish'],
        slant:[files[65],'surface_burst','surface_slant'],
        entrychoice:[files[66],'surface_slant','surface_entry'],
        inversefit:[files[67],'surface_entry','surface_inverse']
      }[prefix]
      const periods=new Set(Object.values(group).map(pair=>pair[b].period))
      for(const option of periodControl.options)option.disabled=!periods.has(Number(option.value))
      if(!periods.has(Number(periodControl.value)))periodControl.value=periods.has(1.1)?'1.1':Math.max(...periods).toFixed(1)
      const rows=document.getElementById('transfer-rows')
      rows.replaceChildren()
      const mixed=prefix==='surfaces'||prefix==='profiles'||prefix==='rapidturn'||prefix==='blinddense'||prefix==='clearance'||prefix==='bothaxes'||prefix==='sparse'||prefix==='rapidspin'
      const plot=rows.closest('.transfer-plot')
      plot.classList.toggle('mixed',mixed)
      plot.querySelector('.transfer-line span').textContent=mixed?'Target':'Tilt'
      let before=0,after=0
      const percent=v=>(Math.min(v,60)*100/60)+'%'
      for(const [key,pair] of Object.entries(group)){
        const from=pair[a],to=pair[b]
        if(to.period!==Number(periodControl.value))continue
        before+=Number(from.terminal==='paint')
        after+=Number(to.terminal==='paint')
        const link=document.createElement('a')
        link.className='transfer-line'
        link.href='#duel'
        link.onclick=()=>{shape.value=prefix+'-'+key;select()}
        const label=document.createElement('span')
        label.textContent=to.axis+(to.tilt==null?'':' '+to.tilt+'°')
        if(mixed){
          const mesh=document.createElement('strong')
          mesh.textContent=labels[key.split('-')[0]]
          label.prepend(mesh,document.createElement('br'))
        }
        const track=document.createElement('div')
        track.className='transfer-range'
        const line=document.createElement('i')
        line.style.left=percent(Math.min(from.angle,to.angle))
        line.style.width=percent(Math.abs(Math.min(from.angle,60)-Math.min(to.angle,60)))
        if(from.angle!=null&&to.angle!=null)track.append(line)
        for(const run of [from,to]){
          if(run.angle==null)continue
          const marker=document.createElement('span')
          marker.style.left=percent(run.angle)
          marker.className=run.terminal==='paint'?'hit':'miss'
          track.append(marker)
        }
        const score=document.createElement('span')
        const result=run=>run.terminal==='timeout'?'Timeout':run.angle.toFixed(2)+'°'
        score.textContent=result(from)+' → '+result(to)
        link.setAttribute('aria-label','Replay '+label.textContent+', '+score.textContent+', '+(to.terminal==='paint'?'hit':'miss'))
        link.append(label,track,score)
        rows.append(link)
      }
      const n=rows.children.length
      const fresh=prefix==='stress'||prefix==='unseen'||prefix==='validation'||(prefix==='flight'&&Number(periodControl.value)===.8)
      document.getElementById('transfer-tally').textContent=(fresh?'Separate starts · ':'Painted first touches · ')+before+'/'+n+' → '+after+'/'+n
    }
    if(periodControl&&modelControl){
      periodControl.onchange=modelControl.onchange=renderTransfer
      for(const button of document.querySelectorAll('[data-compare-shapes]')){
        button.onclick=()=>{
          modelControl.value=button.dataset.compareShapes
          periodControl.value=button.dataset.seconds
          renderTransfer()
        }
      }
      renderTransfer()
    }
    document.getElementById('watch-entry').onclick=()=>{shape.value='entry-cube-613294379';select()}
    for(const link of document.querySelectorAll('[data-cube]')){
      link.onclick=()=>{shape.value='aligned-cube-'+link.dataset.cube;select()}
    }
    document.getElementById('watch-rapid').onclick=()=>{shape.value='new-cube-1150357397';select()}
    for(const [id,key] of [['inbound','cube-778428184'],['rim','cylinder-1518604590'],['early','cylinder-1097845537']]){
      el(id).onclick=()=>{shape.value='new-'+key;select()}
    }
    document.getElementById('watch-slow').onclick=()=>el('slow').click()
    document.getElementById('watch-inbound').onclick=()=>el('inbound').click()
    document.getElementById('watch-early').onclick=()=>el('early').click()
    el('view').hidden=false
    select()
    shape.disabled=false
    el('status').hidden=true
  }catch{
    el('view').hidden=true
    el('status').textContent='Could not load the paired swims. '
    const retry=document.createElement('button')
    retry.textContent='Try again'
    retry.onclick=load
    el('status').append(retry)
  }
}
load()
