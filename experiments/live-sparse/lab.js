'use strict'

const AssociationLab=(()=>{
 const widths={control:[],compact:[512],wide:[2048],both:[512,2048]}
 function start(){
  const args=new URLSearchParams(location.search)
  const mode=Object.hasOwn(widths,args.get('model'))?args.get('model'):'wide'
  const small=args.get('school')!=='108'
  $('life38').value=small?'small':'standard'
  p=pond('delta',true,'deep','column',true,true,null,schoolSize('combined'))
  setPredation(p,true)
  configureColumn('combined',true)
  const lab=AssociationMemory.create(widths[mode]),stats=lab.scores
  document.title='Colony · Sparse memory lab'
  document.body.dataset.view='experiment'
  document.querySelector('main').hidden=true
  const style=document.createElement('link')
  style.rel='stylesheet';style.href='experiments/live-sparse/lab.css?v=85'
  document.head.append(style)
  const host=document.createElement('div')
  host.id='memoryLab'
  host.innerHTML=`
   <div class="mastLab"><a href="./index.html">← Colony</a><small>Separate trial · Unsaved</small></div>
   <h1>One pattern, seven forecasts</h1>
   <p>Each grazer learns from its own experience. Watch 2,048 cells learn or compare two sizes on the same swim. The fish keep their usual steering.</p>
   <form><input type="hidden" name="lab" value="associations">
    <label>Founders<select name="school"><option>63</option><option>108</option></select></label>
    <label>Extra memory<select name="model">
     <option value="both">Compare both</option><option value="compact">512 cells</option>
     <option value="wide">2,048 cells</option><option value="control">Off · timing only</option>
    </select></label>
    <button class="primary">Restart trial</button>
   </form>
   <div class="labGrid">
    <div>
     <div class="tank"><canvas id="labWater" aria-label="Current basin"></canvas>
      <div class="tag" id="labClock"></div></div>
     <div class="row"><select aria-label="View basin" id="labBasin"></select>
      <select aria-label="Renderer" id="labRenderer">
       <option value="auto">Auto view</option><option>Canvas</option><option>WebGL</option>
      </select>
      <button id="labPause">Pause</button></div>
     <div id="labTimes"></div>
     <p>Target speed is 20 ticks per second. Times show the median of the last 60 ticks. Drawing measures frame submission and excludes the wait for the display.</p>
    </div>
    <div>
     <h2>Forecast error</h2>
     <p>Lower is better. Compare the same completed trials with and without each grazer’s learned trust.</p>
     <div class="labControls"><label>Forecast<select id="labReadout"><option value="trusted">Trusted</option><option value="loss">Raw</option></select></label>
      <label>Compare to<select id="labBaseline"><option value="base">History</option><option value="offset">One weight</option></select></label></div>
     <table><thead><tr><th>Outcome</th><th>Trials</th><th id="labRef">History</th>${lab.widths.map(n=>'<th>'+n.toLocaleString('en-US')+'</th>').join('')}</tr></thead>
     <tbody id="labScores"></tbody></table>
     <p id="labNote"></p>
    </div>
   </div>
   <details id="labCells"><summary>See the active cells</summary>
    <label>Swimmer <select id="labFish"></select></label>
    <p>Each bright square is one of the strongest 5% of cells. The scores below compare the latest completed forecast for this fish with what actually happened.</p>
    <div id="labPattern"></div>
    <table><thead><tr><th>Last forecast</th>${lab.widths.map(n=>'<th>'+n.toLocaleString('en-US')+'</th>').join('')}<th>Outcome</th></tr></thead><tbody id="labLessons"></tbody></table>
   </details>
   <details id="labHelp"><summary>How the scores work</summary>
   <p>History is a running mean for each fish and task. One weight learns a single correction to that mean. The sparse networks learn separate corrections for each pattern. Raw uses the full correction. Trusted lets each grazer learn how much of that change to use.</p>
   <p>A forecast only gets a score after its window closes. The numbers are mean squared errors. A quiet trial can make a simple predictor look very good. The extra networks have no control over movement here.</p></details>
   <p>Each restart creates the same five basins with the selected founding school. Your saved pond stays separate. <a href="./index.html#sparse">See forecasts in your pond ↗</a></p>`
  document.body.append(host)
  const form=host.querySelector('form')
  form.elements.school.value=small?'63':'108'
  form.elements.model.value=mode
  let canvas=$('labWater'),renderer=makeAquarium(canvas)
  const basin=$('labBasin')
  strait.basins.forEach((b,i)=>basin.add(new Option(b.basin.name,i)))
  const sim=[],draw=[],starts=[]
  let running=true,previous=-Infinity,updated=-Infinity
  function switchView(light){
   // A canvas cannot change context type after creation.
   const next=canvas.cloneNode(false)
   canvas.replaceWith(next)
   canvas=next
   renderer=light?simpleAquarium(canvas):makeAquarium(canvas)
   sim.length=draw.length=starts.length=0
   paint();report()
  }
  $('labRenderer').onchange=e=>switchView(e.target.value==='Canvas')
  function paint(){
   const w=canvas.clientWidth,h=canvas.clientHeight
   if(!w||!h)return
   const ratio=Math.min(1.4,window.devicePixelRatio||1)
   if(canvas.width!==Math.round(w*ratio))canvas.width=Math.round(w*ratio)
   if(canvas.height!==Math.round(h*ratio))canvas.height=Math.round(h*ratio)
   const pose=cameraPose(w,h,.58,0,1,null)
   pose.light=true
   renderer.paint(strait.basins[basin.selectedIndex],pose,ratio,null)
  }
  function pattern(){
   const fish=strait.basins[basin.selectedIndex].cells.filter(c=>lab.inspect(c)?.last)
   const menu=$('labFish'),box=$('labPattern'),rows=$('labLessons')
   const ids=fish.map(c=>c.id).join(',')
   if(menu.dataset.ids!==ids){
    const prior=menu.value
    menu.replaceChildren(...fish.map(c=>new Option('Grazer #'+c.id,c.id)))
    if(fish.some(c=>c.id===+prior))menu.value=prior
    menu.dataset.ids=ids
   }
   rows.replaceChildren()
   if(!fish.length){box.textContent='Waiting for an awake grazer.';return}
   const m=lab.inspect(fish[menu.selectedIndex]),{blocks,t}=m.last
   box.textContent='Last pattern · tick '+t
   const key=$('labReadout').value==='trusted'?'weighted':'estimates'
   m.lastLesson.forEach((r,k)=>{
    const row=rows.insertRow()
    row.insertCell().textContent=AssociationMemory.labels[k]
    for(const v of [...r[key],r.y])row.insertCell().textContent=v.toFixed(2)
   })
   blocks.forEach((code,j)=>{
    const n=lab.widths[j],dots=document.createElement('canvas')
    dots.width=64*8;dots.height=n/64*8
    const cx=dots.getContext('2d'),on=new Set(code)
    for(let i=0;i<n;i++){
     cx.fillStyle=on.has(i)?'#bcf699':'#275356'
     cx.fillRect(i%64*8,(i>>6)*8,6,6)
    }
    const label=code.length+' of '+n+' cells active'
    dots.setAttribute('aria-label',label)
    box.append(document.createElement('br'),label,dots)
   })
  }
  const median=v=>v.length?v.slice().sort((a,b)=>a-b)[v.length>>1].toFixed(1):'–'
  function report(){
   const total=strait.basins.reduce((n,b)=>n+b.cells.length,0)
   $('labClock').textContent='Tick '+p.t+' · '+total+' fish'
   const rate=starts.length>1?((starts.length-1)*1000/(starts.at(-1)-starts[0])).toFixed(1):'–'
   $('labTimes').textContent='Simulation '+median(sim)+' ms  ·  Draw '+median(draw)+' ms'+
    '\n'+rate+' ticks/s  ·  '+renderer.backend+($('labRenderer').value==='auto'?' (auto)':'')
   if(!lab.widths.length)return
   const losses=stats[$('labReadout').value],baseline=$('labBaseline')
   $('labRef').textContent=baseline.selectedIndex?'One wt.':'History'
   let rows=''
   AssociationMemory.labels.forEach((label,i)=>{
    if(i===0||i===4)rows+='<tr><th class="phase" colspan="'+(3+lab.widths.length)+'">'+
     (i?'24 ticks after a call':'Next 8 ticks')+'</th></tr>'
    const count=stats.count[i],values=[stats[baseline.value],...losses].map(v=>count?(v[i]/count).toFixed(4):'–')
    const low=Math.min(...values.map(Number))
    rows+='<tr><th>'+label+'</th><td>'+count+'</td>'+values.map(v=>
     '<td class="'+(+v===low&&values.filter(y=>y===v).length===1?'lowest':'')+'">'+v+'</td>').join('')+'</tr>'
   })
   $('labScores').innerHTML=rows
   $('labNote').textContent=stats.frames.toLocaleString()+' patterns sampled per layer. Scores include completed windows from all basins. One sea cannot establish a winner.'
   if($('labCells').open)pattern()
  }
  if(!lab.widths.length){
   host.querySelector('table').hidden=host.querySelector('.labControls').hidden=$('labCells').hidden=true
   host.querySelector('.labGrid h2').textContent='Timing control'
   host.querySelector('.labGrid h2 + p').hidden=true
   $('labNote').textContent='Restart with extra memory to see the forecasts.'
  }
  function toggle(){
   running=!running
   if(running)starts.length=0
   $('labPause').textContent=running?'Pause':'Resume'
   report()
  }
  $('labPause').onclick=toggle
  $('labCells').ontoggle=$('labFish').onchange=pattern
  $('labReadout').onchange=$('labBaseline').onchange=report
  basin.onchange=()=>{paint();report()}
  window.addEventListener('resize',paint)
  document.addEventListener('visibilitychange',()=>{starts.length=0})
  function frame(now){
   if(running&&!document.hidden&&now-previous>=49){
    previous=now
    const start=performance.now()
    starts.push(start)
    if(starts.length>61)starts.shift()
    lab.advance(strait)
    const end=performance.now()
    paint()
    sim.push(end-start);draw.push(performance.now()-end)
    if(sim.length>60){sim.shift();draw.shift()}
    if($('labRenderer').value==='auto'&&renderer.backend==='WebGL'&&starts.length>=21&&
      start-starts.at(-21)>1700)switchView(true)
    if(now-updated>=400){report();updated=now}
    if(!inhabited())toggle()
   }
   requestAnimationFrame(frame)
  }
  paint();report();requestAnimationFrame(frame)
 }
 return {start}
})()
