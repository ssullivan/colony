'use strict'

function showExperience(c,action){
 const exp=c.experience
 const motion=exp?.motion
 const notes=[]
 if(action.evade)notes.push('Avoiding a nearby hunter')
 if(p.attention){
  const targets=action.targets
  const peak=Math.max(0,...targets.map(t=>t.weight))
  if(targets[0]?.route)notes.push('Returning to a remembered patch')
  else notes.push(targets.length?targets.length+' feeding targets · '+percent(peak)+' peak weight':'No feeding target in view')
 }
 if(p.forecast){
  notes.push(motion?.steps>=6?'Motion error · '+motion.error.toFixed(2)+' units per tick':'Calibrating movement')
 }
 if(c.deep){
  notes.push(c.build.edges+' links · '+(100*p.cost*c.build.cost).toFixed(2)+' extra energy/day')
  if(c.learned&&p.reinforce)notes.push('Critic error '+c.learned.td.toFixed(2))
  if(c.learned&&p.forecast)notes.push('Prediction error '+c.learned.error.toFixed(3))
 }else if(p.reinforce)notes.push((exp?.updates||0)+' reward updates')
 if(action.choice)notes.push(['Inherited command','Left','Straight','Right','Pivot left','Pivot right'][action.choice.index])
 $('experience').hidden=!notes.length
 $('experience').innerText=notes.join('\n')
}

function setupBrainLab(){
 const dialog=$('labDialog')
 const methods=[
  'Only the inherited recurrent network controls movement.',
  'A weighted blend of up to four contacts replaces the nearest target signal.',
  'A contextual bandit scores six commands by progress toward a target. Practice builds its value estimates.',
  'A learned motion model compares six commands over the next 12 ticks. Practice calibrates the model.',
  'Attention selects a target. The motion forecast and rewards from previous actions jointly score the commands.'
 ]
 const scenes=[{}, {clutter:4}, {clutter:3,flow:.38}, {moving:true}]
 let subject,results,choice=4,index=0
 for(const [i,[name]] of Trials.modes.entries()){
  const button=document.createElement('button')
  button.innerHTML='<span>'+name+'</span><b></b><span></span>'
  button.onclick=()=>{choice=i;paint()}
  $('results').append(button)
 }
 function paint(){
  const inherited=results[0].paths[index],current=results[choice].paths[index]
  for(const [i,b] of Array.from($('results').children).entries()){
   b.setAttribute('aria-pressed',choice===i)
   b.children[1].textContent=results[i].hits+'/12'
   b.children[2].textContent=(results[i].ticks/12).toFixed(1)
  }
  $('method').textContent=$('pathway').checked&&choice===2?'The actor chooses commands. The critic estimates future return to update the policy during practice.':methods[choice]
  $('round').textContent='Test '+(index+1)+' / 12'
  $('testName').textContent=Trials.modes[choice][0]
  const g=$('arena').getContext('2d')
  let radius=96
  for(const path of [inherited,current]){
   for(const [x,y] of path.points)radius=Math.max(radius,Math.abs(x-480),Math.abs(y-360))
  }
  g.clearRect(0,0,600,470)
  g.save()
  g.translate(300,235)
  const scale=208/radius
  function disc(x,y,r,color){
   g.fillStyle=color
   g.beginPath();g.arc((x-480)*scale,(y-360)*scale,r,0,2*Math.PI);g.fill()
  }
  g.strokeStyle='#c6d6c7';g.lineWidth=2
  for(const r of [28,56,84]){
   g.beginPath();g.arc(0,0,r*scale,0,2*Math.PI);g.stroke()
  }
  const orbit=current.orbit.length>0
  $('scrub').hidden=!orbit
  const tick=orbit?+$('labTick').value:60
  $('labTime').textContent='Tick '+tick
  const position=current.orbit.slice(0,tick).at(-1)
  if(orbit){
   g.strokeStyle='#8f9d55';g.lineWidth=4;g.beginPath()
   for(const [x,y] of current.orbit.slice(0,tick))g.lineTo((x-480)*scale,(y-360)*scale)
   g.stroke()
  }
  for(const {x,y} of position?[{x:position[0],y:position[1]}]:current.targets){
   disc(x,y,10*scale,'#70944436');disc(x,y,10,'#658a28');disc(x,y,6,'#daff8b')
  }
  function pathLine(path,color,dashed){
   g.setLineDash(dashed?[10,8]:[])
   g.lineWidth=5;g.strokeStyle=color;g.beginPath()
   const points=path.points.slice(0,tick)
   for(const [x,y] of points)g.lineTo((x-480)*scale,(y-360)*scale)
   g.stroke()
   const [x,y]=points.at(-1)
   disc(x,y,8,color)
  }
  pathLine(inherited,negative,true)
  if(choice!==0)pathLine(current,positive,false)
  disc(480,360,7,'#193e36')
  g.restore()
  g.font='24px Arial';g.fillStyle='#193e36'
  const result=tick<current.points.length?'Swimming':current.hit?'Hit on tick '+current.points.length:'Missed'
  g.fillText(result,18,35)
  $('arena').setAttribute('aria-label',Trials.modes[choice][0]+' · '+result)
  $('testName').parentNode.hidden=choice===0
 }
 function compare(){
  $('labTick').value=60
  $('trackingOption').hidden=$('challenge').selectedIndex!==3
  const deep=$('pathway').checked?subject.deep:null
  $('subject').textContent=(deep?'Deep':'Classic v6')+' #'+subject.id+' · Gen '+subject.gen+' · Five copies, identical bodies and targets.'
  const opts={deep,tracking:$('trackingOption').hidden||$('tracking').checked,...scenes[$('challenge').selectedIndex],training:+$('practice').value,trace:true}
  results=Trials.modes.map(([,mode])=>Trials.run(subject.brain,mode,opts))
  const divergent=results[choice].paths.findIndex((path,i)=>path.hit!==results[0].paths[i].hit)
  index=Math.max(0,divergent)
  paint()
 }
 $('labTick').oninput=paint
 $('pathway').onchange=$('tracking').onchange=$('challenge').onchange=$('practice').onchange=compare
 $('prevTest').onclick=()=>{index=(index+11)%12;paint()}
 $('nextTest').onclick=()=>{index=(index+1)%12;paint()}
 $('openLab').onclick=()=>{
  subject=focusSwimmer()
  if(!subject)return
  $('pathwayOption').hidden=!subject.deep
  $('pathway').checked=!!subject.deep
  dialog.showModal()
  compare()
 }
}
