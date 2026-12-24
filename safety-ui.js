'use strict'
const SafetyView=(()=>{
 const $=id=>document.getElementById(id),T=SafetyTrial,S=Shadows
 const fmt=x=>x.toFixed(3),pct=x=>(100*x).toFixed(1)+'%'
 let moved=false,fish,loaded=false
 function drawCurve(curve,pair){
  const x=t=>15+300*t,y=v=>104-128*v
  const line=curve.map((v,i)=>(i?'L':'M')+x(i/40)+' '+y(v)).join(' ')
  const points=pair.map((v,i)=>'<circle cx="'+x(Safety.light(i?T.shade:T.sun))+'" cy="'+y(v.risk)+'" r="5" fill="'+(i?'#9cd7ff':'#ffcf84')+'" stroke="#03212e" stroke-width="2"/>').join('')
  $('curve52').innerHTML='<defs><linearGradient id="range52"><stop stop-color="#0d1d41"/><stop offset="1" stop-color="#236766"/></linearGradient></defs>'+
   '<rect width="330" height="145" rx="14" fill="url(#range52)"/>'+
   '<path d="M15 104H315" stroke="#92c4cb"/><path d="M15 '+y(.15)+'H315" stroke="white" stroke-dasharray="4 4"/>'+
   '<path d="'+line+'" fill="none" stroke="#88ffd2" stroke-width="2.5"/>'+points+
   '<g fill="#e5fff6" font-size="12"><text x="15" y="19">Warning</text><text x="15" y="129">Dim</text><text x="315" text-anchor="end" y="129">Bright</text><text x="315" y="19" text-anchor="end">Dodge ≥ 0.15</text></g>'
 }
 function chart(){
  const mode=$('rule52').value,passes=+$('passes52').value,alternate=$('course52').value==='both'
  const alarm=moved?T.shade:T.sun
  $('silence52').disabled=mode==='learn'
  if(mode==='learn')$('silence52').value=''
  const lesion=$('silence52').value
  const {pair,curve}=T.compare(fish,{mode,passes,alarm,safe:T.shade,other:T.sun,alternate,lesion})
  $('count52').textContent=passes
  $('move52').setAttribute('aria-pressed',moved)
  $('move52').textContent=moved?'Alarm back in sun':'Move alarm to shade'
  const place=alternate&&passes>=2?'in alternating shade and sun':'in shade'
  $('story52').textContent='A predator approaches in '+(moved?'shade':'sunlight')+'. '+
   (passes?'A harmless lookalike passes '+place+(passes===1?' once.':' '+passes+' times.'):'There are no safe encounters yet.')+
   ' Now the same harmless swimmer approaches in both settings.'
  $('pair52').innerHTML=pair.map((v,i)=>'<article><div class="water52">'+
   '<span>'+(i?'Shade':'Sunlight')+'</span>'+ShadowView.silhouette(v,'s'+i)+'</div>'+
   '<strong>'+(v.dodge?'Dodge':'Stay')+'</strong><div class="meter52"><b style="width:'+100*v.risk+'%"></b></div>'+
   '<small>'+fmt(v.risk)+' warning</small></article>').join('')
  $('note52').textContent=lesion==='safe'?'Safety recall is silent. The alarm weights are still there.':
   lesion==='alarm'?'Only motion and learned safety contribute to this test.':
   mode==='learn'||mode==='pooled'?'Light plays no part in this rule. Both probes produce the same warning.':
   mode==='renew'?'Only safe encounters carry a light cue. Moving the alarm leaves the answer unchanged.':
   passes===0?'The warning spreads to similar light. Add safe passes to see where it fades.':
   alternate&&passes>=2?'The grazer has practised safe passes in both settings.':
   moved?'The alarm and the quiet passes now happen in the same light.':
   'Drag safe passes to zero, then add one at a time. The white line marks the dodge threshold.'
  drawCurve(curve,pair)
  const parts=pair.map(v=>v.safety?'('+fmt(v.motion)+' + '+fmt(v.safety.alarm)+' − '+fmt(v.safety.safe)+')':'')
  $('explain52').textContent='Each dot is a probe. The curve shows what would happen at other light levels. '+
   (mode==='learn'?'The original visual system has one set of weights.':
   'The warning adds alarm to motion and subtracts safety, bounded between zero and one. Sunlight '+parts[0]+', shade '+parts[1]+'.')
 }
 // A slice through the actual 16 × 12 × 6 volume at the swimmer’s y.
 // The horizontal axis wraps, keeping the observer in the middle.
 function water(){
  const g=$('column52').getContext('2d'),z=fish.z
  const u=(fish.x+480)%960,clamp=x=>Math.max(0,Math.min(1,x))
  g.fillStyle='#061522';g.fillRect(0,0,840,340)
  for(let j=0;j<16;j++){
   const left=(60*j-u+960)%960
   for(let k=0;k<180;k++){
    const o={x:j*60+30,y:fish.y,z:k+.5}
    const l=clamp(Math.sqrt(Column.light(p,o)))
    const solid=Sea.cells[j+Math.floor(o.y/60)*16+Math.floor(k/30)*192].solid
    g.fillStyle=solid?'#081b23':'rgb('+Math.round(6+71*l)+','+Math.round(21+191*l)+','+Math.round(41+170*l)+')'
    for(const d of [left,left-960])g.fillRect(Math.floor(d*.875),Math.floor(k*340/180),54,2)
   }
  }
  g.fillStyle='#0a202c'
  for(const wall of p.ledges?.walls??[])for(const [a,b,c,d,e,f] of wall.boxes)if(fish.y>=c&&fish.y<=d){
   const x=(a-u+960)%960
   for(const left of [x,x-960])g.fillRect(left*.875,e*340/180,(b-a)*.875,(f-e)*340/180)
  }
  const y=z*340/180
  g.strokeStyle='#d4fff788';g.lineWidth=2;g.setLineDash([6,8])
  g.beginPath();g.moveTo(0,y);g.lineTo(840,y);g.stroke();g.setLineDash([])
  const glow=g.createRadialGradient(420,y,5,420,y,42)
  glow.addColorStop(0,'#e6fc99aa');glow.addColorStop(1,'#a5fba700')
  g.fillStyle=glow;g.fillRect(375,y-45,90,90)
  g.beginPath();g.arc(420,y,11,0,Math.PI*2);g.fillStyle='#ffe293';g.fill()
  g.strokeStyle='#082631';g.lineWidth=4;g.stroke()
  g.font='27px Arial';g.fillStyle='#ecfffb'
  g.shadowBlur=4;g.shadowColor='#00111e'
  g.fillText('Surface',18,34);g.fillText('180 m',18,321);g.shadowBlur=0
  const l=Safety.light(Column.light(p,fish))
  $('depth52').textContent='Grazer #'+fish.id+' at '+Math.round(z)+' m. Its light response is '+pct(l)+
   ' of the way from dim to bright. This slice follows the fish across the basin. Depth, daylight, algae and debris affect the light it senses. Depth and position stay out of this learner.'
 }
 function live(preview=false){
  const m=fish.shadow,s=m?.safety,q=m?.last,mode=p.shadows?.mode
  if(!preview)$('mode52').value=mode??'observe'
  $('live52').textContent=(!mode?'Visual learning is off. The trial above uses a copy.':S.modes[mode]+' · Grazer #'+fish.id+
   (s?' completed '+s.samples+' forecasts. '+s.changed+' gave a different yes or no warning from v51.':
   Safety.modes[mode]?' is waiting for its first complete lesson.':' uses the earlier visual rule.'))+
   (s&&q?.safety?' Its last warning was '+fmt(q.safety.value)+' with the sensed light. '+(q.y?'An alarm followed.':'No alarm followed.'):'')
  const rule=$('mode52').value
  const hints={observe:'Learn safety in context without steering.',paired:'Use local light when learning and recalling alarm and safety.',renew:'Use local light for safe encounters. An alarm applies in all light.',pooled:'Store alarm and safety separately, with the same response in all light.',invert:'Learn safety using the sensed light. Reverse bright and dim at recall.',off:'Clear all visual learning and stop watching silhouettes.'}
  $('hint52').textContent=(hints[rule]??'Use the v51 rule described in Silhouettes.')+
   (rule!=='off'&&m?.safety&&!(rule===mode||['observe','renew','invert'].includes(mode)&&['observe','renew','invert'].includes(rule))?' Switching to this rule clears light memories.':'')+
   (!p.predation||!p.memory||!p.forecast||!p.reinforce||p.evade===false?' Learning requires hunters, evasion, memory, forecasting and reinforcement.':'')
  water()
 }
 function select(){
  fish=p.cells.find(c=>c.id===+$('fish52').value)
  chart();live()
 }
 function show(){
  if(!loaded&&location.protocol!=='file:'){
   loaded=true
   Promise.all(['safety-results','safety-control'].map(k=>fetch(k+'.json?v=52').then(r=>r.json())))
    .then(([results,tests])=>study(results,tests)).catch(()=>{loaded=false;$('study52').hidden=true})
  }
  const list=p.cells.filter(c=>!c.hunter),ok=!!(p.pursuit&&p.fly&&list.length)
  $('early52').hidden=ok;$('ready52').hidden=!ok
  if(!ok)return
  const el=$('fish52')
  el.replaceChildren()
  for(const c of list)el.add(new Option('Grazer #'+c.id,c.id))
  if(list.includes(selected))el.value=selected.id
  select()
 }
 function study(data,tests){
  const select=$('seed52'),body=$('rows52')
  select.replaceChildren(new Option('All seas','all'))
  for(const seed of tests.map(t=>t.seed))select.add(new Option(seed,seed))
  const sum=(rows,fn)=>rows.reduce((n,r)=>n+fn(r),0)
  function headers(...titles){
   $('head52').innerHTML=titles.map(t=>'<th>'+t+'</th>').join('')
   body.replaceChildren()
  }
  function add(...values){
   const tr=body.insertRow()
   for(const v of values)tr.insertCell().textContent=v
  }
  function redraw(){
   const key=$('measure52').value
   const match=r=>select.value==='all'||r.seed===select.value
   const group=tests.filter(match),rows=data.filter(match),watch=rows.filter(r=>r.arm==='observe')
   const rules={learn:'Original',pooled:'Ignore light',renew:'Safety only',paired:'Both'}
   let text
   if(key==='gap'){
    headers('Light gap','Pairs','Split')
    for(let i=0;i<4;i++){
     const groups=group.map(r=>r.estimates.paired.groups[i])
     add((i*25)+'–'+(i*25+25)+'%',sum(groups,r=>r.n),sum(groups,r=>r.split))
    }
    text='The gap is the difference between the two light responses on a 0 to 100% scale. Larger gaps make the two settings easier to distinguish. Both memories use light.'
   }else if(key==='life'){
    headers('Rule','Dodges','Alive')
    for(const [arm,label] of Object.entries({observe:'Watch',...rules,invert:'Reversed¹'})){
     const rs=rows.filter(r=>r.arm===arm)
     add(label,fmt(sum(rs,r=>r.strokes/r.n)/rs.length),pct(sum(rs,r=>r.alive/r.n)/rs.length))
    }
    text='Early dodge strokes per founding grazer and survival after 400 ticks. Populations start together and swim independently. ¹ Safety only, with light reversed at recall.'
   }else if(key==='forecast'){
    headers('Rule','Caught','False','Error')
    for(const [k,label] of Object.entries({...rules,pairedInvert:'Reversed²'})){
     const avg=f=>sum(watch,r=>f(r.all,r.all[k]))/watch.length
     add(label,pct(avg((r,s)=>s.hit/r.alarms)),pct(avg((r,s)=>s.false/(r.n-r.alarms))),avg((r,s)=>s.loss/r.n).toFixed(5))
    }
    text=sum(watch,r=>r.all.n).toLocaleString('en-US')+' matched forecasts. Caught and False are warning rates before an alarm and during calm. Error is mean squared error. Each sea counts equally. ² Both memories, with light reversed at recall.'
   }else{
    headers('Rule','Split','Both stay')
    for(const [k,label] of Object.entries({...rules,same:'Safety · moved',pairedSame:'Both · moved',pairedBoth:'Safe in both',pairedNoAlarm:'Mute alarm',pairedNoSafe:'Mute safety'})){
     const rs=group.map(t=>t.estimates[k][key==='tank'?'all':'reverse'])
     add(label,sum(rs,g=>g.split),sum(rs,g=>g.bothQuiet))
    }
    text='One alarm, four safe passes and two harmless probes per grazer. Split counts dodges only in the first light setting. Moving the alarm puts it in the second setting with the safe passes. Remaining grazers dodged twice or only in the second setting.'+
     (key==='reverse'?' Both tests approach from the opposite side.':' Both tests approach from the training side.')
   }
   $('caption52').textContent=text
  }
  $('result52').textContent='Across 12 seas, 422 of 1,116 observers dodged only in the alarm setting when both memories used light. Moving the alarm to the safe setting removed all 422 splits. In open water, ignoring light gave slightly lower forecast error. No survival gain was clear.'
  select.onchange=$('measure52').onchange=redraw
  redraw();$('study52').hidden=false
 }
 function start(tab){
  for(const [k,name] of Object.entries(S.modes))$('mode52').add(new Option(name,k))
  $('mode52').onchange=()=>live(true)
  $('fish52').onchange=select
  $('passes52').oninput=chart
  for(const id of ['rule52','silence52','course52'])$(id).onchange=chart
  $('move52').onclick=()=>{moved=!moved;chart()}
  $('reset52').onclick=()=>{
   moved=false;$('passes52').value=4;$('rule52').value='paired';$('silence52').value='';$('course52').value='shade'
   chart()
  }
  $('apply52').onclick=()=>{S.enable(strait,$('mode52').value);live();save();render();update()}
  $('setup52').onclick=()=>$('restart21').click()
  $('prior51').onclick=()=>{tab('shadow51');$('languageLab').scrollTop=0}
 }
 return {start,show}
})()
