'use strict'

const PassageView=(()=>{
 const $=id=>document.getElementById(id)
 function sync(){
  $('basins25').hidden=!strait
  if(!strait)return
  if(strait.ocean){
   for(const id of ['west25','east25','reach37','basin65'])$(id).hidden=true
   $('basins25').classList.add('wide')
   return status()
  }
  const menu=$('basin65'),outer=strait.basins.length>3
  menu.hidden=!outer
  if(outer){
   if(menu.length!==strait.basins.length)menu.replaceChildren(...strait.basins.map(({basin},i)=>new Option((i+1)+' · '+basin.name,i)))
   menu.value=String(live97?.active?live97.focus:strait.focus)
  }
  $('west25').hidden=$('east25').hidden=outer
  $('reach37').hidden=outer||!strait.reach
  $('basins25').classList.toggle('wide',!!strait.reach)
  $('reach37').setAttribute('aria-pressed',strait.focus===2)
  $('west25').setAttribute('aria-pressed',strait.focus===0)
  $('east25').setAttribute('aria-pressed',strait.focus===1)
  status()
 }
 function status(){
  if(!strait)return
  if(strait.ocean)return OceanView.status(live97?.view()??p)
  if(strait.reach){$('tide25').textContent='Map ↗';return}
  const flow=strait.basins[0].basin.flow
  $('tide25').textContent=!strait.open?'Closed':Math.abs(flow)<.35?'Slack':flow>0?'Tide →':'← Tide'
 }
 function draw(pool,pose,w,h,ratio,portrait){
  const canvas=$('flow25')
  canvas.hidden=!pool.basin||portrait||pool.basin.id!=null
  if(canvas.hidden)return
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const g=canvas.getContext('2d'),m=pool.basin
  g.setTransform(ratio,0,0,ratio,0,0);g.clearRect(0,0,w/ratio,h/ratio)
  drawGate(g,m,pool,pose,w,h,ratio)
  if(m.branch)drawGate(g,m.branch,pool,pose,w,h,ratio)
 }
 function drawGate(g,m,pool,pose,w,h,ratio){
  g.lineWidth=1
  const radius=m.radius??Passage.radius
  const active=Math.abs(m.flow)>=.35
  const color=active?(m.flow>0?'#ffe595':'#9efcff'):'#d6f6ed'
  const point=(angle,r,z)=>pose.project({x:m.x+r*Math.cos(angle),y:m.y+r*Math.sin(angle),z:m.z+z})
  function path(points){
   g.beginPath()
   for(const pt of points)g.lineTo(pt.x,pt.y)
   g.stroke()
  }
  g.strokeStyle=g.fillStyle=color
  g.globalAlpha=active ? .54:.23
  g.setLineDash([4,5])
  // Trace the same cylindrical volume in the side, overhead and orbit cameras.
  for(const z of [-Passage.halfDepth,Passage.halfDepth])
   path(Array.from({length:65},(_,k)=>point(k*Math.PI/32,radius,z)))
  for(const s of [-1,1]){
   const a=Math.atan2(pose.right[1],pose.right[0])
   path([-1,1].map(d=>point(a,s*radius,d*Passage.halfDepth)))
  }
  if(!active)return
  g.setLineDash([])
  g.lineWidth=1.6
  const center=pose.project(m)
  const halo=g.createRadialGradient(center.x,center.y,0,center.x,center.y,Math.max(1,pose.sx*116))
  halo.addColorStop(0,color+'55');halo.addColorStop(1,color+'00')
  g.fillStyle=halo;g.fillRect(0,0,w/ratio,h/ratio)
  for(let i=0;i<44;i++){
   const u=(i*.618+pool.t/80)%1
   const r=m.flow>0?121-91*u:30+91*u
   const angle=i*2.4,z=32*Math.sin(i*1.7)
   g.globalAlpha=Math.abs(m.flow)*Math.sin(u*Math.PI)
   path([point(angle,r,z),point(angle,r+9,z)])
  }
 }
 function visit(i,animal){
  if($('languageLab').open)$('languageLab').close()
  focusBasin(i,animal)
  deck.navigate(animal?'inspect':'observe')
  save()
 }
 const count=(n,word)=>n+' '+word+(n===1?'':'s')
 function map(pool,i){
  const m=pool.basin,button=document.createElement('button')
  const canvas=document.createElement('canvas')
  canvas.width=W;canvas.height=720
  const g=canvas.getContext('2d')
  const bg=g.createLinearGradient(0,0,W,720)
  bg.addColorStop(0,['#1c615e','#245260','#867036','#534676','#228063'][i]);bg.addColorStop(1,'#071d30')
  g.fillStyle=bg;g.fillRect(0,0,W,720)
  function dot(o,r,color,outline){
   g.beginPath();g.arc(o.x,o.y,r,0,Math.PI*2)
   g.fillStyle=color;g.fill()
   if(outline){g.lineWidth=4;g.strokeStyle=outline;g.stroke()}
  }
  for(const bed of pool.forest.beds)dot(bed,bed.radius,'#a4e59c21','#bde87753')
  for(const [x,y,r] of Habitat.rocks)dot({x,y},r,'#06152a88')
  const terrain=pool.ledges?.relief
  if(terrain)for(const [x,y,z,a,b] of terrain.forms){
   g.fillStyle='rgba('+terrain.color.map(x=>Math.round(255*x)).join(',')+',.71)'
   g.beginPath();g.ellipse(x,y,a,b,0,0,7);g.fill()
  }
  if(pool.ledges)for(const wall of pool.ledges.walls){
   g.fillStyle=wall.band?'#d8956e':'#63d7bf'
   g.fillRect(wall.x-13,wall.y-106,26,212)
  }
  for(const s of m.springs||[])dot(s,100,'#ffca5529','#ffd166')
  for(const gate of m.branch?[m,m.branch]:[m])dot(gate,gate.radius??Passage.radius,'#ffd78a33','#ffe595')
  for(const c of pool.cells)dot(c,c.trips?13:9,pool.predation&&c.hunter?'#ff946d':'#c5ffee',c.trips?'#ffe595':null)
  const title=document.createElement('strong')
  title.textContent=m.name+' ↗'+(terrain?' · '+terrain.name:'')
  button.append(canvas,title,pool.cells.length+' alive · '+count(pool.cells.filter(c=>c.trips).length,'traveler'))
  button.setAttribute('aria-pressed',p===pool)
  button.onclick=()=>visit(i)
  return button
 }
 function refresh(){
  $('guide65').textContent=strait?.basins.length===5?
   'Follow the tide east from Amber Reach. Violet Narrows winds through dark kelp. Beyond it, a spring lifts swimmers into the bright shallows of Jade Banks. Pick a map to visit.' :
   'Your current sea is unchanged. A new five-basin sea adds Violet Narrows and Jade Banks, giving the same founding school two thirds more water. Setup opens a preview of the settings.'
  $('start25').hidden=!!strait;$('living25').hidden=!strait
  if(!strait){
   $('old25').textContent=p.column?'Keep the current population and add a second basin with 54 founders. This also enables the combined brain and place memory where missing.':'Set up a water column to connect two basins.'
   $('add25').hidden=!p.column
   return
  }
  const w=strait,[a,b]=w.basins,flow=a.basin.flow
  $('charts25').replaceChildren(...w.basins.map(map))
  $('charts25').classList.toggle('wide',!!w.reach)
  $('expand37').hidden=!!w.reach||(a.orchard?a.orchard.mode!=='return':a.ledges?.mode!=='recall')
  $('newGardens37').hidden=!!a.orchard
  $('springs37').hidden=!w.reach
  $('amber37').hidden=w.basins.length>3
  if(w.reach){
   const tide=(v,left,right)=>Math.abs(v)<.35?left+' ↔ '+right+' slack':v>0?left+' → '+right:right+' → '+left
   const outer=w.basins.length>3
   $('heading25').textContent=w.open?(outer?'Four passages':'Two passages'):'Passages closed'
   $('gate25').textContent=w.open?(outer?'Close all':'Close both'):(outer?'Open all':'Open both')
   $('currents37').textContent=w.open?w.basins.slice(1).map((pool,i)=>{
    const left=w.basins[i].basin
    return tide(-pool.basin.flow,left.name.split(' ').at(-1),pool.basin.name.split(' ').at(-1))
   }).join('  ·  '):'The basins are isolated.'
   $('forecast25').textContent='Choose a basin to visit. Gold outlines mark passages and traveling fish. Amber circles mark rising water. Coral dots are hunters.'
   $('totals25').textContent=count(w.travelers,'traveler')+' · '+w.traffic[0]+' Reef → Sound · '+w.traffic[1]+' Sound → Reef · '+w.traffic[2]+' Sound → Reach · '+w.traffic[3]+' Reach → Sound · '+
    (outer?w.traffic[4]+' Reach → Narrows · '+w.traffic[5]+' Narrows → Reach · '+w.traffic[6]+' Narrows → Banks · '+w.traffic[7]+' Banks → Narrows · ':'')+count(w.returns,'homecoming')+' · '+count(w.hunters,'predator crossing')
  }else{
   const slack=Math.abs(flow)<.35
   $('heading25').textContent=!w.open?'Passage closed':slack?'Slack water':flow>0?'Reef → Sound':'Sound → Reef'
   $('gate25').textContent=w.open?'Close passage':'Open passage'
   $('forecast25').textContent='Choose a basin to visit. Coral dots are predators. Gold rings mark travelers and the passage. '+(w.open?'Flow is at '+Math.round(Math.abs(flow)*100)+'% of peak.':'The two basins are isolated.')
   $('totals25').textContent=count(w.travelers,'traveler')+' · '+w.traffic[0]+' to the sound · '+w.traffic[1]+' to the reef · '+
    count(w.returns,'return trip')+' · '+count(w.hunters,'predator crossing')
  }
  const log=$('events25')
  log.replaceChildren()
  if(!w.events.length)log.textContent='No crossings yet. Try 16× to watch the tide turn.'
  for(const e of w.events){
   const row=document.createElement('div')
   row.className='row'
   row.textContent='Day '+(e.t/100).toFixed(2)+' · #'+e.id+(e.hunter?' hunter':' grazer')+' → '+w.basins[e.to??1-e.from].basin.name+' · '+Math.round(e.z)+' m'
   const i=w.basins.findIndex(q=>q.cells.some(c=>c.id===e.id))
   if(i>=0){
    const follow=document.createElement('button')
    follow.textContent='Follow #'+e.id
    follow.onclick=()=>visit(i,w.basins[i].cells.find(c=>c.id===e.id))
    row.append(follow)
   }
   log.append(row)
  }
 }
 function start(reload){
  $('basin65').onchange=()=>visit(+$('basin65').value)
  $('spawn65').onclick=()=>{
   $('languageLab').close();$('reset').click()
   $('regime').value='column';$('system21').value='combined'
   $('regime').dispatchEvent(new Event('change'))
   $('size65').value='5';options38();$('size65').focus()
  }
  $('west25').onclick=()=>visit(0)
  $('east25').onclick=()=>visit(1)
  $('reach37').onclick=()=>visit(2)
  $('add37').onclick=()=>{
   configureColumn('v37')
   sync();reload();render();save()
  }
  $('add25').onclick=()=>{configureColumn('v25');sync();reload();render();save()}
  $('gate25').onclick=()=>{
   strait.open=!strait.open
   Passage.tide(strait)
   sync();refresh();render();save()
  }
 }
 return {sync,status,draw,start,refresh,visit}
})()
