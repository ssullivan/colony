'use strict'
const $=id=>document.getElementById(id),ctx=$('water').getContext('2d')
const names=['Speed','Sight','Agility']
let live97,strait=null
let p,selected,compared,paused=false,speed=1,previous=0,remainder=0,lastUI=0,lastSave=0
const voiceLab=new URLSearchParams(location.search).get('lab')==='voices'
const associationLab=new URLSearchParams(location.search).get('lab')==='associations'
function save(){
 if(live97?.active)return live97.save()
 if(!p||associationLab||voiceLab)return
 p.paused=paused;p.speed=speed
 PondStorage.write(strait||p,$('status'))
}
function inhabited(){
 return strait?strait.basins.some(b=>b.cells.length):!!p.cells.length
}
function focusBasin(i,animal=null){
 strait.focus=i
 p=strait.basins[i]
 selected=animal;compared=null
 sync()
}
function schoolSize(mode){
 return mode==='combined'&&$('size65').value==='5'?22:36
}
function configureColumn(mode,fresh=false){
 if(!p.column||!fresh)return
 const lab=associationLab||voiceLab
 Language.enable(p)
 Integrated.enable(p)
 Social.enable(p,'individual')
 Sea.enable(p)
 Body.enable(p)
 Expectations.enable(p,'selective')
 Places.enable(p,'landmarks')
 strait=Passage.connect(p,true,schoolSize(mode))
 Passage.expand(strait,schoolSize(mode))
 if($('size65').value==='5')Passage.extend(strait)
 Undertow.enable(strait)
 Judgment.enable(strait)
 Digestion.enable(strait,'trace')
 Plumes.enable(strait)
 Relearning.enable(strait,'ordered')
 Imagination.enable(strait)
 Silt.enable(strait)
 Foresight.enable(strait,'replay')
 Fanout.enable(strait)
 Tasting.enable(strait)
 Waters.enable(strait)
 Ledges.enable(strait,'recall',$('land70').checked&&($('spurs76').checked?'fork':true),!lab)
 for(const b of strait.basins)Kelp.garden(b)
 Orchards.enable(strait,'return')
 for(const b of strait.basins)b.navigation.outcomes=true
 Nursery.seed(strait,lab?'coast':$('life38').value)
 if(voiceLab)AssociationMemory.enable(strait)
 if(!lab&&$('land70').checked&&$('shores95').checked)Kelp.shores(strait)
 Longevity.begin(strait)
 Pleasure.enable(strait,$('pleasure63').value)
 if($('physics64').value!=='off')Hydro.enable(strait,$('physics64').value==='water',$('feel70').checked)
 if(p.hydro&&$('eyes67').value!=='off')Optic.enable(strait,$('eyes67').value)
 if(p.hydro?.optic)for(const b of strait.basins)b.navigation.trail=true
 if($('bank61').checked)Ledges.enableBank(strait)
 if(!lab)FoodWeb.enable(strait,{shoal:'learn'})
 Pain.enable(strait,$('pain38').value)
 if(!associationLab)Hunt.enable(strait)
 if(lab)Pursuit.enable(strait,'blend')
 if($('ground39').value==='living'){
  if(!associationLab)LivingReef.enable(strait)
 }else Grounds.enable(strait,$('ground39').value)
 if(!lab&&$('nestRule56').value==='free')FreeMarks.enable(strait)
 if($('choice43').value!=='off')Anemones.enable(strait,$('choice43').value)
 if(p.anemones&&$('habitat45').value==='garden')Thickets.plant(strait)
 if(p.anemones&&$('season44').value==='season')Turnover.cycle(strait)
 if(!lab){
  for(const b of strait.basins)LifeHistory.enable(b,'unified')
  Rivals.shared(Intercept.enable(Patient.enable(strait,'learn','learn'),108))
 }
 if(p.hydro&&$('dynamic82').checked)Liquid.enable(strait)
}
$('regime').add(new Option('The Water Column','column'))
$('regime').add(new Option('Age of Intelligence','intelligence'))
for(const [id,label] of Object.entries(changing.profiles))$('regime').add(new Option(label,id))
$('regime').add(new Option('Original habitat',''))
$('adopt').onclick=()=>{
 changing.enable(p,'intelligence')
 p.variants??=true;p.cohorts??={};p.adapt??=true
 sync()
 update();render();save()
}
const paintWater=setupWater()
let deck
const switches=['context','routes','attention','forecast','reinforce','seasons','signals','memory','currents']
for(const name of switches){
 $(name).onchange=()=>{
  p[name]=$(name).checked
  if(name==='forecast'||name==='attention')for(const c of p.cells)c.track=null
  for(const c of p.cells){
   if(!p.memory){c.memory.fill(0);c.gated=null;delete c.sites}
   if(c.deep){c.pending=null;if(c.learned)delete c.learned.trace}
  }
  update();render();save()
 }
}
for(const button of $('layers').children){
 button.onclick=()=>{
  p.overlay=button.dataset.layer
  sync();render();save()
 }
}
for(const button of $('pulses').children){
 button.onclick=()=>{
  if(!selected||!p.signals)return
  const layer=button.dataset.layer
  ;(p.column?column:world).emit(p,selected,Array.from({length:p.language?6:3},(_,k)=>Number(k===+layer)),1)
  p.overlay=layer
  sync();render();save()
 }
}
$('predation').onchange=()=>{
 for(const basin of strait?.basins||[p]){
  setPredation(basin,$('predation').checked)
  for(const c of basin.cells)c.track=null
 }
 update();render();save()
}
$('findHunter').onclick=()=>{
 const hunters=p.cells.filter(c=>c.hunter)
 if(hunters.length)select(hunters[(hunters.indexOf(selected)+1)%hunters.length])
}
$('adapt').onchange=()=>{p.adapt=$('adapt').checked;save()}
$('variants').onchange=()=>{
 p.variants=$('variants').checked
 if(p.variants)p.cohorts??={}
 save()
}
$('evolve').onchange=()=>{p.evolve=$('evolve').checked;save()}
$('cost').onchange=()=>{p.cost=+$('cost').value;update();render();save()}
$('findDeep').onclick=()=>{
 if(!p.architecture){
  for(const q of strait?.basins||[p])introduce(q,'mixed')
  compared=null
  sync()
  save()
 }
 const deep=p.cells.filter(c=>c.deep)
 if(deep.length){
  select(deep[(deep.indexOf(selected)+1)%deep.length])
 }else $('reset').click()
}
function sync(){
 deck?.sync()
 for(const b of document.querySelectorAll('[data-extra]'))b.hidden=!p.language
 $('bloomLayer29').hidden=!p.plumes
 $('openLanguage').hidden=!p.column
 $('adapt').checked=!!p.adapt
 $('variants').checked=!!p.variants
 $('evolve').checked=!!p.evolve
 $('cost').value=p.cost??1
 $('upgradeInfo').hidden=!!p.architecture
 $('evolution').hidden=!p.architecture
 $('predation').checked=!!p.predation
 for(const name of switches)$(name).checked=p[name]
 for(const button of $('layers').children){
  button.setAttribute('aria-pressed',button.dataset.layer===(p.overlay??'all'))
 }
 $('seed').textContent=p.seed
 $('supply').value=p.supply
 $('rate').textContent=p.supply+'%'
 $('play').textContent=paused?'▶  Run':'Ⅱ  Pause'
 $('play').disabled=!inhabited()
 if(!inhabited())$('play').textContent='Extinct'
}
const bg=document.createElement('canvas')
$('water').width=W;bg.width=W;bg.height=H
const b=bg.getContext('2d'),light=b.createRadialGradient(360,245,20,400,280,640)
light.addColorStop(0,'#174948')
light.addColorStop(1,'#061d23')
b.fillStyle=light;b.fillRect(0,0,W,H)
const dust={state:791}
for(let j=0;j<4800;j++){
 b.fillStyle=j%4?'#adf3df16':'#001b2340'
 b.beginPath();b.arc(random(dust)*W,random(dust)*H,random(dust)*1.6,0,TAU);b.fill()
}
for(let j=0;j<18;j++){
 const x=random(dust)*W,y=random(dust)*H
 b.strokeStyle='#92e0ca0b'
 for(let r=12;r<110;r+=14){
  b.beginPath();b.ellipse(x,y,r,r*.74,j,0,TAU);b.stroke()
 }
}
function swimmer(c){
 const [s,v,a]=c.g
 const hunter=p.predation&&c.hunter
 const color=hunter?(c.arms?['#ff8064','#ffaf54','#ff608b','#58e4ff'][c.arms.style]:'#ff8064'):'hsl('+(170+150*s-135*v-92*a)+' 83% 76%)'
 const wave=Math.sin(p.t*.52+c.id)
 ctx.save()
 ctx.translate(c.x,c.y)
 ctx.rotate(c.a)
 if(p.regime&&c.age<changing.maturity)ctx.scale(.75,.75)
 if(c.due){
  ctx.strokeStyle='#ffdb86';ctx.lineWidth=2
  ctx.beginPath();ctx.arc(0,0,15,0,TAU*(1-(c.due-p.t)/changing.gestation));ctx.stroke()
 }
 if(hunter){
  ctx.scale(1.3,1.15)
  if(arms.lit(c)){
   ctx.fillStyle='#7ffff9';ctx.beginPath();ctx.arc(21,0,3+wave,0,TAU);ctx.fill()
  }
  ctx.fillStyle='#ffb688'
  for(const side of [-1,1]){
   ctx.beginPath();ctx.moveTo(5,0);ctx.lineTo(15,side*4);ctx.lineTo(6,side*5);ctx.fill()
  }
  if(c.digest>52){
   ctx.strokeStyle='#ff9576';ctx.globalAlpha=(c.digest-52)/13
   ctx.beginPath();ctx.arc(0,0,13+(65-c.digest)*1.7,0,TAU);ctx.stroke()
  }
 }
 ctx.globalAlpha=.55+.45*Math.min(1,c.e/45)
 ctx.fillStyle=ctx.strokeStyle=color
 ctx.lineWidth=2
 ctx.beginPath();ctx.moveTo(-6,0)
 ctx.bezierCurveTo(-14,wave*9,-18,-wave*10,-18-14*s,wave*6);ctx.stroke()
 for(const side of [-1,1]){
  ctx.beginPath();ctx.moveTo(5,side*3);ctx.lineTo(11+v*9,side*(5+v*5))
  ctx.lineWidth=1;ctx.stroke()
  ctx.beginPath();ctx.moveTo(3,0)
  ctx.quadraticCurveTo(-5,side*(10+a*12),-11,side*(6+wave*2))
  ctx.lineTo(-6,0);ctx.fill()
 }
 ctx.beginPath();ctx.ellipse(0,0,11,6.5,0,0,TAU);ctx.fill()
 ctx.fillStyle='#123235'
 for(const y of [-2.6,2.6]){
  ctx.beginPath();ctx.arc(6,y,1.55,0,TAU);ctx.fill()
 }
 ctx.fillStyle=hunter?'#812e2c':'#ffffffa8'
 ctx.beginPath();ctx.ellipse(-2,0,4,3,0,0,TAU);ctx.fill()
 ctx.restore()
}
// Draw the same contacts the network senses, including across a pond edge.
function showSenses(c,contacts,path){
 const range=p.column?column.sight(p,c,32+128*c.g[1],p.race&&p.predation&&c.hunter?38:0):changing.range(p,c)
 for(const x of [c.x,c.x-W,c.x+W]){
  if(x+range<0||x-range>W)continue
  for(const y of [c.y,c.y-H,c.y+H]){
   if(y+range<0||y-range>H)continue
   ctx.save()
   ctx.translate(x,y)
   ctx.strokeStyle='#ffffff70'
   ctx.beginPath();ctx.arc(0,0,range,0,TAU);ctx.stroke()
   ctx.lineWidth=2
   ctx.strokeStyle='white'
   ctx.beginPath();ctx.arc(0,0,20,0,TAU);ctx.stroke()
   ctx.setLineDash([5,5])
   for(const contact of contacts){
    ctx.lineWidth=contact.weight==null?2:1+3*contact.weight
    ctx.globalAlpha=contact.weight==null?1:.28+.72*contact.weight
    ctx.strokeStyle=contact.cue?'#74ffff':contact.wall?(contact.hit?'#ffb841':'#ffffff40'):contact.food?'#deff92':p.predation?'#ff8b6a':'#8ddfff'
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(contact.x,contact.y);ctx.stroke()
   }
   if(path){
    ctx.setLineDash([])
    ctx.globalAlpha=.95;ctx.lineWidth=2.5;ctx.strokeStyle='white'
    ctx.beginPath();ctx.moveTo(0,0)
    for(const [dx,dy] of path)ctx.lineTo(dx,dy)
    ctx.stroke()
    ctx.beginPath();ctx.arc(...path.at(-1),4,0,TAU);ctx.stroke()
   }
   ctx.restore()
  }
 }
}
function render(){
 if($('lensViewer')?.open&&selected&&Retina.last(selected.plasticMind)){
  // The modal covers the aquarium. Show the committed pixels directly,
  // without drawing the 3D scene or running a second neural decision.
  CameraView.inspect(selected)
  return
 }
 if(deck?.showing()){
  deck.draw()
  if(selected&&deck.inspecting()){
   const committed=Retina.last(selected.plasticMind)
   if(committed)inspect(selected,committed.action)
   else if(!live97?.active)inspect(selected,decide(p,selected))
  }
  return
 }
 ctx.drawImage(bg,0,0)
 paintWater(p)
 drawClimate(p)
 if(selected){
  const contacts=[]
  const action=decide(p,selected,contacts)
  inspect(selected,action)
  showSenses(selected,contacts,action.path)
 }
 p.cells.forEach(swimmer)
}
function chart(){
 const g=$('chart').getContext('2d'),data=p.history
 const peak=Math.max(80,...data.map(d=>d.n),p.cells.length)
 g.clearRect(0,0,660,184)
 g.strokeStyle='#d5dbce';g.lineWidth=1
 for(let y=12;y<=172;y+=40){g.beginPath();g.moveTo(0,y);g.lineTo(660,y);g.stroke()}
 const x=t=>6+648*(t-data[0].t)/Math.max(1000,p.t-data[0].t)
 const y=n=>172-160*n/peak
 const hunters=p.predation?p.cells.filter(c=>c.hunter).length:0
 const grazers=p.cells.length-hunters
 function line(color,value,get){
  g.strokeStyle=g.fillStyle=color;g.lineWidth=4
  g.beginPath()
  for(const d of data)g.lineTo(x(d.t),y(get(d)))
  g.lineTo(x(p.t),y(value));g.stroke()
  g.beginPath();g.arc(x(p.t),y(value),6,0,TAU);g.fill()
 }
 if(p.predation){
  drawCaptures(p)
  line('#147765',grazers,d=>d.n-(d.hunters||0))
  line('#bb5829',hunters,d=>d.hunters||0)
  $('grazers').textContent=grazers+' grazers'
  $('hunters').textContent=hunters+' hunters'
  $('kills').textContent=p.hunts+' captures'
  $('refuge').textContent=p.cells.filter(c=>!c.hunter&&sheltered(c)).length+' grazers in shelter'
  $('findHunter').disabled=!hunters
  $('findHunter').textContent=hunters?(selected?.hunter?'Next hunter →':'Inspect hunter ↗'):'No hunters'
 }else line('#236750',grazers,d=>d.n)
 $('grounds').hidden=$('roleKey').hidden=$('ecology').hidden=!p.predation
 $('span').textContent=Math.floor((p.t-data[0].t)/100)+' days'
}
names.forEach((name,i)=>{
 const color=['#368d78','#d7894c','#7776a8'][i]
 $('traits').insertAdjacentHTML('beforeend','<div class="row">'+name+'<output id="val'+i+'"></output></div><div class="track"><div id="bar'+i+'" style="--color:'+color+'"></div><em id="mark'+i+'"></em></div>')
})
const percent=n=>Math.round(n*100)+'%'
for(let i=0;i<HIDDEN;i++)$('states').append(document.createElement('span'))
for(const name of OUTPUTS.slice(0,2)){
 $('motors').insertAdjacentHTML('beforeend','<div class="row">'+name+'<output id="'+name+'Value"></output></div><div class="track"><div id="'+name+'"></div></div>')
}
function inspect(c,action){
 const pool=live97?.view()??p
 deck?.details(c,action)
 const hunter=p.predation&&c.hunter
 const unified=!!c.plasticMind?.unified
 for(const id of ['network','testReversal','experience','follow','recall'])$(id).hidden=unified
 $('network').nextElementSibling.hidden=unified
 $('scopeOpen').hidden=unified||!c.deep
 $('identity').textContent=(hunter?(c.arms?arms.names[c.arms.style]+' #':'Hunter #'):'Swimmer #')+c.id
 $('role').hidden=!p.predation
 $('role').textContent=hunter?(c.captures||0)+' captures · '+(c.digest?'Digesting · '+c.digest+' ticks':'Hunting'):
  'Grazer · '+(sheltered(c)?'Sheltered':'Exposed')
 const kin=action.family
 $('kin94').hidden=!kin
 if(kin)$('kin94').textContent=Family.names[kin.best]+' · Neural scores for following, cover and challenge '+kin.logits.map(s=>s.toFixed(2)).join(' / ')
 if(unified)$('knowledge').hidden=true
 else showKnowledge(c,action)
 if(p.race&&p.predation&&hunter){
  $('role').textContent=(c.captures||0)+' captures · '+(c.originalHunter?'Original hunter line':'Switched line')
  if(c.diet100){
   const [pods,shrimp,silvers,grazers]=c.diet100.meals
   $('role').textContent=(pods+shrimp)+' crustaceans · '+(silvers+grazers)+' fish'+(unified?'':' · '+c.diet100.updates+' diet updates')
  }else if(p.web?.nursery||p.nursery?.planktonUntil){
   const left=(p.nursery?.planktonUntil??changing.maturity)-c.age
   $('role').textContent=(c.planktonMeals??0)+' plankton meal'+(c.planktonMeals===1?'':'s')+' · '+
    (left>0?'Hunts fish in '+left+(left===1?' tick':' ticks'):(c.captures||0)+(c.captures===1?' capture':' captures'))
  }
 }
 $('life').hidden=!p.regime
 $('life').textContent=changing.stage(c,p.nursery?.elder)+(c.due?' · Birth in '+(c.due-pool.t)+' ticks':'')
 if(p.nursery?.ripe&&(!c.hunter||p.nursery.capacity)&&!c.due){
  const wait=Math.max(p.nursery.ripe-c.age,(c.nextBrood??0)-pool.t)
  $('life').textContent+=wait>0?' · Breeding in ≥'+wait+' ticks':' · Breeding needs '+p.nursery.need+' energy'
 }
 if(c.tastes&&p.reinforce&&!p.regions){
  const avoid=changing.foods.filter((_,kind)=>changing.taste(c,{kind},pool.t)<-.35)
  if(avoid.length)$('life').textContent+=' · Avoids '+avoid.join(', ')
 }
 $('bio').textContent=(unified?'Unified brain':brainType(c))+' · Family '+(c.family+1)+' · Gen '+c.gen+(c.parent?' · Parent #'+c.parent:'')
 if(!unified){
  if(c.deep)drawDeep($('network'),c,action)
  else drawNetwork($('network'),c,action)
  showExperience(c,action)
 }
 const {turn,thrust}=action
 const silent=unified&&!paused?null:decide({...p,muteScent:true,signals:p.language?p.signals:false},c)
 const turnLabel=t=>Math.abs(t)<.005?'straight':percent(Math.abs(t))+(t<0?' left':' right')
 $('probe').hidden=!p.signals
 $('response').textContent=!silent?'Pause to compare with scent switched off.':p.signals?'Without scent · '+turnLabel(silent.turn)+' · '+percent(silent.thrust)+' thrust':'Chemical sensing and release disabled'
 if(!unified){
  const traces=c.deep?c.gated||Array(16).fill(0):c.memory
  if($('states').children.length!==traces.length){
   $('states').replaceChildren(...traces.map(()=>document.createElement('span')))
  }
  traces.forEach((v,i)=>{
   const dot=$('states').children[i]
   dot.style.background=v<0?negative:positive
   dot.style.opacity=.15+.85*Math.abs(v)
   dot.title='Trace '+(i+1)+' · '+v.toFixed(2)
  })
 }
 $('TurnValue').textContent=turnLabel(turn)
 $('Turn').style.left=percent(.5+Math.min(0,turn/2))
 $('Turn').style.width=percent(Math.abs(turn/2))
 $('Turn').style.background=turn<0?negative:positive
 $('ThrustValue').textContent=percent(thrust)
 $('Thrust').style.width=percent(Math.abs(thrust))
 $('Thrust').style.background=thrust<0?negative:positive
 $('body').innerText='Energy '+Math.ceil(c.e)+' · Age '+(c.age/100).toFixed(1)+' days\n'+names.map((name,i)=>name+' '+percent(c.g[i])).join(' · ')
 $('follow').textContent='Following family '+(c.family+1)+' · '+c.score+'/12 targets reached'
}

// Keep following offspring when possible, then a relative, then another lineage.
function focusSwimmer(){
 if(!p.cells.length)return null
 if(selected&&p.cells.includes(selected))return selected
 if(selected){
  const kin=p.cells.find(c=>c.parent===selected.id)||p.cells.find(c=>c.root===selected.root)
  if(kin)return kin
 }
 return p.cells.reduce((best,c)=>c.gen>best.gen?c:best)
}
function select(c){
 selected=c
 update()
 render()
}
function browse(delta){
 if(live97?.active){
  const cells=(live97.view()??p).cells
  if(!cells.length)return
  const i=cells.findIndex(c=>c.id===live97.watching)
  return live97.follow(cells[(i+delta+cells.length)%cells.length].id)
 }
 const i=p.cells.indexOf(selected)
 select(p.cells[(i+delta+p.cells.length)%p.cells.length])
}
$('prev').onclick=()=>browse(-1)
$('next').onclick=()=>browse(1)
$('inspect').onclick=()=>select(selected?null:focusSwimmer())

function update(){
 // The experiment's charts and trials refresh on entry to that view.
 if(deck?.showing()){
  if(selected&&!live97?.active)selected=focusSwimmer()
  $('neural').hidden=!selected
  deck.update()
  if(!p.cells.length)sync()
  return
 }
 const deepCount=p.cells.filter(c=>c.deep).length
 $('findDeep').textContent=!p.architecture?'Try mixed pond ↗':deepCount?(selected?.deep?'Next deep brain →':'Inspect deep brain ↗'):'Restart to reseed ↻'
 $('findDeep').disabled=!p.cells.length
 $('classicCount').textContent=(p.cells.length-deepCount)+' classic'
 $('deepCount').textContent=deepCount+' deep'
 $('mix').firstElementChild.style.width=percent(deepCount/(p.cells.length||1))
 drawShare(p,deepCount)
 const sample=focusSwimmer()
 $('openReversal').disabled=!sample
 if(!selected)showRuleMeans()
 if(selected)selected=sample
 deck?.update()
 $('overview').hidden=!!selected
 $('neural').hidden=!selected
 $('openLab').disabled=$('inspect').disabled=!sample
 $('inspect').textContent=selected?'×  Close brain':'Inspect brain ↗'
 $('inspect').setAttribute('aria-pressed',!!selected)
 drawTrend(p)
 $('replay').disabled=!sample
 document.querySelector('.experiment .pair').hidden=!sample
 document.querySelector('.experiment .note').hidden=!sample
 if(sample&&compared!==sample){
  compareBrains(p,sample)
  compared=sample
 }

 showWeather(p)
 const weather=world.climate(p)
 $('season').textContent=p.seasons?weather.name+' · '+weather.next+'d left · '+percent(weather.factor)+' growth':'Steady growth'
 $('day').textContent='Day '+Math.floor(p.t/100)+(p.seasons?' · '+weather.name:'')
 $('alive').textContent=p.cells.length
 $('generation').textContent=p.cells.length?Math.max(...p.cells.map(c=>c.gen)):'—'
 $('families').textContent=new Set(p.cells.map(c=>c.family)).size
 names.forEach((_,i)=>{
  const mean=p.cells.reduce((sum,c)=>sum+c.g[i],0)/(p.cells.length||1)
  $('val'+i).textContent=p.cells.length?percent(mean):'—'
  $('bar'+i).style.width=percent(mean)
  $('mark'+i).style.left=percent(p.start.g[i])
 })
 chart()
 if(!p.cells.length){
  $('hint').textContent=inhabited()?'Empty basin · Migrants can arrive':'Extinct · Restart to begin again'
  sync()
 }else $('hint').textContent=selected?'#'+selected.id+' · Gen '+selected.gen+' · '+Math.ceil(selected.e)+' energy':'Tap water to feed · Select a swimmer'
}
$('water').onclick=e=>{
 const box=e.target.getBoundingClientRect()
 const x=(e.clientX-box.left)*W/box.width,y=(e.clientY-box.top)*H/box.height
 const previousSelection=selected
 let best=24**2
 selected=null
 for(const c of p.cells){
  const d=(x-c.x)**2+(y-c.y)**2
  if(d<best){selected=c;best=d}
 }
 if(!selected&&p.cells.length){
  selected=previousSelection
  for(let j=0;j<8;j++){
   const a=random(p)*TAU,r=random(p)*35
   const f={x:(x+Math.cos(a)*r+W)%W,y:(y+Math.sin(a)*r+H)%H}
   world.relocate(f,3)
   if(p.regime)f.kind=0
   if(p.column)f.z=selected?.z??55
   if(p.ledges)world.ledges.resolve(p.ledges,f,3)
   if(p.regions){f.hand=true;f.expires=p.t+300}
   if(p.web)FoodWeb.hand(p,f)
   else p.food.push(f)
  }
  while(!p.web&&p.food.length>300)p.food.splice(p.orchard?p.food.findIndex(f=>f.bud==null):0,1)
 }
 update();render()
}
$('play').onclick=()=>{paused=!paused;sync();update();save()}
for(const button of $('speeds').children){
 button.setAttribute("aria-pressed",parseInt(button.textContent)===speed)
 button.onclick=()=>{
  speed=parseInt(button.textContent)
  remainder=0
  deck?.sync()
  save()
  for(const other of $('speeds').children)other.setAttribute('aria-pressed',other===button)
 }
}
$('supply').oninput=e=>{p.supply=+e.target.value;sync()}
$('help').onclick=()=>$('guide').showModal()
$('regime').addEventListener('change',()=>{$('systemOption').hidden=$('startHunt').hidden=$('regime').value!=='column'})
for(const id of ['choice43','sense46','pain38','policy47','tailsRule48','land70','feel70'])$(id).addEventListener('change',options38)
function extendedLives(){
 return ['coast','hunters'].includes($('life38').value)
}
function options38(){
 $('shoreOption95').hidden=$('forkOption76').hidden=!$('land70').checked
 $('feelOption70').hidden=$('physics64').value==='off'
 $('liquidOption82').hidden=$('physics64').value==='off'
 $('optics67').hidden=$('physics64').value==='off'
 $('dietInfo93').textContent='The unified brain chooses how to move, signal, handle shells, feed and rest. Each fish learns privately.'
 $('dietInfo93').hidden=!$('dietInfo93').textContent
 $('terms93').hidden=!extendedLives()
 $('hunters93').textContent=$('life38').value==='hunters'?'10':'6'
 $('terms53').hidden=$('life38').value!=='long'
 $('settings38').hidden=$('regime').value!=='column'||$('system21').value!=='combined'
}
$('regime').addEventListener('change',options38)
$('system21').addEventListener('change',options38)
$('life38').addEventListener('change',options38)
$('eyes67').addEventListener('change',options38)
$('physics64').addEventListener('change',options38)
$('nestRule56').addEventListener('change',options38)
$('webRule54').addEventListener('change',options38)
$('reset').onclick=()=>{
 $('newseed').value=strait?.basins[0].seed??p.seed
 $('regime').value=p.regime||'intelligence'
 $('systemOption').hidden=$('startHunt').hidden=!p.column
 $('system21').value='combined'
 $('life38').value=p.nursery?.mode==='shelter'?'standard':p.nursery?.mode??$('life38').querySelector('option:default').value
 $('size65').value=strait?.basins.length===3?'3':'5'
 $('spurs76').checked=!!strait?.basins.some(b=>b.ledges?.relief?.forks)
 $('shores95').checked=!!p.shore95||!p.web
 $('land70').checked=p.pain?!!p.ledges?.relief:true
 $('feel70').checked=p.pain?!!p.hydro?.touch:true
 $('eyes67').value=p.hydro?.optic??(p.pain?'off':'split')
 $('dynamic82').checked=!!p.liquid
 $('physics64').value=p.hydro?(p.hydro.senses?'water':'motion'):p.pain?'off':'water'
 $('pleasure63').value=p.pleasure?.mode??(p.pain?'off':'full')
 $('bank61').checked=!!p.ledges?.bank
 $('nestRule56').value=p.nests?.mode??'off'
 $('pain38').value=p.pain?.mode??'local'
 $('choice43').value=p.anemones?.mode??'off'
 $('habitat45').value=p.anemones?.hubs?'garden':'scattered'
 $('season44').value=p.anemones?.season?.next?'season':'steady'
 $('ground39').value=p.reef86?'living':p.grounds?.mode??'off'
 options38()
 $('withHunters').checked=!p.column||!!p.predation
 $('founders').value='deep'
 $('restart').showModal()
}
$('shuffle').onclick=()=>$('newseed').value=Math.random().toString(36).slice(2,9)
$('cancel').onclick=()=>$('restart').close()
$('newpond').onsubmit=e=>{
 e.preventDefault()
 const regime=$('regime').value||null
 timing=null
 strait=null
 p=pond($('newseed').value.trim(),true,regime==='column'?'deep':$('founders').value,regime,!!regime,!!regime,null,regime==='column'&&['combined','v37'].includes($('system21').value)?schoolSize($('system21').value):54)
 if(p.column&&$('withHunters').checked)setPredation(p,true)
 configureColumn($('system21').value,true)
 selected=null;compared=null;paused=$('hold').checked;remainder=0
 $('restart').close()
 deck.reset()
 sync();render();update();save()
}
// Optional local profiling. Keep measurements out of simulation state
// and sort only on request while the guide has paused the world.
let timing=null
function timingReport(){
 const label=$('timed32')
 if(!timing){label.textContent='';$('measure32').textContent='Start measuring';return}
 const {steps,frames,first,last}=timing
 const ms=values=>{
  const sorted=values.slice().sort((a,b)=>a-b)
  return [.5,.95].map(q=>sorted[Math.ceil(q*sorted.length)-1].toFixed(1)+' ms').join(' / ')
 }
 label.textContent=frames.length+' of 120 frames measured. '+
  (frames.length?first+' → '+last+' swimmers. Median / 95th percentile per tick · '+ms(steps)+
   '. Per advancing frame · '+ms(frames)+'.':'Close the guide and press play if paused.')
 $('measure32').textContent='Restart measurement'
}
$('timing32').ontoggle=timingReport
$('guide').addEventListener('close',()=>{$('timing32').open=false})
$('measure32').onclick=()=>{
 timing={steps:[],frames:[],first:populationSize(),last:0}
 timingReport()
}
function populationSize(){
 return strait?strait.basins.reduce((n,b)=>n+b.cells.length,0):p.cells.length
}
function loop(now){
 const dt=Math.min(200,now-previous)
 previous=now
 if(live97.step(now,dt)){requestAnimationFrame(loop);return}
 if(!paused&&inhabited()&&!document.hidden&&!document.querySelector('dialog[open]:not(#lensViewer)')){
  remainder+=dt*speed
  if(remainder>=50){
   // Bound catch-up work. Even when a tick alone exceeds the budget,
   // finish it in every basin before returning control to the browser.
   const measuring=timing&&timing.frames.length<120
   const start=performance.now(),deadline=start+(speed===1?14:24)
   let tickStart=start
   while(remainder>=50){
    if(strait)Passage.advance(strait)
    else step(p)
    remainder-=50
    const end=measuring||remainder>=50?performance.now():0
    if(measuring){
     timing.steps.push(end-tickStart)
     tickStart=end
    }
    if(remainder>=50&&end>=deadline){
     remainder%=50
     break
    }
   }
   if(strait?.ocean&&p!==strait.basins[strait.focus]){
    p=strait.basins[strait.focus];sync();lastUI=-Infinity
   }
   if(strait&&selected&&!p.cells.includes(selected)){
    const next=strait.basins.findIndex(b=>b.cells.includes(selected))
    if(next>=0){focusBasin(next,selected);lastUI=-Infinity}
   }
   if(!p.cells.length&&$('lensViewer')?.open)$('lensViewer').close()
   if((selected&&!p.cells.includes(selected))||now-lastUI>=150||!inhabited()){update();lastUI=now}
   render()
   if(measuring){
    timing.frames.push(performance.now()-start)
    timing.last=populationSize()
   }
   if(now-lastSave>5000||!inhabited()){save();lastSave=now}
  }
 }
 requestAnimationFrame(loop)
}
document.addEventListener('visibilitychange',()=>{
 previous=performance.now()
 if(document.hidden)save()
})
window.addEventListener('pagehide',save)
async function startColony(){
 if(voiceLab){
  document.querySelector('main').hidden=true
  const style=document.createElement('link')
  style.rel='stylesheet';style.href='voices/view.css?v=89';document.head.append(style)
  for(const file of ['recorder','chamber','decoder','view']){
   await new Promise((resolve,reject)=>{
    const script=document.createElement('script')
    script.src='voices/'+file+'.js?v=89'
    script.onload=resolve;script.onerror=reject
    document.head.append(script)
   })
  }
  return SignalLab.start()
 }
 if(associationLab){
  await new Promise((resolve,reject)=>{
   const script=document.createElement('script')
   script.src='experiments/live-sparse/lab.js?v=85'
   script.onload=resolve;script.onerror=reject
   document.head.append(script)
  })
  return AssociationLab.start()
 }
 const saved=await PondStorage.read()
 if(OceanSeed){
  strait=saved??Rivals.shared(Intercept.enable(Patient.enable(Frontier.start(OceanSeed,OceanThinking,'hunters'),'learn','learn'),108))
  p=strait.basins[strait.focus]
 }else if(saved?.basins){
  strait=saved
  for(const basin of strait.basins)initializeBrains(basin)
  p=strait.basins[strait.focus]
 }else if(saved)p=initializeBrains(saved)
 else{
  p=pond('delta',true,'deep','column',true,true,null,schoolSize('combined'))
  setPredation(p,true)
  configureColumn('combined',true)
 }
 paused=!!p.paused
 speed=p.speed||1
 for(const b of $('speeds').children)b.setAttribute('aria-pressed',parseInt(b.textContent)===speed)
 if(!strait?.ocean)setupLanguage()
 setupReplay()
 setupBrainLab()
 setupBiomes()
 setupObservatory()
 setupWorlds()
 setupReversal()
 setupAtlas(setupScope())
 deck=setupDeck()
 live97=liveController()
 if(strait?.ocean)OceanView.start()
 if(VisualCortex.key){
  const voyage=new URL($('sail99').href)
  for(const key of ['cortex','features','gray'])if(oceanQuery.has(key))voyage.searchParams.set(key,oceanQuery.get(key))
  $('sail99').href=voyage.href
  $('tryCortex').href=location.pathname+location.search+'#vision-lab'
  $('tryCortex').textContent='Inspect cortex ↗'
  $('tryCortex').onclick=e=>{
   if(!p.life100||!strait||!inhabited())return
   e.preventDefault()
   live97.after(()=>{$('see122').click();$('traceVision')?.click()})
  }
 }else if(OceanSeed){
  const dest=new URL(location.href)
  dest.searchParams.set('cortex','hybrid')
  dest.searchParams.delete('cones')
  dest.hash='vision-lab'
  $('tryCortex').href=dest.href
 }
 DietView.start()
 if(['#eyes','#vision-lab'].includes(location.hash)&&p.life100&&strait&&inhabited()){
  $('diet100').click()
  $('watchEyes')?.click()
  if(location.hash==='#vision-lab')$('traceVision')?.click()
 }
 if(location.hash==='#portrait'&&p.column&&p.cells.length){
  document.querySelector('[data-mode="inspect"]').click()
  $('portrait24').click()
 }
 sync();render();update();save();requestAnimationFrame(loop)
}
startColony()
