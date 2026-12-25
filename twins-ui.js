'use strict'
const TwinView=(()=>{
 const $=id=>document.getElementById(id)
 const pct=v=>Math.round(v*100)+'%'
 const words=['Plankton','Amber','Pearl']
 const colors=['#9deda9','#ffca75','#ffa4de']
 let result,fish,side=-1,odor=0
 function refresh(){
  const menu=$('fish40')
  menu.replaceChildren()
  if(p.pain)for(const c of p.cells.slice().sort((a,b)=>Number(!!a.hunter)-Number(!!b.hunter)))if(c.temporal.g.type===4)
   menu.add(new Option((c.hunter?'Hunter':'Grazer')+' #'+c.id,c.id))
  if(menu.length&&selected?.temporal?.g.type===4&&p.cells.includes(selected))menu.value=selected.id
  $('invite40').hidden=!!menu.length
  $('active40').hidden=!menu.length
  $('mode40').value=p.warning?.mode??'off'
 }
 function show(){
  refresh()
  if(!$('fish40').length)return
  run()
 }
 function run(){
  fish=p.cells.find(c=>c.id===+$('fish40').value)
  if(!fish)return
  result=Twins.compare(p,fish,{side,mode:$('test40').value})
  render()
 }
 function render(){
  const lesion=$('erase40').value,r=result.rows[lesion]
  $('a40').setAttribute('aria-pressed',odor===0)
  $('b40').setAttribute('aria-pressed',odor===1)
  $('setup40').textContent='Every copy smelled A and B. Two felt one tap on the '+(side<0?'left':'right')+
   ' flank. After 160 quiet ticks, the scent returns without the tap.'
  const lanes=$('lanes40')
  lanes.replaceChildren()
  const labels=[lesion==='transfer'?'Transfer':'Tap with A','No tap','Tap with B']
  for(const [i,pair] of r.entries()){
   const a=pair[odor],card=document.createElement('div')
   const tone=['#ffb87e','#a3f5cc','#afc3ff'][i]
   card.style.color=tone
   const angle=65*a.turn
   const text=Math.abs(a.turn)<.005?'Neutral':pct(Math.abs(a.turn))+(a.turn>0?' right':' left')
   card.innerHTML='<b>'+labels[i]+'</b><svg viewBox="0 0 180 170" aria-hidden="true">'+
    '<path d="M20 73 A77 77 0 0 1 160 73 M90 29V18 M90 40V124" fill="none" stroke="#abcaca" stroke-opacity=".45" stroke-dasharray="4 4"/>'+
    '<g transform="rotate('+angle+' 90 102)" fill="currentColor">'+
    '<path d="M90 19L80 34H87V55H93V34H100Z"/>'+
    '<path d="M83 90Q49 131 83 111M97 90Q131 131 97 111M90 125Q88 134 70 152L90 146L110 152Q92 134 90 125" opacity=".8"/>'+
    '<path d="M90 138C86 117 70 106 74 79Q77 55 90 54Q103 55 106 79C110 106 94 117 90 138"/>'+
    '<g fill="#092631"><circle cx="82" cy="68" r="3.8"/><circle cx="98" cy="68" r="3.8"/></g>'+
    '<path d="M76 80Q90 90 104 80M78 92Q90 102 102 92" fill="none" stroke="#123f48" stroke-opacity=".45" stroke-width="3"/></g></svg>'+
    '<strong>'+text+'</strong><small>Alert '+pct(a.risk)+'</small>'
   lanes.append(card)
  }
  const delta=r[0][odor].turn-r[1][odor].turn
  $('effect40').textContent='First copy minus neutral · '+(delta>0?'+':'')+delta.toFixed(4)+' turn units. Positive means right.'
  $('audit40').textContent='Before erasure · '+result.episodes.join(' / ')+' dream neurons in these three brains.'
  const weights=r[0][odor].gate
  $('gate40').textContent=weights?'First copy · proximity '+pct(weights[0])+' · scent '+pct(weights[1])+' · episode '+pct(weights[2]):
   'Only surface cues are available in this readout. There is no surface nearby.'
  const live=p.warning&&decide(p,fish).warning
  $('liveRisk40').textContent=live?.gate?'Current stroke · proximity '+pct(live.gate[0])+' · scent '+pct(live.gate[1])+' · episode '+pct(live.gate[2])+
   (p.warning.mode==='calibrated'?' · response scale '+pct(live.scale):'')+' · strongest warning '+pct(live.peak):''
  const m=fish.warning
  $('state40').textContent='Swimmer #'+fish.id+' · '+(m?m.turns+' anticipatory strokes · '+m.context.events.length+' stored events.':'Contact prediction is off.')+
    (p.pain.mode!=='local'?' Choose local signals in the body map to activate predictions.':'')
 }
 function beds(){
  const active=!!p.grounds
  $('active39').hidden=!active
  $('add39').hidden=active||!p.pain||!!p.reef86
  $('invite39').textContent=p.reef86?'This sea has the Living Reef. Choose Learning grounds in a new pond to run this earlier experiment.':active?'Production uses existing food slots. A persistent scent marks each bed in the scented setting.':
   p.pain?'This sea uses ordinary drift. Starting the grounds changes where some future food matures.':'Start a Combined sea or add body signals in the body map.'
  if(!active)return
  const menu=$('basin39')
  menu.replaceChildren()
  for(const b of strait.basins)menu.add(new Option(b.basin.name,b.basin.i))
  menu.value=strait.focus
  choices()
 }
 function pool(){return strait.basins[+$('basin39').value]}
 function choices(){
  const q=pool(),menu=$('bed39')
  menu.replaceChildren()
  q.grounds.beds.forEach((b,i)=>menu.add(new Option(Regions.sites[Math.floor(i/3)][0]+' · '+words[b.kind],i)))
  chart()
 }
 function chart(){
  const q=pool(),sys=q.grounds,id=+$('bed39').value,b=sys.beds[id]
  $('name39').textContent=Grounds.names[sys.mode]
  const map=$('map39')
  let svg='<path d="M160 0V360M320 0V360M0 180H480" stroke="#5a9e9e" stroke-opacity=".5" stroke-dasharray="4 5"/>'
  const dot=(o,r,fill,line='none')=>'<circle cx="'+o.x/2+'" cy="'+o.y/2+'" r="'+r+'" fill="'+fill+'" stroke="'+line+'" stroke-width="2"/>'
  for(const [x,y,r] of Habitat.rocks)svg+=dot({x,y},r/2,'#153540')
  for(const w of q.ledges.walls)svg+='<rect x="'+(w.x/2-6)+'" y="'+(w.y/2-53)+'" width="12" height="106" rx="4" fill="#28505a"/>'
  const stocks=sys.beds.map((_,i)=>q.food.filter(f=>f.ground===i).length)
  for(const [i,o] of sys.beds.entries()){
   const color=colors[o.kind]
   svg+='<g data-bed="'+i+'" style="cursor:pointer">'+dot(o,13+o.scent*9,color+'20')+dot(o,8,stocks[i]?color:'#0a2834',color)+'</g>'
  }
  for(const c of q.cells)svg+=dot(c,2.2,'white')
  map.innerHTML=svg+dot(b,18,'none','#fff')
  $('stock39').textContent=stocks[id]+' available · '+(b.reserve?'stocked':'waiting for supply')+' · next release window in '+(b.next-q.t)+' ticks · repeats every '+b.period+'.'
  $('record39').textContent='Basin total · '+sys.caught+' caught = '+sys.pending+' growing + '+sys.released+' released. '+sys.eaten+' eaten, including '+sys.returns+' later harvests after leaving.'
 }
 function start(tab){
  for(const [k,v] of Object.entries(Twins.cuts))$('erase40').add(new Option(v,k))
  for(const [k,v] of Object.entries(Warning.modes)){
   for(const id of ['mode40','warn40','test40'])$(id).add(new Option(v,k))
  }
  $('warn40').value='off'
  $('fish40').onchange=$('test40').onchange=run
  $('erase40').onchange=render
  $('side40').onclick=()=>{side=-side;run()}
  $('a40').onclick=()=>{odor=0;render()}
  $('b40').onclick=()=>{odor=1;render()}
  $('reset40').onclick=()=>{$('erase40').value='intact';render()}
  $('mode40').onchange=()=>{
   const mode=$('mode40').value
   Warning.enable(strait,mode)
   for(const q of strait.basins)q.warning.mode=mode
   update();save();render()
  }
  $('map40').onclick=()=>{PainView.refresh();tab('body38')}
  $('grounds40').onclick=()=>tab('beds39')
  $('twins39').onclick=()=>tab('twins40')
  $('add39').onclick=()=>{Grounds.enable(strait);beds();update();save();deck.draw()}
  $('bed39').onchange=chart
  $('basin39').onchange=choices
  $('map39').onclick=e=>{
   const marker=e.target.closest('[data-bed]')
   if(marker){$('bed39').value=marker.dataset.bed;chart()}
  }
 }
 return {start,show,refresh,beds}
})()
