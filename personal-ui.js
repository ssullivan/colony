'use strict'

const PersonalView=(()=>{
 const $=id=>document.getElementById(id),D=Personal
 const pct=v=>Math.round(100*v)+'%'
 const sign=v=>(v>0?'+':'')+v.toFixed(2)
 let fish,copy,current,records=[],token=0
 function chart(){
  const r=records[+$('record41').value]
  if(!r)return
  const name=D.moves[r.arm]
  $('when41').textContent=(copy?'Copy':'Live')+' · '+(r.y?'tick '+r.start+' → '+(r.start+8):'preview')
  $('explain41').textContent=r.y?name+(r.stop?' · stopped by '+r.stop:'')+
   (r.base!=null&&r.base!==r.best?'. Original move was '+D.moves[r.base]+'. The world model favored '+D.moves[r.best]+'.':''):
   'First estimate for an ordinary swim. Run a copy to compare a real forecast with what happens.'
  const list=$('signals41')
  list.replaceChildren()
  D.labels.forEach((label,i)=>{
   const v=r.value[i],lo=Math.max(0,v-r.error[i]),hi=Math.min(1,v+r.error[i])
   const div=document.createElement('div')
   const actual=r.y?pct(r.y[i]):'—'
   div.innerHTML='<span>'+label+'</span><div class="rail41"><i></i><b></b>'+(r.y?'<em></em>':'')+'</div><strong>'+pct(v)+'</strong><span>'+actual+'</span>'
   for(const [k,u] of Object.entries({low:lo,high:hi,pred:v,real:r.y?.[i]??0}))
    div.style.setProperty('--'+k,(u*100)+'%')
   list.append(div)
  })
  const gaps=r.y?.map((v,i)=>Math.abs(v-r.value[i]))
  const k=gaps?.indexOf(Math.max(...gaps))
  $('miss41').textContent=r.y?'Largest gap · '+D.labels[k]+' was '+pct(r.value[k])+' expected and '+pct(r.y[k])+' felt.':
   'The dot shows the prediction. A wider band means more uncertainty.'
 }
 function display(c){
  const m=c.personal
  records=m?.history.slice()||[]
  const menu=$('record41')
  menu.replaceChildren()
  for(const [i,r] of records.entries())menu.add(new Option(i?'Tick '+r.start:'Latest',i))
  if(m?.worst){
   menu.add(new Option('Biggest miss',records.length))
   records.push(m.worst)
  }
  if(!records.length){
   const animal=m?c:{...c}
   if(!m)D.hatch(animal)
   const s=D.scene(p,animal,decide(p,c))
   records.push(D.predict(animal.personal,s,4))
   menu.add(new Option('No history',0))
  }
  menu.disabled=records.length===1
  chart()
  const meals=m?.taste.history||[]
  $('meal41').textContent=meals.length?(copy?'Copy':'Live')+' · predicted and felt gut signals':'Waiting for a meal and its delayed reaction.'
  $('gut41').replaceChildren()
  for(const r of meals){
   const div=document.createElement('div')
   div.textContent=Digestion.names[r.kind]+' · '+r.lag+' ticks · '+sign(r.value)+' → '+sign(r.signal)
   $('gut41').append(div)
  }
 }
 function stop(){
  token++;copy=null;current=null
  $('run41').disabled=false
 }
 function select(){
  stop()
  fish=p.cells.find(c=>c.id===+$('fish41').value)
  if(!fish)return
  const m=fish.personal
  $('live41').hidden=true
  $('run41').textContent='Test on a copy'
  $('mode41').value=p.personal?.mode||'off'
  $('count41').textContent=m?'#'+fish.id+' · '+m.samples+' completed forecasts · '+m.chosen+' choices · '+m.changed+' changes to steering.':
   'This swimmer has no personal model yet. Choose a mode to add one to the current residents.'
  $('status41').textContent='The copy waits up to 16 ticks for a forecast, then checks it eight strokes later. The live sea stays paused.'
  display(fish)
 }
 async function run(){
  const id=++token,button=$('run41')
  button.disabled=true
  $('live41').hidden=false
  try{
   if(!copy){
    copy=structuredClone(strait)
    D.enable(copy)
    current=JudgmentTrial.find(copy,fish.id)
   }
   if(!current){
    $('status41').textContent='This copy died. Return to live readings to try again.'
    return
   }
   const c=current.c,m=c.personal
   let launch=m.queue[0]
   for(let t=1;t<=24;t++){
    $('status41').textContent=launch?'Checking forecast · '+(current.p.t-launch.start+1)+' / 8':'Looking for an awake forecast · '+t+' / 16'
    await new Promise(resolve=>requestAnimationFrame(resolve))
    if(token!==id)return
    Passage.advance(copy)
    current=JudgmentTrial.find(copy,c.id)
    if(!current){
     $('status41').textContent='This copy died before the check finished. No outcome was invented.'
     return
    }
    if(!launch){
     launch=m.queue.find(r=>r.start===current.p.t)
     if(!launch&&t>=16){
      $('status41').textContent='No forecast yet. The fish must be awake with memory, reinforcement and forecasts enabled.'
      return
     }
    }else if(!m.queue.includes(launch)){
     const finished=m.history[0]?.start===launch.start
     $('status41').textContent=finished?'Copy only · '+m.samples+' learned forecasts. Run it again to follow the same life.':
      'No observation was saved. Sleep, frozen learning or a disabled sense can interrupt this test.'
     if(finished)display(c)
     return
    }
   }
  }catch(e){
   $('status41').textContent='Could not finish the comparison. Return to live readings and try again.'
   throw e
  }finally{
   if(token===id){button.textContent='Next forecast';button.disabled=!current}
  }
 }
 function tab(id){
  stop()
  if(id!=='future41')return
  const ready=!!p.pain&&p.cells.length>0
  $('early41').hidden=ready;$('ready41').hidden=!ready
  if(!ready)return
  const el=$('fish41')
  el.replaceChildren()
  const rank=c=>(c.temporal.asleep?-100:0)+(c.personal?.samples??0)-(c.hunter?1:0)
  for(const c of p.cells.slice().sort((a,b)=>rank(b)-rank(a)))
   el.add(new Option((c.hunter?'Hunter':'Grazer')+' #'+c.id,c.id))
  if(selected&&p.cells.includes(selected))el.value=selected.id
  select()
 }
 // These are held-out observer records. They never enter a live brain.
 function examples(rows){
  const el=$('case41'),axis=$('axis41')
  const cases=rows.flatMap(row=>row.candidates.map(c=>({...c,seed:row.seed})))
  if(!cases.length)return
  for(const [i,r] of cases.entries())el.add(new Option(r.seed+' · #'+r.id+' · t'+r.start,i))
  D.labels.forEach((label,i)=>axis.add(new Option(label,i)))
  // Open on the largest improvement, labeled as such in the panel.
  const gain=r=>r.forks[r.base].cost-r.forks[r.best].cost
  el.selectedIndex=cases.reduce((i,r,j)=>gain(r)>gain(cases[i])?j:i,0)
  axis.value='4'
  const show=()=>{
   const r=cases[+el.value],j=+axis.value
   $('choiceNote41').textContent='Original · '+D.moves[r.base]+' / Personal · '+D.moves[r.best]+'. Starting '+D.labels[j].toLowerCase()+' · '+pct(r.now[j])+'.'
   const body=$('moves41')
   body.replaceChildren()
   for(const f of r.forks){
    const tr=body.insertRow(),i=f.arm
    const label=D.moves[i]+(f.lost?' · lost':f.stop?' · stopped':'')
    const values=[label,pct(r.options[i][j]),f.y?pct(f.y[j]):'—',f.cost==null?'—':f.cost.toFixed(4)]
    for(const v of values)tr.insertCell().textContent=v
    if(i===r.best)tr.style.color='#a3f9cb'
   }
   const delta=r.forks[r.best].cost-r.forks[r.base].cost
   $('result41').textContent=!Number.isFinite(delta)?'One outcome was unavailable.':
    Math.abs(delta)<.00005?'The costs agree to four decimal places.':
    'The personal choice cost '+Math.abs(delta).toFixed(4)+(delta<0?' less.':' more.')
  }
  el.onchange=axis.onchange=show
  $('evidence41').hidden=false
  show()
 }
 function start(change){
  if(location.protocol!=='file:')fetch('personal-fresh.json?v=41')
   .then(r=>r.json()).then(examples).catch(()=>{$('evidence41').hidden=true})
  $('languageLab').addEventListener('close',stop)
  $('fish41').onchange=$('live41').onclick=select
  $('record41').onchange=chart
  $('run41').onclick=run
  $('body41').onclick=()=>change('body38')
  $('branches41').onclick=()=>{
   change('imagine31')
   $('animal31').value=fish.id
   $('animal31').dispatchEvent(new Event('change'))
   $('current31').scrollIntoView({block:'center'})
  }
  $('memory41').onclick=()=>change('twins40')
  const menu=$('mode41')
  menu.add(new Option('Not installed','off'))
  menu.options[0].disabled=true
  for(const [k,v] of Object.entries(D.modes))menu.add(new Option(v,k))
  menu.onchange=()=>{
   D.enable(strait,menu.value)
   for(const b of strait.basins)b.personal.mode=menu.value
   select();update();save()
  }
 }
 return {start,tab}
})()
