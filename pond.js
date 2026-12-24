'use strict'

const W=960, H=720, TAU=2*Math.PI
const INPUTS=['Food L','Ahead','Food R','Peer L','Peer R','Hunger']
const HIDDEN=5, OUTPUTS=['Turn','Thrust']
const MOTOR_OFFSET=(INPUTS.length+1)*HIDDEN
const WEIGHTS=MOTOR_OFFSET+(HIDDEN+1)*OUTPUTS.length

function pond(seed){
 let state=2166136261
 for(const c of seed)state=Math.imul(state^c.charCodeAt(0),16777619)
 const p={seed,state,t:0,supply:100,food:[],cells:[],births:0,history:[]}
 for(let i=0;i<100;i++)sprout(p)
 for(let i=0;i<54;i++){
  const traits=Array.from({length:3},()=>.08+.84*random(p))
  hatch(p,random(p)*W,random(p)*H,traits,i,0,52+random(p)*42)
 }
 initializeBrains(p)
 record(p)
 p.start=p.history[0]
 return p
}

function random(p){
 p.state=(Math.imul(p.state,1664525)+1013904223)>>>0
 return p.state/4294967296
}

function sprout(p){
 if(p.food.length>=220)return
 const x=random(p)*W,y=random(p)*H
 p.food.push({x,y})
}

function hatch(p,x,y,g,family,gen,e){
 const child={x,y,g,family,gen,e,id:++p.births,age:0,a:random(p)*TAU}
 p.cells.push(child)
 return child
}

function successRate(cells){
 if(!cells.length)return null
 return cells.reduce((sum,c)=>sum+c.score,0)/(12*cells.length)
}

function record(p){
 const mean=i=>p.cells.reduce((s,c)=>s+c.g[i],0)/(p.cells.length||1)
 p.history.push({t:p.t,n:p.cells.length,g:[0,1,2].map(mean),success:successRate(p.cells)})
 if(p.history.length>151)p.history.shift()
}

function wrap(d,w){return d>w/2?d-w:d< -w/2?d+w:d}

// Assign independent random controllers to founders or residents of a legacy save.
// Biases start small so even a naive swimmer can cross open water.
function initializeBrains(p){
 if(p.origins)return p
 p.origins={}
 p.neuralStart=p.t
 for(const c of p.cells){
  c.brain=Array.from({length:WEIGHTS},(_,i)=>{
   const bias=i<MOTOR_OFFSET ? i%(INPUTS.length+1)===INPUTS.length
                             : (i-MOTOR_OFFSET)%(HIDDEN+1)===HIDDEN
   return (random(p)*2-1)*(bias ? .08 : 1.2)
  })
  c.root=c.id
  c.score=trial(c.brain)
  p.origins[c.id]={id:c.id,brain:c.brain,score:c.score}
 }
 p.baseline=successRate(p.cells)
 return p
}

function mutate(p,brain){
 return brain.map(w=>{
  if(random(p)>=.12)return w
  const shift=(random(p)-random(p))*.65
  return Math.max(-4,Math.min(4,w+shift))
 })
}

// Body-relative receptors. A contact directly behind excites both side receptors
// equally. The third food receptor distinguishes ahead from behind.
function observe(c,objects,range,signals,left,right,contacts){
 let nearest=-1, best=range*range, x=0, y=0
 for(let k=0;k<objects.length;k++){
  const obj=objects[k]
  if(obj===c)continue
  const dx=wrap(obj.x-c.x,W), dy=wrap(obj.y-c.y,H), d=dx*dx+dy*dy
  if(d<best){nearest=k;best=d;x=dx;y=dy}
 }
 if(nearest<0)return -1
 if(contacts)contacts.push({x,y,food:left===0})
 const dist=Math.sqrt(best), strength=1-dist/range
 const cos=Math.cos(c.a), sin=Math.sin(c.a), scale=strength/Math.max(dist,.001)
 const side=(y*cos-x*sin)*scale
 signals[left]=(strength-side)/2
 signals[right]=(strength+side)/2
 if(left===0)signals[1]=Math.max(0,(x*cos+y*sin)*scale)
 return best<100?nearest:-1
}

// Each row ends in a bias. The only motor commands come from the output layer.
function layer(weights,offset,inputs,count){
 const values=[]
 for(let i=0;i<count;i++){
  let sum=0
  for(let j=0;j<inputs.length;j++)sum+=weights[offset++]*inputs[j]
  values.push(Math.tanh(sum+weights[offset++]))
 }
 return values
}

function decide(p,c,contacts){
 const range=32+128*c.g[1]
 const inputs=[0,0,0,0,0,Math.max(0,1-c.e/118)]
 const meal=observe(c,p.food,range,inputs,0,2,contacts)
 observe(c,p.cells,range,inputs,3,4,contacts)
 const hidden=layer(c.brain,0,inputs,HIDDEN)
 const [turn,drive]=layer(c.brain,MOTOR_OFFSET,hidden,2)
 return {inputs,hidden,turn,thrust:(1+drive)/2,meal}
}

function move(c,action){
 const [motor,,agility]=c.g
 const speed=(1.25+motor*3)*action.thrust
 c.a=wrap(c.a+(.055+.38*agility)*action.turn,TAU)
 c.x=(c.x+speed*Math.cos(c.a)+W)%W
 c.y=(c.y+speed*Math.sin(c.a)+H)%H
}

function step(p){
 if(!p.cells.length)return
 p.t++
 const rate=.83*p.supply/100
 for(let j=Math.floor(rate+random(p));j>0;j--)sprout(p)
 for(let i=p.cells.length-1;i>=0;i--){
  const c=p.cells[i], [motor,sense,agility]=c.g
  const action=decide(p,c)
  if(action.meal>=0){
   p.food.splice(action.meal,1)
   c.e+=23
  }
  move(c,action)
  c.age++
  c.e-=.09+.18*motor**2*(.35+.65*action.thrust**2)+.13*sense**2+.075*agility**2
  if(c.e<=0||c.age>=1300){
   p.cells.splice(i,1)
  }else if(c.e>=118){
   c.e=(c.e-8)/2
   const genes=c.g.map(x=>Math.min(1,Math.max(0,x+.18*(random(p)-random(p)))))
   const child=hatch(p,c.x,c.y,genes,c.family,c.gen+1,c.e)
   child.a=wrap(c.a+Math.PI,TAU)
   child.parent=c.id
   child.root=c.root
   child.brain=mutate(p,c.brain)
   child.score=trial(child.brain)
  }
 }
 if(p.t%100===0||!p.cells.length)record(p)
}

// Standardized assay. Only the controller changes between swimmers.
function trial(brain,paths){
 const c={x:0,y:0,a:0,e:59,g:[.5,.5,.5],brain}
 const food={x:0,y:0}
 const arena={cells:[],food:[food]}
 let caught=0
 for(let i=0;i<12;i++){
  const angle=TAU*(i+.5)/12
  food.x=W/2+56*Math.cos(angle)
  food.y=H/2+56*Math.sin(angle)
  c.x=W/2;c.y=H/2;c.a=0
  const path=paths&&{x:food.x-W/2,y:food.y-H/2,points:[],hit:false}
  for(let j=0;j<60;j++){
   if(path)path.points.push([c.x-W/2,c.y-H/2])
   const action=decide(arena,c)
   if(action.meal>=0){
    caught++
    if(path)path.hit=true
    break
   }
   move(c,action)
  }
  if(path)paths.push(path)
 }
 return caught
}
if(typeof module!=='undefined')module.exports={pond,step,initializeBrains,decide,move,WEIGHTS,trial,successRate}
