'use strict'

const W=typeof module==='undefined'?TankWidth:require('./tank-width'), H=720, TAU=2*Math.PI
const waterModel=typeof module==='undefined'?Liquid:require('./liquid')
const world=typeof module==='undefined'?Habitat:require('./habitat.js')
const eventCircuit=typeof module==='undefined'?EventBrain:require('./event-brain')
const responses=typeof module==='undefined'?Communication:require('./communication')
const deliberation=typeof module==='undefined'?(typeof Deliberation==='undefined'?null:Deliberation):require('./deliberation')
const lifeHistory=typeof module==='undefined'?(typeof LifeHistory==='undefined'?null:LifeHistory):require('./life-history')
const learningMind=typeof module==='undefined'?(typeof PlasticMind==='undefined'?null:PlasticMind):require('./plastic-mind')
const patientHunter=typeof module==='undefined'?Patient:require('./patient')
const rivalBrain=typeof module==='undefined'?Rivals:require('./rivals')
const hunterLearning=typeof module==='undefined'?Hunt:require('./hunter-learning')
const arms=typeof module==='undefined'?Arms:require('./arms.js')
const column=typeof module==='undefined'?Column:require('./column.js')
const cognition=typeof module==='undefined'?Cognition:require('./cognition.js')
const cortex=typeof module==='undefined'?Cortex:require('./cortex.js')
const plastic=typeof module==='undefined'?Plasticity:require('./plasticity.js')
const adaptation=typeof module==='undefined'?Adaptation:require('./adaptation.js')
const regions=typeof module==='undefined'?Regions:require('./regions.js')
const changing=typeof module==='undefined'?Changing:require('./changing.js')
const neurons=typeof module==='undefined'?Neurons:require('./neurons.js')
const language=typeof module==='undefined'?(typeof Language==='undefined'?null:Language):require('./language')
const familyBrain=typeof module==='undefined'?(typeof Family==='undefined'?null:Family):require('./family')
const marks=typeof module==='undefined'?(typeof FreeMarks==='undefined'?null:FreeMarks):require('./free-marks')
const nesting=typeof module==='undefined'?(typeof Nests==='undefined'?null:Nests):require('./nests')
const foodWeb=typeof module==='undefined'?(typeof FoodWeb==='undefined'?null:FoodWeb):require('./food-web')
const sea=typeof module==='undefined'?(typeof Sea==='undefined'?null:Sea):require('./sea')
const bodySense=typeof module==='undefined'?(typeof Body==='undefined'?null:Body):require('./body')
const kelp=typeof module==='undefined'?(typeof Kelp==='undefined'?null:Kelp):require('./kelp')
const places=typeof module==='undefined'?(typeof Places==='undefined'?null:Places):require('./places')
const socialBrain=typeof module==='undefined'?(typeof Social==='undefined'?null:Social):require('./social')
const integrated=typeof module==='undefined'?(typeof Integrated==='undefined'?null:Integrated):require('./integrated')
const undertow=typeof module==='undefined'?(typeof Undertow==='undefined'?null:Undertow):require('./undertow')
const judgment=typeof module==='undefined'?(typeof Judgment==='undefined'?null:Judgment):require('./judgment')
const digestion=typeof module==='undefined'?(typeof Digestion==='undefined'?null:Digestion):require('./digestion')
const plumes=typeof module==='undefined'?(typeof Plumes==='undefined'?null:Plumes):require('./plumes')
const relearning=typeof module==='undefined'?(typeof Relearning==='undefined'?null:Relearning):require('./relearning')
const sediment=typeof module==='undefined'?(typeof Silt==='undefined'?null:Silt):require('./silt')
const fanout=typeof module==='undefined'?(typeof Fanout==='undefined'?null:Fanout):require('./fanout')
const associations=typeof module==='undefined'?(typeof AssociationMemory==='undefined'?null:AssociationMemory):require('./experiments/live-sparse/memory')
const tasting=typeof module==='undefined'?(typeof Tasting==='undefined'?null:Tasting):require('./tasting')
const hydrodynamics=typeof module==='undefined'?(typeof Hydro==='undefined'?null:Hydro):require('./hydro')
const pleasureCentre=typeof module==='undefined'?(typeof Pleasure==='undefined'?null:Pleasure):require('./pleasure')
const nociception=typeof module==='undefined'?(typeof Pain==='undefined'?null:Pain):require('./pain')
const lateralLine=typeof module==='undefined'?(typeof Lateral==='undefined'?null:Lateral):require('./lateral')
const silhouettes=typeof module==='undefined'?(typeof Shadows==='undefined'?null:Shadows):require('./shadows')
const tailTypes=typeof module==='undefined'?(typeof Dialect==='undefined'?null:Dialect):require('./dialect')
const seasonModel=typeof module==='undefined'?(typeof Turnover==='undefined'?null:Turnover):require('./turnover')
const polyps=typeof module==='undefined'?(typeof Anemones==='undefined'?null:Anemones):require('./anemones')
const curiosityModel=typeof module==='undefined'?(typeof Curiosity==='undefined'?null:Curiosity):require('./curiosity')
const personalModel=typeof module==='undefined'?(typeof Personal==='undefined'?null:Personal):require('./personal')
const livingReef=typeof module==='undefined'?LivingReef:require('./living-reef')
const grounds=typeof module==='undefined'?(typeof Grounds==='undefined'?null:Grounds):require('./grounds')
const warningSense=typeof module==='undefined'?(typeof Warning==='undefined'?null:Warning):require('./warning')
const grazer=typeof module==='undefined'?(typeof Grazing==='undefined'?null:Grazing):require('./grazing')
const pursuit=typeof module==='undefined'?(typeof Pursuit==='undefined'?null:Pursuit):require('./pursuit')
const orchards=typeof module==='undefined'?(typeof Orchards==='undefined'?null:Orchards):require('./orchards')
const imagination=typeof module==='undefined'?(typeof Imagination==='undefined'?null:Imagination):require('./imagination')
const INPUTS=['Food L','Ahead','Food R','Peer L','Peer R','Hunger','Wall L','Wall','Wall R','A','B','C']
const HIDDEN=5, OUTPUTS=['Turn','Thrust','Emit A','Emit B','Emit C']
const MOTOR_OFFSET=(INPUTS.length+1)*HIDDEN
const RECURRENT=MOTOR_OFFSET+(HIDDEN+1)*OUTPUTS.length
const WEIGHTS=RECURRENT+HIDDEN*HIDDEN

function pond(seed,adaptive=false,architecture="classic",regime=null,variants=!!regime,adapt=false,basin=null,founders=54){
 let state=2166136261
 for(const c of seed)state=Math.imul(state^c.charCodeAt(0),16777619)
 const p={seed,state,t:0,supply:100,food:[],cells:[],births:0,history:[]}
 if(basin)p.basin=basin
 if(adaptive)Object.assign(p,{attention:true,reinforce:true,forecast:true})
 world.initialize(p)
 for(let i=0;i<100;i++)sprout(p)
 for(let i=0;i<founders;i++){
  const traits=Array.from({length:3},()=>.08+.84*random(p))
  hatch(p,random(p)*W,random(p)*H,traits,i+54*(basin?.i??0),0,52+random(p)*42)
 }
 initializeBrains(p)
 if(variants){p.variants=true;p.cohorts={}}
 if(architecture!=="classic")introduce(p,architecture)
 if(regime)changing.enable(p,regime)
 if(regime==='column')column.init(p)
 if(adapt){
  p.adapt=true
  for(const c of p.cells){
   c.rule=adaptation.inherit(p)
   p.origins[c.root].rule=c.rule
  }
 }
 record(p)
 p.start=p.history[0]
 return p
}

function random(p){
 p.state=(Math.imul(p.state,1664525)+1013904223)>>>0
 return p.state/4294967296
}

function sprout(p,patch=0){
 if(p.food.length>=220)return
 const draw=p.regime?changing.draw:random
 let x=draw(p)*W,y=draw(p)*H
 const clustered=draw(p)<.63
 // Always consume the same site draws across treatments.
 const index=clustered||p.regime?(draw(p)<.55?patch:Math.floor(draw(p)*4)):0
 if(clustered||p.weather?.bloom){
  const center=world.patches[p.weather?.bloom?p.weather.patch:index]
  const angle=x/W*TAU,r=(p.weather?.bloom?42:66)*Math.sqrt(y/H)
  x=center[0]+Math.cos(angle)*r
  y=center[1]+Math.sin(angle)*r
 }
 const f={x,y}
 if(p.regime)changing.mark(p,f)
 world.relocate(f,3)
 p.food.push(f)
}

function hatch(p,x,y,g,family,gen,e){
 p.births++
 const id=p.basin?p.basin.nextId:p.births
 if(p.basin)p.basin.nextId+=p.basin.stride??2
 const child={x,y,g,family,gen,e,id,age:0,a:random(p)*TAU}
 world.relocate(child,7)
 child.memory=[0,0,0,0,0]
 p.cells.push(child)
 return child
}

function resetFounders(p){
 p.history=[]
 if(p.cohorts){
  p.cohorts={}
  for(const c of p.cells)neurons.record(p,c,sheltered(c))
 }
 p.baseline=successRate(p.cells)
 record(p);p.start=p.history[0]
}

function successRate(cells){
 if(!cells.length)return null
 return cells.reduce((sum,c)=>sum+c.score,0)/(12*cells.length)
}

function record(p){
 const mean=i=>p.cells.reduce((s,c)=>s+c.g[i],0)/(p.cells.length||1)
 p.history.push({deep:p.cells.filter(c=>c.deep).length,hunters:p.predation?p.cells.filter(c=>c.hunter).length:0,t:p.t,n:p.cells.length,g:[0,1,2].map(mean),success:successRate(p.cells)})
 if(p.column&&p.cells.length)p.history.at(-1).z=p.cells.reduce((n,c)=>n+c.z,0)/p.cells.length
 if(p.race&&p.predation)p.history.at(-1).arms=arms.stats(p)
 if(p.history.length>151)p.history.shift()
}

function wrap(d,w){return d>w/2?d-w:d< -w/2?d+w:d}

// Preserve every v2 weight and the original open-water trials. New inputs
// are silent in those trials and legacy recurrent connections begin at zero.
function controller(p,old){
 const weights=[]
 const draw=scale=>(random(p)*2-1)*scale
 for(let i=0;i<HIDDEN;i++){
  for(let j=0;j<INPUTS.length;j++){
   weights.push(old&&j<6?old[i*7+j]:draw(j<6?1.2:.65))
  }
  weights.push(old?old[i*7+6]:draw(.08))
 }
 for(let i=0;i<OUTPUTS.length;i++){
  for(let j=0;j<=HIDDEN;j++){
   weights.push(old&&i<2?old[35+i*6+j]:draw(j===HIDDEN ? .08 : 1.2))
  }
 }
 for(let i=0;i<HIDDEN*HIDDEN;i++)weights.push(old?0:draw(.25))
 return weights
}

function initializeBrains(p){
 world.initialize(p)
 const initial=!p.origins
 if(initial){
  p.origins={}
  p.neuralStart=p.t
 }else{
  for(const root of Object.values(p.origins)){
   if(root.brain.length===47)root.brain=controller(p,root.brain)
  }
 }
 for(const c of p.cells){
  // Older ponds keep their bodies and other networks. Retire event stores.
  const m=c.temporal?.mind,b=c.palate
  if(m?.episodes){delete m.episodes;delete m.trace;integrated.resetDream(m)}
  if(m?.social&&!m.social.w)m.social=socialBrain.empty()
  if(b&&!b.flavor){
   delete b.taste;delete b.local;delete b.history;delete b.scents
   if(b.flex)delete b.flex.history
   if(c.personal)delete c.personal.taste.history
   if(c.fly){delete c.fly.last;delete c.fly.feedback}
   digestion.empty(b)
   if(c.nose)b.odor=plumes.weights()
  }
  if(c.mouth?.bins){
   const state=c.mouth.state
   tasting.hatch(p,c);c.mouth.state=state
  }
  c.memory??=[0,0,0,0,0]
  if(initial){
   c.brain=controller(p)
   c.root=c.id
   c.score=trial(c.brain)
   p.origins[c.id]={id:c.id,brain:c.brain,score:c.score}
  }else if(c.brain.length===47){
   c.brain=c.root===c.id?p.origins[c.root].brain:controller(p,c.brain)
  }
 }
 arms.init(p)
 if(initial)p.baseline=successRate(p.cells)
 return p
}

// Use a separate stream for structural changes. Do not perturb the food RNG.
function genetics(p){
 return ()=>{p.geneState=(Math.imul(p.geneState,1664525)+1013904223)>>>0;return p.geneState/4294967296}
}
function introduce(p,architecture){
 if(p.architecture||(!p.cells.length&&!p.basin))return
 p.architecture=architecture
 p.geneState=p.state
 p.evolve=true
 p.cost=1
 const rng=genetics(p)
 // Keep existing lineages intact when upgrading an older pond.
 const upgrade=p.history.length>0
 p.cells.forEach((c,i)=>{
  if(architecture==='mixed'&&i%2)return
  if(upgrade){
   c.root='deep-'+c.id
   p.origins[c.root]={id:c.id,brain:c.brain,rule:c.rule}
  }
  c.deep=cortex.create(rng)
  c.build=cortex.size(c.deep)
  neurons.record(p,c,sheltered(c))
  c.score=trial(c.brain,null,c.deep)
  Object.assign(p.origins[c.root],{deep:c.deep,score:c.score})
 })

 p.baseline=successRate(p.cells)
 if(p.history.length){
  p.brainStart=p.t
  // Preserve earlier history. Only compare scores since this intervention.
 }
}
function mutate(p,brain){
 return brain.map(w=>{
  if(random(p)>=.12)return w
  const shift=(random(p)-random(p))*.65
  return Math.max(-4,Math.min(4,w+shift))
 })
}

// Predation is opt-in. Switching it off makes every resident graze again.
// Toggling the experiment never rerolls a resident's inherited role.
function setPredation(p,enabled){
 p.predation=enabled
 const first=enabled&&p.hunts==null
 if(first){
  p.hunts=0
  p.captures=[]
  // Alternate the offset so hunters are not all drawn from the even
  // positions occupied by deep founders in mixed ponds.
  p.cells.forEach((c,i)=>{
   const offset=p.architecture==='mixed'?Math.floor(i/8)%2:0
   c.hunter=i%8===offset&&i+1<p.cells.length
  })
 }
 arms.init(p,first&&!p.t)
 if(p.race&&!p.t&&p.cohorts){
  p.cohorts={}
  for(const c of p.cells)neurons.record(p,c,sheltered(c))
 }
 if(p.hunt90)for(const c of p.cells)if(c.hunter){
  if(!c.hunt90)hunterLearning.hatch(c)
  if(p.rivals&&!c.rival)rivalBrain.hatch(c)
  if(p.hunting&&!c.intercept)hunterLearning.forecast.hatch(c)
  if(p.patient&&!c.patient)patientHunter.hatch(c,p.patient.ambush)
  if(p.life100&&!c.diet100)lifeHistory.predator(c)
  if(!enabled)hunterLearning.interrupt(p,c,'interrupted')
 }
 if(!enabled&&p.race)for(const c of p.cells)delete c.alarm
 const latest=p.history.at(-1)
 if(p.race&&latest.t===p.t)latest.arms=enabled?arms.stats(p):null
 if(latest.t===p.t)latest.hunters=enabled?p.cells.filter(c=>c.hunter).length:0
}
function sheltered(c){
 return !(c.z<120)&&world.caves.some(cave=>(c.x-cave.x)**2+(c.y-cave.y)**2<65**2)
}
// Prey age and region never confer immunity. Check the same physical
// cover and kinship rules at first sight and after movement.
function edible(c,victim){
 return !victim.hunter&&victim.id!==c.parent&&victim.parent!==c.id&&!sheltered(victim)
}
// Body-relative receptors. A contact directly behind excites both side receptors
// equally. The third food receptor distinguishes ahead from behind.
function observe(c,objects,range,signals,left,right,contacts,terrain,filter,targets,attention,memory,diet,race,forest,fan,sys,depth,thought){
 let nearest=-1, best=range*range, x=0, y=0, z=0
 const local=objects.length,edge=sys?.fringe,mixed=forest?.life100&&c.diet100
 if(edge&&(c.x<range||c.x>W-range||c.y<range||c.y>H-range)){
  objects=left===3?objects.concat(edge.fish):forest?objects.concat(edge.fish,edge.prey,mixed?edge.food.filter(f=>f.pod):[]):objects.concat(edge.food)
 }
 const contact=c.z==null?100:16**2
 for(let k=0;k<objects.length;k++){
  const obj=objects[k]
  if(obj===c)continue
  const dx=sys?.ocean?obj.x-c.x:wrap(obj.x-c.x,W), dy=sys?.ocean?obj.y-c.y:wrap(obj.y-c.y,H), dz=c.z==null?0:obj.z-c.z, d=dx*dx+dy*dy+dz*dz
  const limit=attention?(targets.length===4?targets[3].d:range*range):best
  if(d>=limit||(filter&&!filter(c,obj))||(race&&!obj.pod&&!arms.visible(c,obj,d,range))||(terrain&&world.blocked(c,dx,dy,dx*dx+dy*dy,dz,sys)))continue
  if(forest&&d>=contact){
   const flash=obj.morph100?.flash||0
   if(d>range*range*(1-.55*kelp.density(forest,obj)+.12*flash)**2)continue
  }
  let taste=diet?.digestion?digestion.estimate(diet,c,obj.mineral?3:obj.kind):diet?.regions?regions.estimate(diet,c,obj.kind):diet?changing.taste(c,obj,diet.t):0
  if(fan&&diet?.digestion&&!obj.mineral&&obj.bud==null)taste=fanout.taste(diet,c,fan,obj.kind,taste)
  if(fan&&diet?.tasting&&diet.context&&tasting.ordinary(obj)){
   if(diet.memory) taste=tasting.approach(c,obj.kind,taste)
   if(taste==null)continue
  }
  if(diet?.digestion&&taste<-.34&&c.body.hunger<.87)continue
  if(d>=contact&&taste<(diet?.regions?-1.05:-.35))continue
  if(d<best&&d<contact&&fan&&diet?.tasting)fan.mouthPrior=taste
  if(d<best){nearest=k;best=d;x=dx;y=dy;z=dz}
  if(attention){
   let j=targets.length
   while(j>0&&targets[j-1].d>d)j--
   const target={x:dx,y:dy,z:dz,d,taste}
   if(mixed)target.prey100=lifeHistory.kind(obj)
   if(diet?.pleasure?.mode==='full'&&diet.memory&&tasting.ordinary(obj))
    target.want=pleasureCentre.want(c.pleasure,c.body.hunger,obj.kind)
   targets.splice(j,0,target)
   if(targets.length>4)targets.pop()
  }
 }
 if(nearest<0)return -1
 if(targets){
  if(!attention)targets.push({x,y,z,d:best,weight:1})
  const cos=Math.cos(c.a),sin=Math.sin(c.a)
  for(const t of targets){
   t.dist=Math.sqrt(t.d)
   t.strength=1-t.dist/range
   t.side=(t.y*cos-t.x*sin)/Math.max(t.dist,.001)
   t.front=(t.x*cos+t.y*sin)/Math.max(t.dist,.001)
  }
  if(mixed&&!c.plasticMind)lifeHistory.rank(forest,c,targets)
  if(attention&&left===0&&c.loop100){
   if(!c.deliberation){
    const first=targets[0]
    lifeHistory.loop.compare(c,targets,depth,memory,thought,signals[5])
    if(mixed)targets.sort((a,b)=>b.priority-a.priority)
    if(first!==targets[0])targets[0].reordered100=true
   }
   if(best<contact&&nearest<local)targets.find(t=>t.d===best).mouth100=true
  }
  if(attention)cognition.attend(targets,signals,memory)
  if(contacts)for(const t of targets)contacts.push({...t,food:left===0})
  if(attention)return best<contact&&nearest<local?nearest:-1
 }else if(contacts)contacts.push({x,y,food:left===0})
 const dist=Math.sqrt(best), strength=1-dist/range
 const cos=Math.cos(c.a), sin=Math.sin(c.a), scale=strength/Math.max(dist,.001)
 const side=(y*cos-x*sin)*scale
 signals[left]=(strength-side)/2
 signals[right]=(strength+side)/2
 if(left===0)signals[1]=Math.max(0,(x*cos+y*sin)*scale)
 return best<contact&&nearest<local?nearest:-1
}

// Each row ends in a bias. The only motor commands come from the output layer.
function layer(weights,offset,inputs,count,memory){
 const values=[]
 for(let i=0;i<count;i++){
  let sum=0
  for(let j=0;j<inputs.length;j++)sum+=weights[offset++]*inputs[j]
  if(memory)for(let j=0;j<HIDDEN;j++)sum+=weights[RECURRENT+i*HIDDEN+j]*memory[j]
  values.push(Math.tanh(sum+weights[offset++]))
 }
 return values
}

function isHunter(_,other){return other.hunter}
// Only the smallest loose prey fit a juvenile hunter's mouth. Use the
// ordinary food path so neither the payload nor its eventual sign leaks.
function plankton(_,f){return f.kind===0&&f.site==null&&f.ground==null&&tasting.ordinary(f)}

// The close alarm is also used in the isolated silhouette experiment.
function peerSight(p,c,range,inputs,contacts,danger,race){
 observe(c,p.cells,range,inputs,3,4,contacts,p.field,p.predation?isHunter:null,danger,false,null,null,race,null,null,p.ledges)
}
// All nearby objects share one retina. Resolve what a jaw can physically
// swallow only after the policy runs. No role-dependent visual search.
function unifiedDecision(p,c,contacts,hunger,listen){
 const range=column.sight(p,c,32+128*c.g[1],0),views=[]
 const u=Math.cos(c.a),v=Math.sin(c.a),open=p.ledges?.ocean
 let mouth=null,best=16**2
 const quant=x=>Math.round(x*32)/32
 function see(objects,local=true){
  if(!objects)return
  for(const o of objects){
   if(o===c||o.held!=null)continue
   const x=open?o.x-c.x:wrap(o.x-c.x,W),y=open?o.y-c.y:wrap(o.y-c.y,H),z=o.z-c.z
   const d=x*x+y*y+z*z
   if(d>=Math.max(best,views.length===4?views[3].d:range**2)||world.blocked(c,x,y,x*x+y*y,z,p.ledges))continue
   if(local&&d<best){mouth=o;best=d}
   if(d>=range**2)continue
   const dist=Math.max(.01,Math.sqrt(d))
   const image=[quant(1-dist/range),quant((y*u-x*v)/dist),quant((x*u+y*v)/dist),quant(z/dist)]
   let i=views.length
   while(i&&views[i-1].d>d)i--
   // Apparent width and brightness vary with range, aspect and water.
   // Resolve the same optical quantities for every object.
   const aspect=Math.cos((o.a||0)-Math.atan2(y,x))
   const span=o.arms?16*(.59+.41*Math.min(1,(o.age??360)/360))*(.69+.39*o.arms.power):
    o.silver?8:o.pod?4:5*(o.size||1)
   const blur=1.35-.67*(c.hydro?.skin?.contrast??.6)
   const width=quant(Math.atan2(span*(1-.29*Math.abs(aspect)),dist)+.02*blur*Math.cos(.67*p.t+image[1]*3))
   const flash=quant(((o.patient?.glow?1:0)+(o.morph100?.flash||0))*image[0])
   views.splice(i,0,{d,image,x,y,z,width,flash})
   if(views.length>4)views.pop()
  }
 }
 see(p.food);see(p.cells);see(p.web?.shoal?.fish);see(p.nests?.objects)
 const fringe=p.ledges?.fringe
 if(fringe){see(fringe.food,false);see(fringe.fish,false);see(fringe.prey,false)}
 if(contacts)for(const {x,y,z} of views)contacts.push({x,y,z})
 const retina113=views[0]?.image||[0,0,0,0],second=views[1]?.image
 const [strength,side,front]=retina113
 const inputs=[strength,side,front,second?.[0]||0,second?.[1]||0,hunger,0,0,0,0,0,0]
 world.whiskers(c,inputs,contacts)
 const waves=p.language?language.receive(p,c,inputs,null,listen):null
 const nerves=bodySense.currents(c.body),hurt=p.pain&&nociception.sense(p,c)
 if(p.hydro)hydrodynamics.project(c,nerves)
 if(hurt)nociception.project(c,hurt,nerves)
 const deep=c.deep?cortex.forward(c.deep,inputs,p.memory?c.gated:null,c.lesion,nerves):null
 const a={inputs,nerves,deep,hurt,retina113,images:views.flatMap(t=>t.image.concat(t.width,t.flash)),range,targets:[],
  meal:-1,victim:null,fan:p.fly?fanout.begin(p,c):null,heading:c.a,shear:{}}
 integrated.plan(p,c,a)
 learningMind.act(p,c,a,waves)
 a.hidden=a.neural113.state.slice(0,HIDDEN)
 if(p.language)language.encode(p,c,a,waves)
 if(!a.rest&&a.actuators.jaw>0&&mouth&&c.nest?.load==null&&!c.digest&&c.gut.packets.length<digestion.capacity){
  const hunter=c.hunter&&p.predation,index=p.food.indexOf(mouth)
  if(index>=0&&(!hunter||mouth.pod))a.meal=index
  else if(hunter&&(mouth.silver||p.cells.includes(mouth))&&(!mouth.hunter||p.rivals))a.victim=mouth
 }
 return a
}
function decide(p,c,contacts,hunger=c.body?.hunger??Math.max(0,1-c.e/118),listen){
 if(c.plasticMind?.unified)return unifiedDecision(p,c,contacts,hunger,listen)
 const hunting=p.predation&&c.hunter
 // The starter-diet trial uses the same plankton filter and gut as the
 // food web without changing food production.
 const mixed=hunting&&p.life100&&c.diet100
 const fry=hunting&&!mixed&&c.age<(p.nursery?.planktonUntil??(p.web?.nursery?changing.maturity:0))
 const race=p.predation&&p.race
 const range=p.column?column.sight(p,c,32+128*c.g[1],race&&hunting?(c.sprint?54:38):0):changing.range(p,c)
 const inputs=[0,0,0,0,0,hunger,0,0,0,0,0,0]
 const targets=p.column||p.attention||p.forecast||p.reinforce?[]:null
 const memory=p.memory===false?null:c.memory
 const thought=c.loop100?.gate&&!c.deliberation?{forecast:p.forecast}:null
 const view=p.navigation?kelp.glimpse(p,c,range):null
 let meal=-1,victim=null,route
 const fan=p.fly&&p.memory?fanout.begin(p,c):null
 const full=c.gut&&c.gut.packets.length>=digestion.capacity
 if(hunting&&!fry){
  const prey=p.web?.shoal?p.cells.concat(p.web.shoal.fish):p.cells
  if(mixed)for(const f of p.food)if(f.pod)prey.push(f)
  const filter=mixed?(h,v)=>v.pod||edible(h,v)&&!(p.nests&&nesting.cover(p,v)):
   p.nests?(h,v)=>edible(h,v)&&!nesting.cover(p,v):edible
  const index=observe(c,prey,range,inputs,0,2,contacts,p.field,filter,targets,p.attention,memory,null,race,p.forest?p:null,null,p.ledges,p.life100?.depth,thought)
  if(index>=0&&!c.digest&&!full){
   if(mixed&&prey[index].pod)meal=p.food.indexOf(prey[index])
   else victim=prey[index]
  }
 }else if(!full){
  meal=observe(c,p.food,range,inputs,0,2,contacts,p.field,fry?plankton:null,targets,p.attention,memory,
   !c.plasticMind&&p.reinforce&&p.weather?.diet?p:null,null,null,fan,p.ledges,p.life100?.depth,thought)
  if(!c.plasticMind&&p.regions&&!p.navigation&&!inputs[0]&&!inputs[2]){
   const place=regions.destination(p,c)
   if(place)changing.cue(p,c,320,inputs,targets,contacts,place)
  }
  if(!c.plasticMind&&p.weather?.flash&&!inputs[0]&&!inputs[2])changing.cue(p,c,range,inputs,targets,contacts)
 }
 // Preserve the prey-only observation before navigation adds remembered targets.
 const prey90=p.hunt90&&hunting&&!fry&&targets[0]
 const second90=prey90&&targets[1]
 if(!c.plasticMind&&view&&!targets.length){
  route=places.recall(p,c,view,hunger)
  if(route)places.guide(c,route,inputs,targets,contacts)
 }
 // In the experiment the peer receptors distinguish nearby hunters.
 const danger=p.predation&&p.evade!==false&&!hunting&&(p.forecast||p.reinforce)&&!sheltered(c)?[]:null
 peerSight(p,c,range,inputs,contacts,danger,race)
 let reception
 const listener=p.social&&p.memory?{}:null
 if(listener&&p.outcomes){
  // Only local conditions and already available receptors reach the learner.
  const b=c.body
  listener.context=[hunger,b.breath,b.distress,b.pressure,b.change,+(danger?.[0]?.dist<72),
   route?0:Math.min(1,inputs[0]+inputs[2]),route?0:inputs[1]]
 }
 if(p.field){
  world.whiskers(c,inputs,contacts)
  if(p.language)reception=language.receive(p,c,inputs,listener,listen)
  else if(p.column)column.sense(p,c,inputs)
  else world.sense(p,c,inputs)
  if(p.regions&&!p.plumes)regions.sense(p,c,inputs)
 }
 const hidden=layer(c.brain,0,inputs,HIDDEN,p.memory===false?null:c.memory)
 const raw=layer(c.brain,MOTOR_OFFSET,hidden,OUTPUTS.length)
 const nerves=c.body?bodySense.currents(c.body):null
 const vibration=p.lateral?lateralLine.read(p,c,nerves):null
 const hurt=p.pain?nociception.sense(p,c):null
 const warning=p.warning?warningSense.read(p,c,nerves,view):null
 const affect=p.pleasure?pleasureCentre.project(c,nerves,targets):null
 if(p.hydro)hydrodynamics.project(c,nerves)
 if(hurt)nociception.project(c,hurt,nerves)
 if(fan)fanout.project(c,fan,nerves)
 if(p.fly?.association)associations.connect(p,c,nerves)
 const nectar=p.orchard&&!hunting?orchards.sense(p,c):null
 if(nectar)orchards.project(nectar,nerves)
 if(p.digestion)digestion.project(c,nerves)
 if(p.plumes&&p.plumes.mode!=='quiet')plumes.project(c,nerves)
 const shear=p.anticipation?undertow.project(p,c,nerves):null
 const scene100=p.life100&&lifeHistory.scene(p,c,range,nerves)
 const deep=c.deep?cortex.forward(c.deep,inputs,memory?c.gated:null,c.lesion,nerves):null
 // A residual pathway retains ancestral movement and signal policies.
 if(deep)for(let i=0;i<raw.length;i++)raw[i]=.4*raw[i]+.6*deep.outputs[i]
 const [turn,drive,a,b,d]=raw
 // Negative outputs mean silence. Secretion costs energy.
 const emit=p.signals?[Math.max(0,a),Math.max(0,b),Math.max(0,d)]:[0,0,0]
 const action={deep,inputs,hidden,turn,thrust:(1+drive)/2,meal,emit,victim,targets}
 if(c.loop100){
  if(thought?.passes)action.thought=thought
  action.reordered100=!!targets[0]?.reordered100
  action.loopCode=targets.find(t=>t.mouth100)?.loopCode
 }
 if(scene100)action.scene100=scene100
 if(hunting&&p.hunt90){
  action.ready90=!fry&&!full&&!c.digest
  if(prey90)action.sight90=hunterLearning.sight(prey90)
  if(second90)action.second90=hunterLearning.sight(second90)
 }
 if(affect)action.affect=affect
 if(warning)action.warning=warning
 if(hurt)action.hurt=hurt
 if(fan)action.fan=fan
 if(fan?.mouthPrior!=null)action.mouthPrior=fan.mouthPrior
 if(view)Object.assign(action,{view,route,range,heading:c.a,pressure:c.body.pressure,breath:c.body.breath,ache:c.body.distress})
 if(view&&p.memory&&p.routes&&p.reinforce&&!p.frozen&&!full&&(!hunting||fry)&&meal<0)
  places.inspect(p,c,action,world.blocked)
 if(listener?.contact)action.contact=listener.contact
 if(c.body)action.nerves=nerves
 if(shear)action.shear=shear
 if(p.outcomes)action.poor=c.body.breath>.5
 if(p.integrated)integrated.plan(p,c,action,danger?.[0])
 if(c.plasticMind){
  // Take the nearest visible contact before steering, without a food
  // value, species label, recommended action or remembered destination.
  const t=targets[0]
  action.retina113=t?[t.strength,t.side,t.front,t.z/Math.max(1,t.dist)]:[0,0,0,0]
  learningMind.act(p,c,action,reception)
  if(p.language)language.encode(p,c,action,reception)
  if(action.integration.next.asleep)integrated.rest(action)
  return action
 }
 if(action.contact&&!action.integration.sky.hazard&&!action.integration.next.asleep)
  socialBrain.steer(action,action.contact)
 if(targets){
  const threat=danger?.[0]
  const evade=threat&&threat.dist<72
  cognition.plan(p,c,action,evade?danger:targets,contacts,evade)
 }
 if(p.column)column.command(p,c,action)
 if(action.contact?.ascent&&!action.integration.sky.hazard&&!action.integration.next.asleep)
  action.dive=Math.max(-1,action.dive-.75*action.contact.ascent*Math.sqrt(action.contact.level))
 if(race){
  if(p.rivals&&hunting)action.range=range
  action.base??=[action.turn,action.thrust]
  arms.act(p,c,action,danger)
 }
 if(p.pursuit)pursuit.plan(p,c,action)
 if(action.pursuit)action.nectar=nectar
 else if(p.orchard)orchards.plan(p,c,action,nectar)
 if(p.anemones)polyps.plan(p,c,action)
 if(p.film)grazer.plan(p,c,action)
 if(p.ledges)world.ledges.plan(p,c,action)
 if(p.imagination)imagination.plan(p,c,action)
 if(p.curiosity)curiosityModel.plan(p,c,action)
 if(p.shadows)silhouettes.plan(p,c,action,range)
 if(p.nests&&!p.nests.free)nesting.plan(p,c,action,danger?.[0])
 if(action.journey&&action.builder?.output)delete action.journey
 if(p.navigation?.trail)places.cells.plan(p,c,action,pursuit.motor)
 if(p.social&&p.pursuit){
  if(p.nests&&!p.nests.free&&p.memory&&responses.listening(p,c)&&!action.integration.next.asleep){
   const shelf=action.builder?.tracks??nesting.scan(p,c,Math.min(95,range))
   if(shelf)responses.readMark(p,c,action,shelf.state,socialBrain.traits(c))
  }
  responses.orient(p,c,action,pursuit.motor)
 }
 if(p.events92)eventCircuit.guide(p,c,action)
 if(p.nests?.free)marks.plan(p,c,action,danger?.[0])
 if(race&&p.social&&p.forest&&p.nursery&&p.care!==false)familyBrain.plan(p,c,action,danger?.[0])
 if(hurt)nociception.reflex(action,hurt)
 if(vibration)lateralLine.reflex(p,c,action,vibration)
 if(warning)warningSense.steer(c,action)
 if(p.ledges)world.ledges.motor(c,action)
 if(p.hydro?.optic)hydrodynamics.optic.plan(p,c,action)
 if(p.impact)(typeof module==='undefined'?Impact:require('./impact')).plan(p,c,action)
 if(p.release)(typeof module==='undefined'?ReleaseTouch:require('./release-touch')).plan(p,c,action)
 if(c.deliberation)deliberation.plan(p,c,action)
 if(race||p.imagination){
  if(action.path){
   action.path=[]
   cognition.forecast(c.experience.motion,c,action.turn,action.thrust,action.path)
  }
 }
 if(hunting&&c.sprint)hunterLearning.forecast.sprint(c,action)
 if(p.language)language.encode(p,c,action,reception)
 if(action.integration?.next.asleep)integrated.rest(action)
 else if(hunting&&!victim&&!c.digest&&!full&&(p.web?.flexible&&c.body.hunger>.65||
         p.web?.overlap&&c.age>=changing.maturity&&c.age<changing.maturity+100)){
  // After steering, a mixed diet allows a hungry hunter to eat on
  // contact. The separate overlap trial admits only small plankton.
  action.meal=observe(c,p.food,16,[],0,2,null,p.field,p.web.overlap?plankton:null,null,false,memory,p,null,null,fan,p.ledges)
  if(fan?.mouthPrior!=null)action.mouthPrior=fan.mouthPrior
 }
 return action
}

function remember(c,action){
 if(action.deep)c.gated=action.deep.state
 for(let j=0;j<HIDDEN;j++)c.memory[j]+=.25*(action.hidden[j]-c.memory[j])
}

function move(c,action,p){
 const [motor,,agility]=c.g
 const stride=p?.predation&&c.hunter?(c.digest ? .72 : 1.24):1
 let speed=(1.25+motor*3)*action.thrust*stride*(action.stride??1)
 const axialSpeed=speed
 if(p?.ledges)speed=world.ledges.rotate(c,action,speed)
 c.a=wrap(c.a+(p?.ledges?c.yawRate:(.055+.38*agility)*action.turn),TAU)
 if(p?.sea){
  // Animation and the wake use the same phase, integrated once per stroke.
  c.effort=Math.abs(action.thrust)
  c.stroke=((c.stroke??c.id*3)+(action.rest ? .035:.09+.37*c.effort))%TAU
 }
 if(p?.hydro)return hydrodynamics.move(p,c,action,axialSpeed)
 if(p?.column)column.swim(p,c,action)
 if(c.body){
  if(c.bank&&action.sideForce){
   c.body.vx-=.34*action.sideForce*Math.sin(c.a)
   c.body.vy+=.34*action.sideForce*Math.cos(c.a)
  }
  bodySense.propel(p,c,speed)
  if(p.ledges)world.ledges.commit(p,c,action,world.ledges.resolve(p.ledges,c,7)||action.bump)
  return
 }
 if(p)return world.drift(p,c,7,speed*Math.cos(c.a),speed*Math.sin(c.a))
 c.x=(c.x+speed*Math.cos(c.a)+W)%W
 c.y=(c.y+speed*Math.sin(c.a)+H)%H
}

function calibrate(c){
 const exp=c.experience=cognition.experience()
 Object.assign(exp.motion,{turn:.055+.38*c.g[2],speed:1.25+3*c.g[0],steps:6})
}

function seasonParticle(p,food){
 if(p.reef86)livingReef.settle(p,food)
 if(p.relearning)relearning.condition(p,food)
 if(p.tasting)tasting.coat(p,food)
 if(p.grounds)grounds.intercept(p,food)
}

function step(p,observeStroke,observer){
 if(!p.cells.length&&!p.basin)return
 const neural=p.life100?.mode==='unified'
 p.t++
 if(p.anemones)seasonModel.tick(p)
 if(p.curiosity)curiosityModel.phase(p)
 if(p.regions)regions.tick(p)
 if(p.regime)p.weather=changing.conditions(p)
 if(p.grounds)grounds.tick(p)
 if(p.reef86)livingReef.tick(p)
 if(p.orchard)orchards.tick(p)
 if(p.liquid)waterModel.tick(p)
 // Sparse frontier districts share a fixed refresh budget for transport.
 // Body, memory, perception and learning still run on every stroke.
 const cadence=p.basin?.cadence??1
 const waterDue=cadence===1||Math.floor((p.t-p.sea.since)/8)%cadence===p.basin.slot
 if(p.sea&&waterDue)sea.tick(p)
 if(p.silt)sediment.tick(p)
 if(p.nests)nesting.tick(p)
 if(p.plumes&&waterDue)plumes.tick(p)
 const {factor,patch}=world.climate(p)
 if(p.column)for(const f of p.food){
  if(f.pod)foodWeb.kick(p,f)
  column.drift(p,f)
  if(p.ledges)world.ledges.resolve(p.ledges,f,3)
  if(p.relearning)relearning.condition(p,f)
  if(p.tasting)tasting.coat(p,f)
 }
 else if(p.currents)for(const f of p.food)if(f.site==null)world.drift(p,f,3)
 if((p.t+(p.basin?.id??0))%4===0&&(cadence===1||Math.floor(p.t/4)%cadence===p.basin.slot))(p.column?column:world).mix(p)
 if(p.web?.shoal)foodWeb.school.step(p,foodWeb)
 if(p.hydro?.touch)hydrodynamics.touch.prepare(p)
 if(p.language)language.begin(p)
 const socialActions=p.social?new Map():null
 const launches=[],deposits=[],attacks=[],alerts=[],learning=new Map()
 const rate=(p.column?2.35:p.regions?1.55:.83)*p.supply/100*factor
 if(p.web)foodWeb.bloom(p,factor,seasonParticle)
 else for(let j=Math.floor(rate+(p.regime?changing.draw(p):random(p)));j>0;j--){
  if(p.regions){
   const food=regions.spawn(p,changing.draw)
   if(p.column)column.place(p,food)
   if(p.sea)sea.place(p,food)
   if(p.ledges&&food)world.ledges.resolve(p.ledges,food,3)
   seasonParticle(p,food)
  }
  else sprout(p,p.seasons?patch:0)
 }
 for(let i=p.cells.length-1;i>=0;i--){
  const c=p.cells[i], [motor,sense,agility]=c.g
  if(p.regions&&!p.navigation)regions.arrive(p,c)
  if(p.assay)p.assay.ticks++
  if(p.plumes)plumes.breathe(p,c)
  if(p.web)c.intakeWeb=c.toxin=0
  if(p.hydro?.senses)hydrodynamics.sense(p,c)
  if(p.pleasure)pleasureCentre.tick(p,c)
  if(p.digestion)digestion.tick(p,c)
  if(p.pain)nociception.tick(c)
  const action=decide(p,c,undefined,undefined,observer?.hear)
  if(observer)observer.decision(p,c,action)
  if(!neural&&p.events92)eventCircuit.commit(p,c,action)
  if(!neural&&p.impact)(typeof module==='undefined'?Impact:require('./impact')).commit(p,c,action)
  if(!neural&&p.shadows)silhouettes.commit(p,c,action)
  if(!neural&&p.lateral)lateralLine.commit(p,c,action)
  if(!neural&&p.curiosity)curiosityModel.commit(p,c,action)
  if(p.personal&&!c.plasticMind)personalModel.commit(p,c,action)
  const energy=c.e
  if(c.plasticMind)learningMind.commit(p,c,action)
  if(c.workspace)(typeof module==='undefined'?SharedMind:require('./shared-mind')).commit(p,c,action)
  const asleep=p.integrated&&integrated.commit(p,c,action)
  if(p.fly)fanout.commit(p,c,action)
  if(p.language)language.commit(p,c,action,launches)
  if(p.social){
   socialActions.set(c,action)
   if(!neural&&p.memory&&p.signals&&!p.language.deaf){
    c.e-=socialBrain.fee
    p.social.energy+=socialBrain.fee
   }
  }
  if(p.predation&&p.race){
   if(!neural&&c.sprint&&c.hunter)hunterLearning.forecast.recover(c,action)
   c.e-=action.cost
   alerts.push([c,action.alarm])
   if(action.relay)p.race.alarms++
   if(c.hunter)c.surfacing=!!action.surfacing
  }
  if(action.victim)attacks.push([c,action.victim])
  if(c.digest)c.digest--
  if(action.withdraw)c.pain.withdrawals++
  if(!neural&&p.pursuit)pursuit.commit(p,c,action)
  if(p.life100)lifeHistory.commit(p,c,action)
  if(c.deliberation)deliberation.commit(p,c,action)
  if(p.nests)nesting.commit(p,c,action)
  if(!neural&&p.tasting)tasting.contact(p,c,action)
  if(p.shore95&&!c.hunter&&c.age<180){
   p.shore95.fryTicks++
   if(kelp.atShore(p,c)){
    p.shore95.covered++
    if(action.meal>=0)p.shore95.meals++
   }
  }
  if(action.meal>=0){
   const [f]=p.food.splice(action.meal,1)
   if(p.predation&&c.hunter){
    if(p.web?.nursery||p.nursery?.planktonUntil){
     if(p.web)p.web.plankton++
     c.planktonMeals=(c.planktonMeals??0)+1
    }else if(p.web)p.web.incidental++
   }
   const preyMeal=f.pod&&p.life100&&p.predation&&c.hunter
   let gain=preyMeal?Math.min(f.pod.mysid?47:34,.76*f.pod.energy):
    f.bud!=null?26:f.mineral?32:changing.eat(p,c,f)
   if(f.pod){
    const stock=f.pod.mysid?p.web.mysids:p.web.pods
    stock[p.predation&&c.hunter?'hunter':'grazer']++
    if(preyMeal){
     action.catch90='landed'
     action.prey100=lifeHistory.kind(f);c.diet100.meals[action.prey100]++
    }
    gain=Math.min(gain,f.pod.energy)
   }
   if(f.bed86!=null)livingReef.harvest(p,f)
   if(f.ground!=null)grounds.harvest(p,c,f)
   if(f.orchard!=null)orchards.harvest(p,c,f)
   else if(f.bud!=null)p.forest.garden.eaten++
   if(f.sifted!=null){
    p.silt.eaten++
    if(c.id!==f.sifted)p.silt.shared++
    const event=p.silt.recent.find(r=>r.t===f.siftedAt&&r.id===f.sifted)
    if(event){event.eater=c.id;event.eatenAt=p.t}
   }
   if(f.mineral&&p.assay)p.assay.intake+=gain
   if(p.digestion){
    digestion.swallow(p,c,action,preyMeal?4:f.mineral?3:f.kind,gain)
    if(p.web)c.gut.packets.at(-1).organic=foodWeb.price(f)
   }
   else{
    c.e+=gain
    if(p.social)action.intake=gain
   }
   if(p.stats)p.stats[+!!c.deep].intake+=gain
  }
  if(!asleep&&p.memory)remember(c,action)
  const {x,y,a}=c
  if(action.imaging?.arm===3)sediment.sweep(p,c,action)
  if(!neural&&p.warning)c.warning.touch.fill(0)
  move(c,action,p)
  if(p.liquid)waterModel.kick(p,c,action)
  if(p.release)(typeof module==='undefined'?ReleaseTouch:require('./release-touch')).finish(p,c,action)
  if(p.nests)nesting.follow(p,c)
  if(p.anemones)polyps.contact(p,c,action)
  if(!neural&&p.warning)warningSense.commit(p,c,action)
  if(c.groundVisits)grounds.track(p,c)
  if(p.orchard)orchards.track(p,c,x)
  if(!neural&&p.anticipation)undertow.commit(p,c,action)
  if(neural||asleep){c.pending=null;c.track=null}
  else if(p.frozen)cognition.advanceTrack(c,action,action.motionCue?.dx??wrap(c.x-x,W),action.motionCue?.dy??wrap(c.y-y,H))
  else if(p.forecast||p.reinforce)cognition.learn(p,c,action,x,y,a,W,H)
  if(c.deliberation)deliberation.moved(c,action)
  if(action.thought)lifeHistory.loop.progress(c,action)
  if(c.loop100?.school)lifeHistory.loop.carry(p,c,action)
  if(p.signals){
   deposits.push(c,action.emit)
   c.e-=.006*action.emit.reduce((sum,v)=>sum+v,0)
  }
  c.age++
  if(p.regime&&c.age>=(p.nursery?.elder??changing.elder))c.e-=.05
  if(p.stats)p.stats[+!!c.deep].ticks++
  let metabolism=p.column ? .45:p.regions ? .74:1
  if(p.race&&p.predation&&c.hunter)metabolism=action.rest ? .17:.32
  if(asleep)metabolism*=.3
  // Only this body debit changes. Keep brain, fins, breathing and meals intact.
  if(p.nursery?.bodyCost!=null)metabolism*=p.nursery.bodyCost
  c.e-=metabolism*(.09+.18*motor**2*(.35+.65*action.thrust**2)+.13*sense**2+.075*agility**2)
  if(c.deep){
   c.e-=c.build.cost*p.cost
   action.gain=c.e-energy+(action.swallowed?4:0)
   if(c.body)action.discomfort=Math.max(c.body.distress,c.gut?.nausea??0,action.hurt?.severity??0)
   if(!neural&&!p.frozen&&!asleep)learning.set(c,action)
  }
  if(c.patient&&p.predation)c.patient.burn+=Math.max(0,energy+c.intakeWeb-c.e+c.toxin+Math.min(0,c.e))
  if(p.web)foodWeb.spend(p,c,energy)
  if(c.e<=0||c.age>=(p.regime?p.nursery?.lifespan??changing.lifespan:1300)){
   if(p.nursery)(p.nursery.deaths??={energy:0,age:0,hunted:0})[c.e<=0?'energy':'age']++
   if(p.curiosity)p.curiosity.missed+=c.curiosity.pending.length
   if(p.personal)personalModel.lost(p,c)
   if(p.nests)nesting.leave(p,c)
   if(p.web)foodWeb.carcass(p,c)
   action.dead=true
   p.cells.splice(i,1)
   continue
  }
  // Conception reserves 55 energy for one offspring and spends 8. A
  // gestating parent still has to survive until delivery.
  if(p.regime){
   const recovering=p.nursery?.spacing&&(!c.hunter||p.nursery.capacity)?p.nursery:null
   if(p.broodRoom!==0&&!c.due&&c.age>=(recovering?recovering.ripe??270:changing.maturity)&&c.e>=(recovering?recovering.need??145:118)&&
      (!recovering||p.t>=(c.nextBrood??0))&&
      (!recovering?.capacity||p.cells.length+p.cells.filter(o=>o.due).length<recovering.capacity)){
    if(p.broodRoom!=null)p.broodRoom--
    c.e-=63
    if(p.web)foodWeb.respire(p,c,8-foodWeb.tissue)
    c.due=p.t+changing.gestation
   }
   if(!c.due||p.t<c.due)continue
   if(recovering)c.nextBrood=p.t+(recovering.gap??240)
   delete c.due
  }else{
   if(c.e<118)continue
   c.e=(c.e-8)/2
  }
  const genes=p.assay?c.g.slice():c.g.map(x=>Math.min(1,Math.max(0,x+.18*(random(p)-random(p)))))
  const child=hatch(p,c.x,c.y,genes,c.family,c.gen+1,p.regime?55:c.e)
  child.a=wrap(c.a+Math.PI,TAU)
  if(p.column){child.x=c.x;child.y=c.y;column.hatch(p,child,c)}
  if(p.language)language.hatch(p,child,c)
  if(p.integrated)integrated.hatch(p,child,c)
  if(p.social)socialBrain.hatch(p,child,c)
  if(p.events92)eventCircuit.hatch(p,child)
  if(p.physiology)bodySense.hatch(p,child,c)
  if(p.navigation)places.hatch(child)
  if(p.anticipation)undertow.hatch(p,child,c)
  if(p.judgment)judgment.hatch(p,child,c)
  if(p.digestion)digestion.hatch(p,child,c)
  if(p.plumes)plumes.hatch(p,child,c)
  if(p.relearning)relearning.hatch(p,child,c)
  if(p.imagination)imagination.hatch(p,child,c)
  if(p.fly)fanout.hatch(p,child,c)
  if(p.shadows)silhouettes.hatch(child)
  if(p.tasting)tasting.hatch(p,child)
  if(p.ledges)world.ledges.hatch(child,c)
  if(p.orchard)orchards.hatch(child)
  if(p.pain)nociception.hatch(child,c)
  if(p.pleasure)pleasureCentre.hatch(child,c)
  if(p.hydro)hydrodynamics.hatch(child,c,p)
  if(p.warning)warningSense.hatch(child)
  if(p.anemones)polyps.hatch(child)
  if(p.anemones?.fins)tailTypes.born(child,p.anemones,c)
  if(p.anemones?.fins?.patience)polyps.born(child,c,p.anemones.fins.seed)
  if(p.lateral)lateralLine.hatch(p,child,c)
  if(p.curiosity)curiosityModel.hatch(p,child,c)
  if(p.personal)personalModel.hatch(child,p.personal.style)
  if(p.pursuit)pursuit.hatch(child)
  if(p.film)grazer.hatch(child)
  if(p.nests)child.nest=nesting.mind()
  child.parent=c.id
  child.root=c.root
  if(p.assay){
   // Hold the founder genotypes fixed during matched fitness trials.
   child.brain=c.brain;child.deep=c.deep;child.build=c.build
   child.rule=c.rule;child.strategy=c.strategy;child.score=c.score
   calibrate(child)
   continue
  }
  child.brain=mutate(p,c.brain)
  if(p.regions)child.strategy=regions.inherit(p,c)
  if(p.adapt||c.rule)child.rule=adaptation.inherit(p,c)
  if(c.deep){
   const rng=genetics(p)
   child.deep=cortex.mutate(c.deep,rng,p.evolve?undefined:1,p.variants?neurons.rng(p):null)
   child.build=cortex.size(child.deep)
  }
  // In isolated comparisons the open-water assay never affects fitness.
  if(p.stats){p.stats[+!!c.deep].births++;child.score=0}
  else child.score=trial(child.brain,null,child.deep)
  if(p.hunts!=null){
   child.hunter=c.hunter
   if(p.race)arms.inherit(p,child,c)
   if(p.predation&&random(p)<.025&&!p.race?.fixedRoles)child.hunter=!c.hunter
   if(p.race&&child.hunter){
    if(p.hunt90)hunterLearning.hatch(child)
    if(p.rivals)rivalBrain.hatch(child)
    if(p.hunting)hunterLearning.forecast.hatch(child)
    if(p.patient)patientHunter.hatch(child,p.patient.ambush,c)
    if(c.originalHunter)child.originalHunter=true
    if(!c.hunter)p.race.recruits++
   }
  }
  if(p.life100)lifeHistory.hatch(p,child,c)
  if(p.social&&p.forest&&p.nursery&&p.care!==false&&p.memory&&!child.hunter&&!c.hunter)
   familyBrain.birth(child,c)
  if(child.deep)neurons.record(p,child,sheltered(child))
 }
 if(p.silt)sediment.release(p)
 // Only direct sightings propagate, exactly one tick later.
 for(const [c,alarm] of alerts)c.alarm=alarm??null
 if(!neural&&p.race&&p.predation&&socialActions&&p.nursery&&p.care!==false)familyBrain.resolve(p,socialActions,nociception)
 // Resolve captures after movement and births so removing prey cannot
 // shift an unprocessed swimmer. A shared victim feeds at most one hunter.
 for(const [hunter,prey] of attacks){
  const i=(prey.silver?p.web.shoal.fish:p.cells).indexOf(prey)
  const huntAction=p.hunt90&&socialActions.get(hunter)
  if(huntAction&&i<0)huntAction.contested90=true
  const rival=!!(p.rivals&&prey.hunter&&(neural||huntAction?.rival108?.k===0))
  if(i<0||!p.cells.includes(hunter)||(!rival&&(neural?sheltered(prey):!edible(hunter,prey)))||
     (rival&&sheltered(prey))||p.nests&&nesting.cover(p,prey))continue
  if(rival){
   const other=socialActions.get(prey)
   if(other&&rivalBrain.witness(other,hunter))other.challenged108=true
   if(!rivalBrain.fits(hunter,prey)){
    huntAction.catch90='defended'
    hunter.digest=12;hunter.recovering=p.t+13
    p.race.blocks++
    if(p.pain)nociception.defend(hunter,prey)
    continue
   }
  }
  if(socialActions?.get(hunter)?.repelled){
   if(huntAction)huntAction.catch90='defended'
   continue
  }
  if(p.reef86&&hunter.canopy86)p.reef86.strikes++
  if(p.race&&!prey.silver&&arms.defend(p,hunter,prey)){
   if(huntAction)huntAction.catch90='defended'
   if(p.pain)nociception.defend(hunter,prey)
   continue
  }
  if(p.reef86&&hunter.canopy86)p.reef86.kills++
  if(p.race)p.race.kills[hunter.arms.style]++
  if(!prey.silver){
   if(p.shore95&&prey.age<180&&kelp.atShore(p,prey))p.shore95.caught++
   if(p.nursery)(p.nursery.deaths??={energy:0,age:0,hunted:0}).hunted++
   if(p.nests)nesting.leave(p,prey)
   p.cells.splice(i,1)
   if(p.curiosity)p.curiosity.missed+=prey.curiosity.pending.length
   if(p.personal)personalModel.lost(p,prey)
  }
  // In the column even a hungry swimmer has body mass. A kill supplies
  // tissue plus some stored energy, with a hard limit per meal.
  const gain=prey.silver?foodWeb.school.take(p,prey,foodWeb):p.web?foodWeb.portion(prey,p.web.larger):p.race?Math.min(58,17+prey.e*.63):Math.min(58,prey.e*.85)
  if(p.web&&!prey.silver)foodWeb.carcass(p,prey,gain)
  if(p.digestion){
   if(p.life100&&!rival){
    huntAction.prey100=lifeHistory.kind(prey)
    hunter.diet100.meals[huntAction.prey100]++
   }
   digestion.swallow(p,hunter,socialActions.get(hunter),4,gain)
   if(p.web)hunter.gut.packets.at(-1).organic=gain
  }
  else{
   hunter.e+=gain
   if(p.social)socialActions.get(hunter).intake=gain
  }
  if(learning.has(hunter))learning.get(hunter).gain+=p.digestion?4:gain
  if(learning.has(prey))learning.get(prey).dead=true
  if(huntAction)huntAction.catch90='landed'
  hunter.digest=65
  hunter.captures=(hunter.captures||0)+1
  p.hunts++
  p.captures.push({x:prey.x,y:prey.y,t:p.t})
  if(p.captures.length>100)p.captures.shift()
 }
 if(!neural&&p.hunt90&&p.predation)for(const [c,a] of socialActions)if(c.hunter){
  if(c.rival)rivalBrain.finish(p,c,a)
  if(c.patient)patientHunter.finish(p,c,a)
  hunterLearning.finish(p,c,a)
 }
 if(!neural&&p.lateral)lateralLine.finish(p,socialActions)
 if(!neural&&p.anemones&&p.social)seasonModel.finish(p,socialActions,polyps)
 if(p.social)for(const c of p.cells){
  const action=socialActions.get(c)
  if(neural){if(action&&observeStroke)observeStroke(p,c,action);continue}
  if(action)socialBrain.finish(p,c,action)
  if(action&&p.nursery&&p.care!==false)familyBrain.finish(p,c,action)
  if(action&&p.nests?.free)marks.finish(p,c,action)
  if(action&&p.fly?.association)associations.observe(p,c,action)
  if(action&&observeStroke)observeStroke(p,c,action)
  if(action&&p.judgment)judgment.finish(p,c,action)
  if(action&&p.imagination)imagination.finish(p,c,action)
  if(action&&p.navigation)places.update(p,c,action,action.heading)
  if(action&&p.orchard)orchards.update(p,c,action)
 }
 for(const [cell,action] of learning)plastic.feedback(p,cell,action,action.dead)
 // All swimmers sample the same chemical field before anyone deposits.
 if(p.language)language.finish(p,launches)
 if(observer)observer.deposits(p,deposits)
 if(p.column)column.deposit(p,deposits)
 else for(let j=0;j<deposits.length;j+=2)world.emit(p,deposits[j],deposits[j+1])
 if(p.t%100===0||(!p.cells.length&&p.history.at(-1)?.n))record(p)
}

// Standardized assay. Only the controller changes between swimmers.
function trial(brain,paths,deep,lesion){
 const c={x:0,y:0,a:0,e:59,g:[.5,.5,.5],brain,deep,lesion}
 const food={x:0,y:0}
 const arena={cells:[],food:[food]}
 let caught=0
 for(let i=0;i<12;i++){
  const angle=TAU*(i+.5)/12
  food.x=W/2+56*Math.cos(angle)
  food.y=H/2+56*Math.sin(angle)
  c.x=W/2;c.y=H/2;c.a=0;c.gated=null;c.memory=[0,0,0,0,0]
  const path=paths&&{x:food.x-W/2,y:food.y-H/2,points:[],hit:false}
  for(let j=0;j<60;j++){
   if(path)path.points.push([c.x-W/2,c.y-H/2])
   const action=decide(arena,c)
   if(action.meal>=0){
    caught++
    if(path)path.hit=true
    break
   }
   remember(c,action)
   move(c,action)
  }
  if(path)paths.push(path)
 }
 return caught
}
if(typeof module!=='undefined')module.exports={calibrate,pond,resetFounders,introduce,step,setPredation,sheltered,initializeBrains,peerSight,decide,move,remember,MOTOR_OFFSET,RECURRENT,WEIGHTS,trial,successRate}
