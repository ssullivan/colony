'use strict'

// Chart the paused world. All coordinates and population records are
// observations of the simulation. Looking at a place never wakes it.
const OceanView=(()=>{
 const colors=['#fa9d75','#7dd58e','#d8bf85','#ac9dee','#b7dd77','#7edafa','#50c9a3','#ffc65a']
 const count=(n,label)=>n+' '+label+(n===1?'':'s')
 const layers=['Habitat','Swimmers','Families','Food','Crossings']
 let layer=0,chosen
 function status(pool){
  const m=pool.basin
  $('tide25').textContent=Frontier.coord(m.id)+' · '+m.name+'  /  '+(pool.explored99??Object.keys(strait.ocean.visited).length)+' explored ↗'
 }
 function start(){
  document.body.classList.add('expedition')
  const q=$('question')
  q.querySelector('h1').innerHTML=OceanThinking==='planning'?'Can I find<br><em>a way around?</em>':
   OceanThinking==='oneStroke'?'Just one stroke<br><em>ahead?</em>':OceanThinking==='deliberate'?'What will my<br><em>next move cost?</em>':
   OceanThinking==='noReview'?'What if I<br><em>skip feedback?</em>':p.life100?.depth===4?'One look<br><em>or four?</em>':'Can hunters<br><em>adapt?</em>'
  if(DietView.labels[OceanThinking]){
   q.querySelector('small').textContent=DietView.labels[OceanThinking]
   q.querySelector('h1').innerHTML=['motivation','noReward','inherited'].includes(OceanThinking)?'What do I<br><em>want?</em>':
    ['imagine','scrambled'].includes(OceanThinking)?'What if I<br><em>turn?</em>':
    OceanThinking.startsWith('world')?'What happens<br><em>after I move?</em>':
    OceanThinking==='plastic'?'Can I learn<br><em>how to think?</em>':OceanThinking==='bus'?'What will I<br><em>feel next?</em>':
    OceanThinking.startsWith('workspace')?'What should<br><em>I remember?</em>':'Should I<br><em>think again?</em>'
  }
  else q.querySelector('small').textContent='Colony · Ocean'
  $('reflect111').remove()
  $('sail99').href='./';$('sail99').textContent='Five-basin lab ↗'
  $('radio21').hidden=true
  const trigger=$('modes').lastElementChild
  trigger.textContent='Chart'
  $('tide25').setAttribute('aria-label','Show ocean chart')
  trigger.onclick=$('tide25').onclick=()=>{
   chosen=p.basin.id;draw();$('chart99').showModal()
  }
  const dialog=document.createElement('dialog')
  dialog.id='chart99';dialog.setAttribute('aria-labelledby','title99')
  dialog.innerHTML='<header><h2 id="title99">Ocean chart</h2><form method="dialog"><button>Close ×</button></form></header>'+
   '<p id="count99"></p><nav aria-label="Chart layer"></nav><div class="map99"><canvas width="1280" height="610" id="map99" aria-label="Explored ocean. Choose a place below to inspect it."></canvas></div>'+
   '<p id="key99"></p><div class="row"><select id="place99" aria-label="Explored water"></select><button id="visit99">Visit →</button></div>'+
   '<p id="stats99"></p><div id="follow99"></div><details><summary>Recent crossings</summary><ol id="log99"></ol></details>'+
   '<footer><form method="get"><input type="hidden" name="ocean" value="1"><label>Ocean seed <input id="seed99" name="seed" maxlength="40" required></label> '+
   '<select id="thinking101" name="thinking" aria-label="Transformer passes"><option value="loop">Two passes</option><option value="once">One pass</option><option value="planning">Plan · 24 strokes</option><option value="oneStroke">Control · one stroke</option><option value="deliberate">Deliberate · forecast moves</option><option value="noReview">Control · no return signal</option><option value="trained">Adaptive · trained</option><option value="shuffled">Adaptive · shuffled</option><option value="adaptive">Adaptive · random</option><option value="fixedGate">Frozen gate</option><option value="blindGate">Gate without forecasts</option><option value="swarm">No transformer</option></select> '+
   '<button>Open seed</button></form><a href="./">Five-basin lab ↗</a></footer>'
  document.body.append(dialog)
  $('seed99').value=OceanSeed
  DietView.options($('thinking101'))
  $('thinking101').value=OceanThinking
  $('prey100').value=OceanThinking
  for(const [i,label] of layers.entries()){
   const button=document.createElement('button')
   button.textContent=label
   button.onclick=()=>{layer=i;draw()}
   dialog.querySelector('nav').append(button)
  }
  $('place99').onchange=e=>{chosen=+e.target.value;draw()}
 }
 function draw(){
  const {ocean:o,basins,events}=strait
  const all=basins.concat(Object.values(o.rest)).sort((a,b)=>a.basin.id-b.basin.id)
  const title=m=>Frontier.coord(m.id)+' · '+m.name
  const total=basins.reduce((n,b)=>n+b.cells.length,0)
  $('count99').textContent='Paused  ·  '+all.length+' / 512 explored  ·  '+count(total,'swimmer')+'  ·  '+count(o.moves,'crossing')+'  ·  '+count(strait.returns,'homecoming')
  document.querySelectorAll('#chart99 nav button').forEach((b,i)=>b.setAttribute('aria-pressed',layer===i))
  const c=$('map99'),g=c.getContext('2d')
  const delta=(v,n)=>v-n*Math.round(v/n)
  const x=id=>delta(id%32-16,32),y=id=>delta(Math.floor(id/32)-8,16)
  const span=Math.max(3,...all.map(b=>Math.max(Math.abs(x(b.basin.id))*2+1,Math.abs(y(b.basin.id))*2+1)))
  const scale=586/span
  const X=id=>640+2*scale*x(id),Y=id=>305+scale*y(id)
  g.clearRect(0,0,c.width,c.height)
  g.strokeStyle='#93e7d322';g.lineWidth=1.4
  for(let i=-19;i<=19;i++){
   g.beginPath()
   for(let j=0;j<=1280;j+=8)g.lineTo(j,305+i*21+19*Math.sin(j*.014+i*.18)+10*Math.sin(j*.023+i*.6))
   g.stroke()
  }
  function dot(u,v,r,color){
   g.fillStyle=color;g.beginPath();g.arc(u,v,r,0,Math.PI*2);g.fill()
  }
  for(const b of all){
   const m=b.basin,id=m.id,u=X(id),v=Y(id)
   const color=colors[m.kind],glow=g.createRadialGradient(u,v,0,u,v,scale*1.38)
   glow.addColorStop(0,color+'65');glow.addColorStop(1,color+'00')
   g.fillStyle=glow;g.fillRect(u-1.4*scale,v-1.4*scale,2.8*scale,2.8*scale)
   if(layer===0){
    for(const [a,h,,r,s] of b.ledges.relief.forms){
     g.fillStyle=color+'90';g.beginPath()
     g.ellipse(u+scale*(a/720-1),v+scale*(h/720-.5),r*scale/720,s*scale/720,0,0,Math.PI*2);g.fill()
    }
    for(const a of b.forest.beds)dot(u+scale*(a.x/720-1),v+scale*(a.y/720-.5),a.radius*scale/720,'#aeffb377')
   }
   const objects=layer===3?b.food:layer===1||layer===2?b.cells:[]
   for(const a of objects)dot(u+scale*(a.x/720-1),v+scale*(a.y/720-.5),layer===3?2.4:5,
    layer===3?a.pod?.mysid?'#ff8e73':a.pod?'#6ce9ff':'#ffe698':layer===1?a.hunter?'#ff917e':'#d1ffff':'hsl('+((parseInt(String(a.root).split('-').pop())*137)%360)+' 90% 72%)')
  }
  if(layer===4)for(const [pair,n] of Object.entries(o.paths)){
   const [a,b]=pair.split('-').map(Number)
   if(Math.abs(x(a)-x(b))>1||Math.abs(y(a)-y(b))>1)continue
   g.beginPath();g.moveTo(X(a),Y(a));g.lineTo(X(b),Y(b))
   g.strokeStyle='#ffdf8a';g.lineWidth=2+Math.min(10,Math.sqrt(n)*2);g.stroke()
  }
  for(const b of all){
   const m=b.basin,id=m.id,u=X(id),v=Y(id),on=chosen===id
   if(on){g.strokeStyle='#e5ffcb';g.lineWidth=3;g.strokeRect(u-scale+2,v-scale/2+2,2*scale-4,scale-4)}
   if(scale<42&&!on)continue
   const label=scale<80||innerWidth<550?Frontier.coord(id):Frontier.coord(id)+' · '+(layer===0?Frontier.kinds[m.kind]:layer===3?b.food.length+' food':layer===4?count(o.visited[id].visits,'visit'):b.cells.length+' fish')
   g.font='bold '+Math.min(innerWidth<550?40:26,scale*.23)+'px Arial';g.textAlign='center'
   g.lineWidth=6;g.strokeStyle='#062537';g.strokeText(label,u,v+scale*.34,scale*1.9)
   g.fillStyle=b.cells.length?'#f3fff8':'#a7c0c7';g.fillText(label,u,v+scale*.34,scale*1.9)
  }
  c.onclick=e=>{
   const r=c.getBoundingClientRect()
   const hit=all.find(b=>Math.abs((e.clientX-r.left)*1280/r.width-X(b.basin.id))<scale&&Math.abs((e.clientY-r.top)*610/r.height-Y(b.basin.id))<scale/2)
   if(hit){chosen=hit.basin.id;draw()}
  }
  $('key99').textContent=['Reef contours and green kelp beds. Select a place to see who lives there.','Pale dots are grazers. Coral dots are hunters.','Each founding line has a color. Follow a swimmer below.','Cyan dots are copepods, coral dots are mysids and gold dots are other food.','Wider paths mark frequent crossings. The log gives the direction.'][layer]
  $('place99').replaceChildren(...all.map(b=>new Option(title(b.basin),b.basin.id)))
  $('place99').value=String(chosen)
  const pool=all.find(b=>b.basin.id===chosen),m=pool.basin
  function visit(animal){
   $('chart99').close();focusBasin(basins.indexOf(pool),animal)
   deck.navigate(animal?'inspect':'observe');save()
  }
  $('visit99').disabled=!pool.cells.length
  $('visit99').onclick=()=>visit(null)
  $('stats99').textContent=Frontier.kinds[m.kind]+'  ·  '+pool.forest.beds.length+' kelp beds  ·  '+pool.food.length+' food  ·  '+(pool.web.mysids?pool.food.filter(f=>f.pod?.mysid).length+' mysids  ·  ' :'')+pool.web.shoal.fish.length+' silvers  ·  '+(pool.cells.length?count(pool.cells.length,'swimmer'):'Resting since tick '+pool.t+' · last known stock')
  $('follow99').replaceChildren(...pool.cells.map(a=>{
   const b=document.createElement('button')
   b.textContent='Follow '+(a.hunter?'hunter':'grazer')+' #'+a.id
   b.onclick=()=>visit(a);return b
  }))
  $('log99').replaceChildren(...events.map(e=>{
   const li=document.createElement('li')
   li.textContent='Tick '+e.t+' · #'+e.id+' · '+Frontier.coord(e.from)+' → '+Frontier.coord(e.to)
   return li
  }))
 }
 return {start,status}
})()
