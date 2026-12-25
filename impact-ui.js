'use strict'
const ImpactView=(()=>{
 let event,forecast,index,shown
 const pct=x=>x<.005?'<1%':x>.995?'>99%':Math.round(100*x)+'%'
 function plot(){
  const q=forecast.predicted[index],path=event.paths[index],scale=6
  // One body-relative coordinate system, looking down and from the side.
  const top=([f,r])=>[124+scale*r,138-scale*f]
  const side=([f,r,d])=>[320+scale*f,110+scale*d]
  const dot=([x,y],fill,r)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'"/>'
  const points=event.x.slice(0,25).map((v,i)=>{
   if(!v)return ''
   const a=(i-12)*Math.PI/20,d=36*(1-v),[x,y]=top([d*Math.cos(a),d*Math.sin(a)])
   return '<path d="M'+x+' '+y+'l4 -4 4 4 -4 4Z" transform="translate(-4)" fill="#abcfdb"/>'
  }).join('')
  function view(project){
   const start=project([0,0,0]),end=project(q),coords=[start,...path.map(project)]
   return '<path d="M'+start+'L'+end+'" fill="none" stroke="#78ffd4" stroke-width="2" stroke-dasharray="4 4"/>'+
    dot(end,'#78ffd4',6)+(shown?'<polyline stroke="#ffcc82" stroke-width="2" fill="none" points="'+coords.join(' ')+'"/>'+
     coords.slice(1).map((xy,i)=>dot(xy,path[i][4]>(path[i-1]?.[4]??0)?'#ff7168':'#ffcc82',4)).join(''):'')+dot(start,'white',4)
  }
  $('track80').innerHTML=`<defs>
   <clipPath id="above80"><rect x="2" y="28" width="238" height="170"/></clipPath>
   <clipPath id="side80"><rect x="246" y="28" width="232" height="170"/></clipPath>
   </defs>
   <g font-size="18" fill="#b5d6df" text-anchor="middle"><text x="122" y="21">Above ↑</text><text x="362" y="21">Depth ↓</text></g>
   <g fill="none" stroke="#b5dbdd" opacity=".23">
    <path d="M242 5V199M8 138H236M124 32V196M253 110H471M320 32V196"/>
    <circle cx="124" cy="138" r="30"/><circle cx="124" cy="138" r="60"/>
    <path d="M253 50H471M253 80H471M253 140H471M253 170H471" stroke-dasharray="3 4"/>
   </g>
   <g clip-path="url(#above80)">${points}${view(top)}</g>
   <g clip-path="url(#side80)">${view(side)}</g>`
 }
 function draw(){
  const q=forecast.predicted[index],path=event.paths[index],end=path[4]
  for(const [j,b] of Array.from($('risks80').children).entries())b.setAttribute('aria-pressed',j===index)
  $('advice80').textContent='Pain risk by move · Fish chose '+Impact.names[forecast.pick]
  $('actual80').hidden=!shown
  $('reveal80').textContent=shown?'Hide outcome':'Swim five strokes'
  $('reveal80').setAttribute('aria-pressed',shown)
  const injury=path.findIndex(r=>r[4])
  const result=injury<0?'No painful strike.':'Pain on stroke '+(injury+1)+'.'
  $('answer80').textContent=Impact.names[index]+' · '+(shown?
   result+' '+end[3]+' reef contact'+(end[3]===1?'':'s')+'. The fish ended '+ImpactBrain.distance(q,end).toFixed(1)+' units from its forecast.':
   pct(q[4])+' chance of pain and '+pct(q[3])+' chance of reef contact. Its forecast is '+Math.hypot(...q.slice(0,3)).toFixed(1)+' units from the starting point.')
  plot()
 }
 function choose(){
  event=ImpactExamples[+$('case80').value]
  forecast=ImpactBrain.compare(event.x,event.cmd)
  index=forecast.pick;shown=false
  $('risks80').replaceChildren(...Impact.names.map((name,i)=>{
   const b=document.createElement('button'),risk=forecast.predicted[i][4]
   b.textContent=name
   const value=document.createElement('strong')
   value.textContent=pct(risk);b.append(value)
   b.style.setProperty('--risk',risk>.5?'#ffae90':risk>.2?'#ffda87':'#8effdb')
   b.onclick=()=>{index=i;draw()}
   return b
  }))
  draw()
 }
 function show(){
  if(!event){
   ImpactExamples.forEach((e,i)=>$('case80').add(new Option('Sea '+e.sea+' · Fish '+e.id+' · Stroke '+e.t,i)))
   $('case80').onchange=choose
   $('pick80').onclick=()=>{index=forecast.pick;draw()}
   $('reveal80').onclick=()=>{shown=!shown;draw()}
   $('setup80').onclick=()=>{
    GrazeView.setup('recall')
    $('eyes67').value='split';$('spurs76').checked=true
    $('size65').value='5';$('nestRule56').value='tracks'
    $('bank61').checked=$('trail70').checked=$('surge57').checked=true
    options38();$('travel75').value='impact';$('travel75').focus()
   }
  }
  choose()
  const s=p.impact
  $('live80').textContent=s?p.basin.name+' · '+s.counts.reduce((a,b)=>a+b)+' comparisons. '+s.counts[1]+
   ' brakes, '+(s.counts[2]+s.counts[3])+' turns and '+(s.counts[4]+s.counts[5])+' depth changes started. '+s.completed+' moves finished.':
   'Release graduates to set up a new sea with the six-move planner. Review the settings before starting.'
 }
 return {show}
})()
