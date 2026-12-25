'use strict'
function forkViewer(version){
 const active=version>=77,school=version===78
 const get=id=>$(id.replace(/76$/,version))
 let pool,rows,focus=0,animation,data
 const colors=['#83f9d1','#ffb682'],tau=2*Math.PI
 const frame=(r,t)=>r.frames[Math.max(0,Math.min(t,r.ticks))]
 function circle(g,x,y,r,fill,stroke,width=.5){
  g.beginPath();g.arc(x,y,r,0,tau)
  if(fill){g.fillStyle=fill;g.fill()}
  if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke()}
 }
 function line(g,path,color,width,dash=[]){
  g.beginPath();g.strokeStyle=color;g.lineWidth=width;g.setLineDash(dash)
  for(const point of path)g.lineTo(...point)
  g.stroke();g.setLineDash([])
 }
 function rock(g,[x,y,z,a,b,h],depth){
  const r=Math.sqrt(Math.max(0,1-((depth-z)/h)**2))
  if(!r)return
  g.save();g.translate(x,y);g.scale(a*r,b*r)
  const grad=g.createRadialGradient(-.35,-.55,0,0,0,1)
  grad.addColorStop(0,'#568785');grad.addColorStop(.67,'#2b5061');grad.addColorStop(1,'#09212e')
  circle(g,0,0,1,grad,'#7bbaaf99',.018)
  for(let i=1;i<=48;i++){
   const u=Math.sqrt(i/52)
   circle(g,Math.cos(2.4*i)*u,Math.sin(2.4*i)*u,.016+(i%5)*.011,i%3?'#acd8b828':'#09152844')
  }
  g.restore()
 }
 function swimmer(g,f,t,i){
  const color=colors[i],beat=1.4*Math.sin(t*.7)
  g.save();g.translate(f.x,f.y);g.rotate(f.a)
  g.beginPath();g.moveTo(-4,0);g.lineTo(-10,beat-3);g.lineTo(-9,beat);g.lineTo(-10,beat+3)
  g.closePath();g.fillStyle=color;g.fill()
  for(const s of [-1,1]){
   g.beginPath();g.ellipse(-.4,s*2.4,3.1,1,-s*.55,0,tau);g.fill()
  }
  const grad=g.createLinearGradient(0,-3,0,3)
  grad.addColorStop(0,'#397885');grad.addColorStop(.48,color);grad.addColorStop(1,'#294855')
  g.beginPath();g.ellipse(.6,0,6.9,2.85,0,0,tau);g.fillStyle=grad;g.fill()
  g.strokeStyle=color;g.lineWidth=.34;g.stroke()
  for(const s of [-1,1])circle(g,4.3,s*1.35,.73,'#001c2b','#f3f5bd',.22)
  g.restore()
 }
 function draw(){
  const t=+get('frame76').value,survey=t<0,r=rows[focus],f=frame(r,t),g=get('chart76').getContext('2d')
  const show=get('reveal76').checked
  const water=g.createLinearGradient(0,0,180,730)
  water.addColorStop(0,'#145064');water.addColorStop(1,'#051827')
  g.fillStyle=water;g.fillRect(0,0,1024,736)
  g.save();g.translate(512,368);g.scale(5.1,5.1);g.translate(-340,-350)
  for(let j=0;j<12;j++){
   const y=280+j*13
   g.beginPath();g.moveTo(220,y);g.bezierCurveTo(322,y+18,324,y-18,450,y)
   g.strokeStyle='#60b5c11a';g.lineWidth=.62;g.stroke()
  }
  if(show)for(const form of r.forms)rock(g,form,f.z)
  if(!survey&&(f.range??r.range)<80){
   for(let i=1;i<(school?16*(80-(f.range??80)):600);i++)circle(g,239+(i*37+t*.1)%202,278+i*i*163%145,.15+i%4*.06,'#fdf3cc38')
  }
  circle(g,r.goal.x,r.goal.y,18,'#a7eb6720','#ccf78799')
  for(let i=1;i<=11;i++)circle(g,r.goal.x+i*.91*Math.sin(2*i),r.goal.y+i*.96*Math.cos(2*i),1,'#d5fc8b')
  g.save();g.translate(f.x,f.y);g.rotate(f.a)
  const points=survey?r.survey:f.q?.view??[]
  const range=survey?80:f.range??r.range??28
  g.beginPath();g.moveTo(0,0);g.arc(0,0,range,-.3*tau,.3*tau);g.closePath()
  g.fillStyle='#99fee213';g.fill();g.strokeStyle='#b2e1eb55';g.lineWidth=.34;g.stroke()
  if(!survey&&f.q?.path){
   line(g,[[0,0],...f.q.path],colors[focus],.84,[1.6,1])
   line(g,[[0,0],f.q.predicted],'#fff',.55)
   circle(g,...f.q.predicted,1.21,'#ff862d','#ffe1ad',.43)
  }
  for(const o of points){
   if(o.age)circle(g,o.front,o.side,1.36,'#443862','#ddc9ff',.59)
   else circle(g,o.front,o.side,1.23,'#ffdc84','#7d5631',.3)
  }
  g.restore()
  for(const i of [1-focus,focus]){
   const run=rows[i],s=frame(run,t)
   if(!survey)line(g,run.frames.slice(0,t+1).map(m=>[m.x,m.y]),colors[i],.9)
   swimmer(g,s,t,i)
   const label=i?'Twin':school?'Graduate':active?'Learner':'Own memory',btn=get(i?'other76':'main76')
   btn.setAttribute('aria-pressed',i===focus)
   const pos=s.look?.turn!=null?'Looking '+s.look.age:run.entered&&t>=run.entered?(run.entry===1?'Lower':'Upper'):'Approaching'
   btn.textContent=label+'\n'+(survey?'First look':t>=run.ticks?run.arrived?'Arrived · '+run.ticks:'Timed out':pos+' · '+s.bumps+' contacts')
  }
  g.restore()
  get('clock76').textContent=survey?'Before':t+' / '+get('frame76').max
  if(school){
   const labels=rows.map((row,i)=>{
    const label=document.createElement('span')
    label.textContent=(i?'Twin':'Graduate')+' · '+(row.forecast==null?'Fixed rule':Math.round(row.forecast*100)+'%')+
     (row.waiting?' · Wait':' · Go')
    return label
   })
   get('odds78').replaceChildren(...labels)
   get('reading78').textContent='Sight · '+[...r.sequence.warmup,r.sequence.sight[0]].join(' → ')+
    '   ·   Now '+(f.range??r.frames[r.ticks-1].range)
  }
  const fresh=points.filter(o=>!o.age).length
  const note=focus?'Twin':'Green fish'
  get('decision76').textContent=survey?'Both see the same '+points.length+' points. The memory intervention comes after this glimpse.':
   t>=r.ticks?note+' · '+(r.correct?'Entered the open passage.':r.entry?'Entered the dead end.':'Never reached the fork.')+' '+r.bumps+' strokes in contact with rock.':
   note+' · '+(active?(f.look?.turn!=null?'Slowing to look. ':f.range===80?'Clear view! ':f.look?.skip?'Swimming on. ':''):'')+fresh+' points in view, '+(points.length-fresh)+' remembered.'+
    (f.q?.influenced?' Removing its map would change this stroke.':'')
 }
 function stop(){cancelAnimationFrame(animation);get('play76').textContent='Replay'}
 function jump(t){stop();get('frame76').value=t;draw()}
 function play(){
  if(get('play76').textContent==='Pause')return stop()
  const bar=get('frame76')
  if(+bar.value>=+bar.max)bar.value=bar.min
  draw()
  const start=performance.now()-(+bar.value<0?0:950+66*Number(bar.value))
  get('play76').textContent='Pause'
  function tick(now){
   if(!get('languageLab').open||get('fork76').hidden)return stop()
   const t=Math.max(+bar.min,Math.floor((now-start-950)/66))
   if(+bar.value!==t){bar.value=t;draw()}
   if(+bar.value>=+bar.max)return stop()
   animation=requestAnimationFrame(tick)
  }
  animation=requestAnimationFrame(tick)
 }
 function compare(){
  if(school){
   const seed=data.test[+get('seed78').value].seed
   if(pool.testSeed!==seed){
    pool=GrazingTrial.pool(seed)
    pool.testSeed=seed
   }
  }
  const c=pool.cells[+get('fish76').value]
  const opts={practice:WayfindingTrial.practice(pool,c),record:true,side:+get('exit76').value,
   heading:+get('heading76').value,size:+get('size76').value}
  if(version===77&&get('waterType77').value==='Infinity'&&get('twin76').value==='erase')get('twin76').value='inspect'
  const twin=get('twin76').value
  if(school){
   opts.water=get('weather78').value
   opts.index=+get('seed78').value
   rows=['school',twin].map(mode=>TideClass.swim(pool,c,mode,data,opts))
  }else if(active){
   opts.opening=+get('waterType77').value
   const setting=get('practice77').value
   const clear=Number.isFinite(opts.opening)!==(setting==='other')
   const history=setting==='none'?null:ScoutTrial.train(pool,c,clear,opts.practice)
   const other=twin==='reverse'?ScoutTrial.train(pool,c,!clear,opts.practice):null
   rows=[ScoutTrial.swim(pool,c,'scout',{...opts,history}),
    ScoutTrial.swim(pool,c,other?'scout':twin,{...opts,history:other})]
   get('learning77').textContent=(history?'After '+history.samples+' completed looks in practice':'Before practice')+
    ', the learner gives a longer view a '+Math.round((history?.value??.5)*100)+'% chance. '+
    (rows[0].frames[0].look?.skip?'It swims on.':'It slows to look.')+
    (Number.isFinite(opts.opening)?' Both fish get two clear strokes starting at '+opts.opening+'.':' The water stays cloudy.')
   get('jumps76').children[1].textContent=Number.isFinite(opts.opening)?'Clearing':'Still cloudy'
   get('twin76').querySelector('[value=erase]').disabled=!Number.isFinite(opts.opening)
  }else{
   opts.range=+get('range76').value;opts.delay=+get('delay76').value
   rows=['solid',twin].map(mode=>ForkTrial.swim(pool,c,mode,opts))
  }
  get('frame76').max=Math.max(...rows.map(r=>r.ticks))
  jump(0)
 }
 function show(){
  if(!pool){
   if(school){
    data=TideSchool.schedule()
    data.test.forEach((r,i)=>get('seed78').add(new Option(r.seed,i)))
   }
   pool=GrazingTrial.pool(school?data.test[0].seed:'compass')
   if(school)pool.testSeed=data.test[0].seed
   pool.cells.forEach((c,i)=>get('fish76').add(new Option('#'+c.id,i)))
   if(version===77)get('fish76').value='3'
   const controls=school?['weather78','seed78']:active?['waterType77','practice77']:['range76','delay76']
   for(const id of ['fish76','twin76','size76','exit76','heading76',...controls])get(id).onchange=compare
   get('reveal76').onchange=draw
   get('main76').onclick=()=>{focus=0;draw()}
   get('other76').onclick=()=>{focus=1;draw()}
   get('frame76').oninput=()=>{stop();draw()}
   get('play76').onclick=play
   Array.from(get('jumps76').children).forEach((btn,i)=>btn.onclick=()=>jump([active?0:-1,school?16:active?Math.min(16,rows[focus].opening):0,rows[focus].entered??36,+get('frame76').max][i]))
   get('setup76').onclick=()=>{
    GrazeView.setup('recall')
    get('travel75').value=school?'school':active?'scout':'solid';$('spurs76').checked=true
    get('size65').value='5';get('eyes67').value='split';get('nestRule56').value='tracks'
    get('bank61').checked=get('trail70').checked=get('surge57').checked=true
    options38();get('travel75').focus()
   }
  }
  focus=0;compare()
  const m=p.imagination?.travel
  get('live76').textContent=school?(m?.students!=null?p.basin.name+' · '+m.students+
   ' founders trained. '+m.clearings+' clearings in '+m.scored+' scored windows. '+m.blocked+
   ' blocked decisions and '+m.completed+' completed looks.':
   'Release graduates to set up a five-basin sea with moving sediment and private practice for each founding grazer. Review the settings before starting.'):active&&m?.passive!=null?p.basin.name+' · '+m.passive+' passing views. Of '+m.blocked+
   ' blocked decisions, older observations changed '+m.blockedChanges+' proposed commands. '+m.starts+
   ' looks started, '+m.completed+' finished and '+m.improved+' revealed distant rock.':
   m?.recalled!=null?p.basin.name+' · '+m.looks+' route decisions. '+m.recalled+
   ' used older surface points. Memory changed '+m.influenced+' commands compared with the same current view.':
   'Set up a split reef to try surface memory in a Combined sea. Sunlit Reef has one fork. Violet Narrows has two. You can review the settings before starting.'
 }
 return {show}
}
const ForkView=forkViewer(76),ScoutView=forkViewer(77),TideClassView=forkViewer(78)
