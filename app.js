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
 if(!p.column)return
 const wide=mode==='combined'||mode==='v37'
 const garden=wide||mode.endsWith('36')
 const reef=garden||mode.endsWith('35')
 const sampling=reef||mode.endsWith('34')
 const expanded=sampling||mode.endsWith('33')
 const calibrating=expanded||mode.endsWith('32')
 const imagining=calibrating||mode.endsWith('31')
 const flexible=imagining||mode.endsWith('30')
 const smelling=flexible||mode.endsWith('29')
 const digesting=smelling||mode.endsWith('28')
 const reviewing=digesting||mode.endsWith('27')
 const anticipating=reviewing||mode.endsWith('26')
 const tidal=anticipating||mode==='v25'||mode==='closed25'
 const forest=tidal||mode.endsWith('24')
 const living=forest||mode.endsWith('23')
 const competition=mode.startsWith('competition')
 if(living||competition||['v22','anonymous','v21','language'].includes(mode))Language.enable(p)
 if(living||competition||['v22','anonymous','v21','hybrid'].includes(mode))Integrated.enable(p,competition?'competition':'hybrid')
 if(living||['v22','anonymous','competition22'].includes(mode))Social.enable(p,mode.startsWith('anonymous')?'anonymous':'individual')
 if(living){
  Sea.enable(p)
  Body.enable(p)
  Expectations.enable(p,mode.startsWith('split')?'split':mode.startsWith('score')?'score':'selective')
  if(forest)Places.enable(p,mode==='motion24'?'motion':mode==='none24'?'none':'landmarks')
  if(tidal&&!strait)strait=Passage.connect(p,mode!=='closed25',wide&&fresh?schoolSize(mode):54)
  if(wide)Passage.expand(strait,fresh?schoolSize(mode):0)
  if(fresh&&mode==='combined'&&$('size65').value==='5')Passage.extend(strait)
  if(anticipating)Undertow.enable(strait,reviewing||mode==='v26'?'predict':mode.slice(0,-2))
  if(reviewing)Judgment.enable(strait,digesting||mode==='v27'?'utility':mode.slice(0,-2))
  if(digesting){
   Digestion.enable(strait,smelling||mode==='v28'?'trace':mode.slice(0,-2).replace('Bare',''))
   if(smelling)Plumes.enable(strait,flexible||mode==='v29'?'cautious':mode.slice(0,-2))
   if(flexible)Relearning.enable(strait,imagining||mode==='v30'?'ordered':mode.slice(0,-2))
   if(imagining){
    const key=mode.slice(0,-2)
    Imagination.enable(strait,mode==='brief32'?'short':!calibrating&&Imagination.modes[key]?key:'full')
    if(calibrating||mode==='v31')Silt.enable(strait)
    else if(Silt.names[key])Silt.enable(strait,key)
    if(calibrating&&mode!=='brief32')Foresight.enable(strait,expanded||mode==='v32'?'replay':key)
    if(expanded)Fanout.enable(strait,sampling||mode==='v33'?'full':key)
    if(sampling)Tasting.enable(strait,reef||mode==='v34'?'learn':key)
    if(reef){
     Waters.enable(strait,Waters.names[key]?key:'local')
     if(garden||mode==='v35'||mode==='reactive35')Ledges.enable(strait,mode==='reactive35'?'reactive':'recall',fresh&&mode==='combined'&&$('land70').checked&&($('spurs76').checked?'fork':true),fresh&&!associationLab&&!voiceLab&&mode==='combined')
    }
   }
   if(!mode.endsWith('Bare28'))for(const basin of strait.basins)Kelp.garden(basin)
   if(garden)Orchards.enable(strait,wide||mode==='v36'?'return':mode.slice(0,-2))
   if(mode==='combined'){
    if(fresh){
     if($('sites66').value==='learn')for(const b of strait.basins)b.navigation.outcomes=true
     Nursery.seed(strait,associationLab||voiceLab?'coast':$('life38').value)
     if(!associationLab)AssociationMemory.enable(strait)
     if(!associationLab&&!voiceLab&&$('land70').checked&&$('shores95').checked)Kelp.shores(strait)
     Longevity.begin(strait)
     Pleasure.enable(strait,$('pleasure63').value)
     if($('physics64').value!=='off')Hydro.enable(strait,$('physics64').value==='water',$('feel70').checked)
     if(p.hydro&&$('eyes67').value!=='off')Optic.enable(strait,$('eyes67').value)
     if($('travel75').value!=='off')Wayfinding.enable(strait,$('travel75').value)
     if(p.hydro?.optic&&$('trail70').checked)for(const b of strait.basins)b.navigation.trail=true
     if($('bank61').checked)Ledges.enableBank(strait)
     const rule=$('nestRule56').value
     if(!['off','free'].includes(rule))Nests.enable(strait,rule,$('surge57').checked,
      rule==='agency'&&$('founder58').value!=='fresh'?Agency.pack(ShellSchool.train(56321,32,$('founder58').value==='mixed')):null,
      {materials:$('stone59').checked&&['pulse','map','glance'].includes(rule),adaptive:$('adapt58').checked,changing:$('shift58').checked,mixed:$('founder58').value==='mixed'})
     if(starterAvailable()&&$('starter93').checked)
      for(const b of strait.basins)b.nursery.planktonUntil=320
     const diet=associationLab||voiceLab?'draw':$('webRule54').value
     const shoal=['shoal',...Shoal.modes].includes(diet)?diet:false
     if(diet!=='draw')FoodWeb.enable(strait,{shoal,pods:!!shoal||diet==='pods',nursery:!!shoal||diet==='fry'||diet==='pods',
      flexible:diet==='cycle',larger:diet==='larger'})
    }
    Pain.enable(strait,$('pain38').value)
    if(!associationLab&&!p.hunt90)Hunt.enable(strait)
    if(fresh&&!associationLab&&$('events92').value!=='off')EventBrain.enable(strait,$('events92').value)
    if(fresh&&p.web&&p.hydro?.touch&&p.ledges?.relief&&$('graze71').value!=='off')
     Grazing.enable(strait,$('graze71').value)
    Pursuit.enable(strait,$('steer38').value)
    if($('ground39').value==='living'){
     if(fresh&&!associationLab)LivingReef.enable(strait)
    }else Grounds.enable(strait,$('ground39').value)
    if(fresh&&!associationLab&&!voiceLab&&$('nestRule56').value==='free')FreeMarks.enable(strait)
    if($('shadows51').value!=='off')Shadows.enable(strait,$('shadows51').value)
    if($('sense46').value!=='off')Lateral.enable(strait,$('sense46').value)
    if($('choice43').value!=='off')Anemones.enable(strait,$('choice43').value)
    if(p.lateral&&p.anemones?.mode==='faces'&&p.pain.mode==='local')Mirror.enable(strait,$('policy47').value)
    if(p.anemones?.mirror==='motion'&&$('tailsRule48').value!=='off')Dialect.enable(strait,$('tailsRule48').value)
    if(p.anemones?.fins?.mode==='local'){
     Inquiry.enable(strait,$('inquiry49').value)
     Patience.enable(strait,$('patience50').value)
    }
    if(p.anemones&&$('habitat45').value==='garden')Thickets.plant(strait)
    if(p.anemones&&$('season44').value==='season')Turnover.cycle(strait)
    if($('choice42').value!=='off')Curiosity.enable(strait,$('choice42').value)
    if($('choice41').value!=='off')Personal.enable(strait,$('choice41').value)
    if(fresh&&p.web?.shoal?.mode==='learn'&&!p.nursery?.planktonUntil)
     for(const b of strait.basins)LifeHistory.enable(b,$('prey100').value)
    if(fresh&&p.life100)Rivals.shared(Intercept.enable(Patient.enable(strait,'learn','learn'),108))
    if(fresh&&p.hydro&&$('dynamic82').checked)Liquid.enable(strait)
    if($('warn40').value&&$('warn40').value!=='off')Warning.enable(strait,$('warn40').value)
   }
  }
 }
}
function currentSystem(){
 if(p.orchard)return p.orchard.mode==='return'?(strait.reach?(p.pain?'combined':'v37'):'v36'):p.orchard.mode+'36'
 if(p.ledges)return p.ledges.mode==='recall'?'v35':'reactive35'
 if(p.waters)return p.waters.mode+'35'
 if(p.tasting)return p.tasting.mode==='learn'?'v34':p.tasting.mode+'34'
 if(p.fly)return p.fly.mode==='full'?'v33':p.fly.mode+'33'
 if(p.foresight)return p.foresight.mode==='replay'?'v32':p.foresight.mode+'32'
 if(p.silt)return p.silt.mode==='learn'?(p.imagination.mode==='short'?'brief32':'v31'):p.silt.mode+'31'
 if(p.imagination)return p.imagination.mode+'31'
 if(p.relearning)return p.relearning.condition==='ordered'?'v30':p.relearning.condition+'30'
 if(p.plumes)return p.plumes.mode==='cautious'?'v29':p.plumes.mode+'29'
 if(p.digestion){
  if(!p.forest.garden)return p.digestion.mode+'Bare28'
  return p.digestion.mode==='trace'?'v28':p.digestion.mode+'28'
 }
 if(p.judgment)return p.judgment.policy==='utility'?'v27':p.judgment.policy+'27'
 if(p.anticipation)return p.anticipation.mode==='predict'?'v26':p.anticipation.mode+'26'
 if(strait)return strait.open?'v25':'closed25'
 if(p.outcomes){
  const version=p.navigation?'24':'23'
  if(p.integrated.mode==='competition')return 'competition'+version
  if(p.social.mode==='anonymous')return 'anonymous'+version
  if(p.outcomes.policy!=='selective')return p.outcomes.policy+version
  if(!p.navigation)return 'v23'
  return p.navigation.mode==='landmarks'?'v24':p.navigation.mode+'24'
 }
 if(p.integrated?.mode==='competition')return p.social?'competition22':'competition'
 if(p.social)return p.social.mode==='individual'?'v22':'anonymous'
 if(p.integrated)return p.language?'v21':'hybrid'
 return p.language?'language':p.column?'pond':'combined'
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
 if(deck?.showing()){
  deck.draw()
  if(selected&&deck.inspecting())inspect(selected,decide(p,selected))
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
 deck?.details(c,action)
 const hunter=p.predation&&c.hunter
 $('scopeOpen').hidden=!c.deep
 $('identity').textContent=(hunter?(c.arms?arms.names[c.arms.style]+' #':'Hunter #'):'Swimmer #')+c.id
 $('role').hidden=!p.predation
 $('role').textContent=hunter?(c.captures||0)+' captures · '+(c.digest?'Digesting · '+c.digest+' ticks':'Hunting'):
  'Grazer · '+(sheltered(c)?'Sheltered':'Exposed')
 const kin=action.family
 $('kin94').hidden=!kin
 if(kin)$('kin94').textContent=Family.names[kin.best]+' · Neural scores for following, cover and challenge '+kin.logits.map(s=>s.toFixed(2)).join(' / ')
 showKnowledge(c,action)
 if(p.race&&p.predation&&hunter){
  $('role').textContent=(c.captures||0)+' captures · '+(c.originalHunter?'Original hunter line':'Switched line')
  if(c.diet100){
   const [pods,shrimp,silvers,grazers]=c.diet100.meals
   $('role').textContent=(pods+shrimp)+' crustaceans · '+(silvers+grazers)+' fish · '+c.diet100.updates+' diet updates'
  }else if(p.web?.nursery||p.nursery?.planktonUntil){
   const left=(p.nursery?.planktonUntil??changing.maturity)-c.age
   $('role').textContent=(c.planktonMeals??0)+' plankton meal'+(c.planktonMeals===1?'':'s')+' · '+
    (left>0?'Hunts fish in '+left+(left===1?' tick':' ticks'):(c.captures||0)+(c.captures===1?' capture':' captures'))
  }
 }
 $('life').hidden=!p.regime
 $('life').textContent=changing.stage(c,p.nursery?.elder)+(c.due?' · Birth in '+(c.due-p.t)+' ticks':'')
 if(p.nursery?.ripe&&(!c.hunter||p.nursery.capacity)&&!c.due){
  const wait=Math.max(p.nursery.ripe-c.age,(c.nextBrood??0)-p.t)
  $('life').textContent+=wait>0?' · Breeding in ≥'+wait+' ticks':' · Breeding needs '+p.nursery.need+' energy'
 }
 if(c.tastes&&p.reinforce&&!p.regions){
  const avoid=changing.foods.filter((_,kind)=>changing.taste(c,{kind},p.t)<-.35)
  if(avoid.length)$('life').textContent+=' · Avoids '+avoid.join(', ')
 }
 $('bio').textContent=brainType(c)+' · Family '+(c.family+1)+' · Gen '+c.gen+(c.parent?' · Parent #'+c.parent:'')
 if(c.deep)drawDeep($('network'),c,action)
 else drawNetwork($('network'),c,action)
 showExperience(c,action)
 const {turn,thrust}=action
 const silent=decide({...p,muteScent:true,signals:p.language?p.signals:false},c)
 const turnLabel=t=>Math.abs(t)<.005?'straight':percent(Math.abs(t))+(t<0?' left':' right')
 $('probe').hidden=!p.signals
 $('response').textContent=p.signals?'Without scent · '+turnLabel(silent.turn)+' · '+percent(silent.thrust)+' thrust':'Chemical sensing and release disabled'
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
 const i=p.cells.indexOf(selected)
 select(p.cells[(i+delta+p.cells.length)%p.cells.length])
}
$('prev').onclick=()=>browse(-1)
$('next').onclick=()=>browse(1)
$('inspect').onclick=()=>select(selected?null:focusSwimmer())

function update(){
 // The experiment's charts and trials refresh on entry to that view.
 if(deck?.showing()){
  if(selected)selected=focusSwimmer()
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
function starterAvailable(){
 return ($('webRule54').value!=='learn'||$('prey100').value==='legacy')&&extendedLives()&&['draw','fry','pods','shoal',...Shoal.modes].includes($('webRule54').value)
}
function options38(){
 $('fieldOption79').disabled=$('fieldLearn79').disabled=$('physics64').value!=='water'
 if($('fieldOption79').disabled&&$('travel75').value.startsWith('field'))$('travel75').value='off'
 $('skinOption81').disabled=$('skinFixed81').disabled=$('impactOption80').disabled=$('fieldOption79').disabled||!$('feel70').checked||$('eyes67').value==='off'
 if($('impactOption80').disabled&&['impact','skin','skinFixed'].includes($('travel75').value))$('travel75').value='off'
 $('shoreOption95').hidden=$('forkOption76').hidden=!$('land70').checked
 $('filmConfig71').hidden=$('webRule54').value==='draw'||!$('land70').checked||!$('feel70').checked||$('physics64').value==='off'
 $('filmHelp71').hidden=!$('filmConfig71').hidden
 $('feelOption70').hidden=$('physics64').value==='off'
 $('trailOption70').hidden=$('physics64').value==='off'||$('eyes67').value==='off'
 $('liquidOption82').hidden=$('physics64').value==='off'
 $('optics67').hidden=$('physics64').value==='off'
 $('adaptOption58').hidden=$('shiftOption58').hidden=$('founderOption58').hidden=$('nestRule56').value!=='agency'
 $('stoneOption59').hidden=!['pulse','map','glance'].includes($('nestRule56').value)
 $('surgeOption57').hidden=['off','free'].includes($('nestRule56').value)
 const diet=$('webRule54').value
 $('dietOption100').hidden=diet!=='learn'
 $('webNote54').hidden=diet==='draw'
 $('starterOption93').hidden=!starterAvailable()
 $('dietInfo93').textContent=diet==='learn'&&$('prey100').value!=='legacy'?
  (Object.hasOwn(PlasticMind.modes,$('prey100').value)?'A neural controller moves and signals. Each fish learns to predict its own experience. ':
   Object.hasOwn(SharedMind.modes,$('prey100').value)?'Fish learn to predict their own senses eight strokes ahead. ':
   ['planning','oneStroke','deliberate','noReview'].includes($('prey100').value)?'Fish compare strokes and learn from prediction errors. ':
   ['adaptive','trained','shuffled'].includes($('prey100').value)?'Each fish learns when to take another look. ':'')+'Hunters can pursue fish and copepods at any age. '+($('prey100').value!=='choice'?'Mysid shrimp feed on debris. ':'')+'Adult markings develop as the fish mature.':
  diet==='draw'?'Choose Silvers + copepods for a living food web. The original draw has neither animal.':
  diet==='pods'?'Copepods graze on algae. Choose a Silvers setting to include forage fish too.':
  ['shoal',...Shoal.modes].includes(diet)?'Each basin starts with six silvers and 16 copepods when food permits. These are additional to the founding school.':''
 $('dietInfo93').hidden=!$('dietInfo93').textContent
 $('terms93').hidden=!extendedLives()
 $('hunters93').textContent=$('life38').value==='hunters'?'10':'6'
 $('terms53').hidden=$('life38').value!=='long'
 $('setupLook47').hidden=$('choice43').value!=='faces'||$('sense46').value==='off'||$('pain38').value!=='local'
 $('setupTail48').hidden=$('setupLook47').hidden||$('policy47').value!=='motion'
 $('setupInquiry49').hidden=$('setupTail48').hidden||$('tailsRule48').value!=='local'
 $('setupWait50').hidden=$('setupInquiry49').hidden
 $('settings38').hidden=$('regime').value!=='column'||$('system21').value!=='combined'
}
$('regime').addEventListener('change',options38)
$('system21').addEventListener('change',options38)
$('life38').addEventListener('change',options38)
$('eyes67').addEventListener('change',options38)
$('physics64').addEventListener('change',options38)
$('nestRule56').addEventListener('change',options38)
$('webRule54').addEventListener('change',options38)
$('prey100').onchange=options38
$('reset').onclick=()=>{
 $('newseed').value=strait?.basins[0].seed??p.seed
 $('regime').value=p.regime||'intelligence'
 $('systemOption').hidden=$('startHunt').hidden=!p.column
 $('system21').value=currentSystem()
 $('life38').value=p.nursery?.mode==='shelter'?'standard':p.nursery?.mode??$('life38').querySelector('option:default').value
 $('travel75').value=p.release?.mode??p.impact?.mode??p.imagination?.travel?.mode??'off'
 $('sites66').value=p.pain&&!p.navigation?.outcomes?'original':'learn'
 $('events92').value=p.events92?.mode??'off'
 $('size65').value=strait?.basins.length===3?'3':'5'
 $('graze71').value=p.film?.mode??'off'
 $('spurs76').checked=!!strait?.basins.some(b=>b.ledges?.relief?.forks)
 $('shores95').checked=!!p.shore95||!p.web
 $('land70').checked=p.pain?!!p.ledges?.relief:true
 $('feel70').checked=p.pain?!!p.hydro?.touch:true
 $('trail70').checked=p.pain?!!p.navigation?.trail:true
 $('eyes67').value=p.hydro?.optic??(p.pain?'off':'split')
 $('dynamic82').checked=!!p.liquid
 $('physics64').value=p.hydro?(p.hydro.senses?'water':'motion'):p.pain?'off':'water'
 $('pleasure63').value=p.pleasure?.mode??(p.pain?'off':'full')
 $('bank61').checked=!!p.ledges?.bank
 $('nestRule56').value=p.nests?.mode??'off'
 $('stone59').checked=!!p.nests?.materials
 $('surge57').checked=!!p.nests?.wash
 $('adapt58').checked=!!p.nests?.policy?.adaptive
 $('shift58').checked=p.nests?.policy?.shiftStart!=null
 $('founder58').value=p.nests?.policy?.mixed?'mixed':p.nests?.policy?.founder?'school':'fresh'
 $('starter93').checked=!!p.nursery?.planktonUntil
 $('prey100').value=p.life100?.mode??(p.nursery?.planktonUntil?'legacy':'loop')
 $('webRule54').value=!p.web?'learn':p.web.shoal?(p.web.shoal.mode||'shoal'):p.web.pods?'pods':p.web.nursery?'fry':p.web.larger?'larger':p.web.flexible?'cycle':'hunt'
 $('steer38').value=p.pursuit?.mode??'blend'
 $('pain38').value=p.pain?.mode??'local'
 $('sense46').value=p.lateral?.mode??'off'
 $('shadows51').value=p.shadows?.mode??'off'
 $('patience50').value=p.anemones?.fins?.patience??'off'
 $('inquiry49').value=p.anemones?.fins?.inquiry??'passive'
 $('tailsRule48').value=p.anemones?.fins?.mode??'off'
 $('policy47').value=p.anemones?.mirror??'off'
 $('choice43').value=p.anemones?.mode??'off'
 $('habitat45').value=p.anemones?.hubs?'garden':'scattered'
 $('season44').value=p.anemones?.season?.next?'season':'steady'
 $('choice42').value=p.curiosity?.mode??'off'
 $('choice41').value=p.personal?.mode??'off'
 $('warn40').value=p.warning?.mode??'off'
 $('ground39').value=p.reef86?'living':p.grounds?.mode??'off'
 options38()
 $('withHunters').checked=!p.column||!!p.predation
 $('founders').value=p.architecture||(p.column?'classic':'mixed')
 $('restart').showModal()
}
$('shuffle').onclick=()=>$('newseed').value=Math.random().toString(36).slice(2,9)
$('cancel').onclick=()=>$('restart').close()
$('newpond').onsubmit=e=>{
 e.preventDefault()
 const regime=$('regime').value||null
 timing=null
 strait=null
 p=pond($('newseed').value.trim(),true,$('founders').value,regime,!!regime,!!regime,null,regime==='column'&&['combined','v37'].includes($('system21').value)?schoolSize($('system21').value):54)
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
 if(!paused&&inhabited()&&!document.hidden&&!document.querySelector('dialog[open]')){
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
 DietView.options($('prey100'))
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
  if(p.pain&&p.orchard&&p.fly)AssociationMemory.enable(strait)
  if(p.pain&&p.orchard&&!p.hunt90)Hunt.enable(strait)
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
 DietView.start()
 if(location.hash==='#portrait'&&p.column&&p.cells.length){
  document.querySelector('[data-mode="inspect"]').click()
  $('portrait24').click()
 }
 sync();render();update();save();requestAnimationFrame(loop)
}
startColony()
