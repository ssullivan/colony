'use strict'
;(()=>{
 const $=id=>document.getElementById(id),G=Gyms
 const mint='#9aefca',orange='#ffbc83',gray='#3f616d'
 const rooms={
  memory:['What did the <em>flash predict?</em>','A blue or gold light appears, then goes dark. The fish turns before food appears on one side. Can it learn the link?',
   'This isolated Transformer observes a flash, darkness, a start cue and a food side. Each observation predicts the next one. Food is revealed after the turn. Four heads per block can inspect 32 events. The hybrid brain and other sensory drives are held out here.',[['erase','Clear context before turning'],['swap','Swap flash colours'],['remove','Hide the flash']]],
  shell:['Can fish leave <em>messages?</em>','One fish knows what lies ahead. It can move a shell, then leave. Can another fish read the arrangement?',
   'Two shells are fixed. The writer can carry a third to five different positions or skip it. A short swim follows the reader’s first choice. Both fish learn after the outcome. The writer gets a team reward and pays for placing a shell.',
   [['swap','Mislead the writer'],['erase','Erase reader weights'],['remove','Lift the third shell'],['naive','Reset writer weights']]],
  calls:['Who gave <em>the warning?</em>','Two callers share a pitch. A meal follows one voice and a threat follows the other. Watch the listener change course.',
   'The listener hears one pulse through the water. Food or danger arrives later. The same sound can take on opposite meanings. The motor goal comes from the listener’s own learned weights.',[['swap','Swap the callers'],['erase','Erase the listener'],['remove','Mute the sound']]],
  hunt:['Can a miss improve <em>aim?</em>','A hunter gets four strokes to intercept a moving target. Watch it switch between chasing and leading.',
   'The hunter sees rounded positions and estimates target motion. A visible miss adjusts aim. Tactics are scored against recent returns. Contact within 16 units counts as a hit. The prey follows a fixed crossing.',[['erase','Erase hunting weights']]]
 }
 const suspended=new Map()
 let recent,kind,s,pending,history,progress,paused=false,last=0,stamp=0,clock=0,seed=1
 const sign=x=>(x>0?'+':'')+x.toFixed(2)
 function meter(label,v){
  const width=Math.min(50,Math.abs(v)*50)
  return '<div class="meter"><span>'+label+'</span><div><i style="background:'+(v<0?orange:mint)+';left:'+(v<0?50-width:50)+'%;width:'+width+'%"></i></div><b>'+sign(v)+'</b></div>'
 }
 function weights(){
  const m=G.readouts(s)
  let html=''
  if(kind==='memory'){
   const v=recent?.pred??0
   html='<div class="label">Next food side</div>'+meter('Left / right',v)+'<div class="small">Signed difference in predicted signals</div>'
   html+='<div class="label">Attention at the turn</div><div class="heat">'
   for(let l=0;l<2;l++)for(let h=0;h<4;h++){
    const row=recent?.att[l][h]||[]
    html+='<span>B'+(l+1)+' · H'+(h+1)+'</span><div>'
    for(let i=0;i<32;i++){
     const k=i-32+row.length
     const tip=k<0?'Empty':recent.labels[k]+' · '+(31-i)+' back · '+(100*row[k]).toFixed(1)+'%'
     html+='<i title="'+tip+'" style="background:'+(k<0?'#193740':'rgba(145,255,209,'+(.09+.91*Math.sqrt(row[k]))+')')+'"></i>'
    }
    html+='</div>'
   }
   $('weights').innerHTML=html+'</div><div class="small">Oldest → newest · Brighter means more attention. Each row is one head in block 1 or 2.</div>'
   return
  }
  if(kind==='shell'){
   html='<div class="label">Writer · choice probability</div><div class="prob"><span></span>'+ShellWriter.offsets.map(x=>'<span>'+(x==null?'Skip':'+'+x)+'</span>').join('')+'</div>'
   m.policy.forEach((row,i)=>{
    html+='<div class="prob"><span>'+(i?'Danger':'Food')+'</span>'+row.map(v=>'<i class="'+(v===Math.max(...row)&&v>.2?'best':'')+'" style="background:rgba(78,185,157,'+(.1+.63*v)+')">'+Math.round(v*100)+'%</i>').join('')+'</div>'
   })
   html+='<div class="small">Drop distance from the middle of the row</div>'
  }
  if(m.values){
   html+='<div class="label">Reader · learned associations</div>'+m.values.map((v,i)=>meter((kind==='shell'?['Row','Triangle']:['Caller A','Caller B'])[i],v)).join('')+
    '<div class="small">← Avoid &nbsp; · &nbsp; Undecided near zero &nbsp; · &nbsp; Approach →</div>'
  }else{
   html='<div class="label">Hunter · aim weights</div>'+m.aim.map((v,i)=>meter(['Across','Depth','Across²','Depth²','Combined'][i],v)).join('')+
    '<div class="small">Signed motion features • Recent return '+sign(m.baseline)+'</div>'
  }
  $('weights').innerHTML=html
 }
 function stats(){
  weights()
  const a=history.slice(-60),n=a.length
  const rate=i=>a.slice(Math.max(0,i-9),i+1).filter(v=>v.hit).length/Math.min(i+1,10)
  const points=a.map((v,i)=>[3+i*314/Math.max(n-1,9),89-82*rate(i)])
  $('n').textContent=s.round+' completed'
  $('score').textContent=n?Math.round(rate(n-1)*100)+'%':'—'
  $('metric').textContent=kind==='hunt'?'Contacts · last 10':'Correct · last 10'
  $('chart').innerHTML='<path d="M0 7H320 M0 48H320 M0 89H320" fill="none" stroke="#41616a" stroke-dasharray="4 4"/>'+
   (n?'<polygon fill="#60dfad17" points="3,89 '+points.join(' ')+' '+points.at(-1)[0]+',89"/><polyline points="'+points.join(' ')+'" fill="none" stroke="'+mint+'" stroke-width="2.5"/><circle cx="'+points.at(-1)[0]+'" cy="'+points.at(-1)[1]+'" r="4" fill="'+mint+'"/>':'<text x="160" y="36" text-anchor="middle" fill="#abcbd0" font-size="13">Waiting for the first trial</text>')
  $('first').textContent='Trial '+Math.max(1,s.round-n+1)
  $('last').textContent=n?s.round:''
  $('strip').innerHTML=a.slice(-24).map(v=>'<i style="background:'+(v.hit?mint:v.miss?orange:gray)+'"></i>').join('')
  $('key').textContent=kind==='hunt'?'Mint · hit      /      Peach · miss':'Mint · correct   /   Peach · wrong   /   Grey · no choice'
 }
 function outcome(a){
  if(kind==='memory')return 'Predicted '+(a.pred>0?'right':'left')+' · Food appeared on the '+(a.right?'right':'left')+' · '+(a.hit?'Correct':'Missed')
  if(kind==='hunt')return a.kind+' · '+(a.hit?'Contact':'Missed')+' · Closest gap '+a.gap.toFixed(1)+' · First turn '+sign(a.turn)
  return (a.food?'Food':'Danger')+' · '+(kind==='shell'?(a.mark===6?'Row':a.mark===7?'Triangle':'No clear mark'):'Caller '+(a.caller?'B':'A'))+
   ' · '+(a.seek==null?'No choice':a.seek?'Approach':'Avoid')+' · '+(a.hit?'Correct':a.seek==null?'Abstained':'Wrong')
 }
 // Buffer one trial. The visible state advances only at the end of
 // playback, so pausing or testing cannot expose future weights.
 function prepare(){
  const next=structuredClone(s)
  pending={next,a:G.run(next)}
  progress=0
  $('trial').textContent='Trial '+(s.round+1)
  const a=pending.a
  const labels=kind==='memory'?['reader']:kind==='shell'?['writer','reader']:kind==='hunt'?['hunter','prey']:[a.caller?'B':'A','reader']
  $('legend').innerHTML=labels.map(k=>'<span><i style="background:'+GymWater.colors[k]+'"></i>'+(k.length===1?'Caller '+k:k[0].toUpperCase()+k.slice(1))+'</span>').join('')
 }
 function record(a){
  history.push({hit:a.hit,miss:!a.hit&&(kind==='hunt'||a.seek!=null)})
  if(history.length>60)history.shift()
 }
 function advance(n){
  s=pending.next
  let r=pending.a
  record(r)
  for(let i=1;i<n;i++){r=G.run(s,'train',kind==='memory'&&i===n-1);record(r)}
  $('note').textContent='Trial '+s.round+' · '+outcome(r)
  $('result').textContent=''
  recent=r;stats();prepare()
 }
 function draw(){
  const f=Math.min(progress,1)
  const stage=GymWater.draw($('tank'),kind,pending.a.frames,f,clock)
  const cue=kind==='shell'&&['Choosing','Carrying','Leaving'].includes(stage)?(pending.a.food?'Food':'Danger')+' · ':''
  $('stage').textContent=cue+stage
  $('scrub').value=Math.round(f*1000)
 }
 function pause(v){paused=v;$('play').textContent=v?'Play':'Pause';last=0}
 function frame(now){
  if(!paused&&!document.hidden&&now-stamp>=1000/30){
   const dt=last?Math.min(160,now-last)*+$('speed').value:0
   last=stamp=now;clock+=dt
   progress+=dt/(kind==='shell'?5300:kind==='memory'?3300:kind==='calls'?2400:1800)
   if(progress>=1.08)advance(1)
   draw()
  }
  requestAnimationFrame(frame)
 }
 function reset(){
  s=G.create(kind,seed);recent=null;history=[];clock=0
  $('new').textContent='Seed '+seed+' ↻'
  $('note').textContent='Fresh weights · No completed trials yet.'
  $('result').textContent=''
  stats();prepare();draw()
 }
 function compare(){
  pause(true)
  let trained=0,control=0
  const mode=$('probe').value
  for(let j=0;j<32;j++){
   const q=kind==='memory'?s:structuredClone(s)
   if(kind==='hunt')q.round=10000+j
   trained+=+G.run(q,'test',false,10000+j).hit
   if(mode==='naive')q.writer.temporal.mind.social.w.write=ShellWriter.empty()
   control+=+G.run(q,mode,false,10000+j).hit
  }
  $('result').textContent='After '+s.round+' trials · Intact '+trained+'/32 · Changed '+control+'/32'
 }
 function select(){
  if(kind)suspended.set(kind,{s,history,recent,seed,progress,clock,note:$('note').textContent})
  kind=Object.hasOwn(rooms,location.hash.slice(1))?location.hash.slice(1):'shell'
  for(const el of document.querySelectorAll('[data-room]'))el.setAttribute('aria-pressed',el.dataset.room===kind)
  const [title,about,method,tests]=rooms[kind]
  $('batch').textContent=kind==='memory'?'+100 trials':'+20 trials'
  $('question').innerHTML=title;$('about').textContent=about;$('method').textContent=method
  $('probe').replaceChildren(...tests.map(([v,name])=>new Option(name,v)))
  $('explain').textContent='Pause to test two copies on 32 matched trials with learning frozen. Your fish keeps its weights.'
  const stored=suspended.get(kind)
  if(!stored){seed=1;reset();return}
  s=stored.s;history=stored.history;recent=stored.recent;seed=stored.seed
  $('new').textContent='Seed '+seed+' ↻'
  $('note').textContent=stored.note;$('result').textContent=''
  stats();prepare();progress=stored.progress;clock=stored.clock;draw()
 }
 $('scrub').oninput=()=>{pause(true);progress=+$('scrub').value/1000;draw()}
 for(const el of document.querySelectorAll('[data-room]'))el.onclick=()=>{location.hash=el.dataset.room}
 $('play').onclick=()=>pause(!paused)
 $('step').onclick=()=>{pause(true);advance(1);draw()}
 $('batch').onclick=()=>{pause(true);advance(kind==='memory'?100:20);draw()}
 $('reset').onclick=reset
 $('new').onclick=()=>{seed++;reset()}
 $('compare').onclick=compare
 $('probe').onchange=()=>$('result').textContent=''
 window.addEventListener('resize',draw)
 window.addEventListener('hashchange',select)
 const circuits={
  sense:['The swimmer samples food, motion, pressure, pain and received signals from its own body.','The model converts a sequence of tokens into embeddings and represents their order.'],
  state:['A gated recurrent unit and selective state-space layer compress the recent past into the swimmer’s own state.','Attention reads representations at earlier positions. A key and value cache avoids repeating work during generation.'],
  sparse:['A wide sparse expansion lets a grazer learn associations from a small set of active cells after a meal.','A feed-forward layer transforms each token representation. The model typically learns its weights during training.'],
  events:['The optional 32-dimensional Transformer samples every fourth awake stroke. Its two blocks look at up to 32 observations and learn by predicting eight sensory values.','Repeated blocks combine attention across positions and feed-forward processing. Next-token prediction supplies a training signal.'],
  motor:['In guide mode, useful forecasts can adjust movement and chemical output. Breathing, withdrawal and collision reflexes keep priority. Each tank here isolates a circuit.','A final readout produces scores for possible next tokens. Text generation samples or selects one, then repeats.']
 }
 function inspect(key){
  $('fishInfo').textContent=circuits[key][0];$('modelInfo').textContent=circuits[key][1]
  for(const b of document.querySelectorAll('[data-circuit]'))b.setAttribute('aria-pressed',b.dataset.circuit===key)
 }
 for(const b of document.querySelectorAll('[data-circuit]'))b.onclick=()=>inspect(b.dataset.circuit)
 inspect('events');select();requestAnimationFrame(frame)
})()
