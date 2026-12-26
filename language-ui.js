'use strict'

const LanguageView=(()=>{
 const $=id=>document.getElementById(id),L=Language
 const label=['Chemicals','Sound','Light']
 const percent=x=>Math.round(100*x)+'%'
 const numbers=x=>x.toLocaleString('en-US')
 function model(c){
  const t=c?.temporal
  return (c?.deep?'Deep':'Classic')+(t?' + '+Temporal.names[t.g.type]:'')+(c?.loop100?' + Transformer ×'+(c.loop100.gate?'1–4':p.life100.depth):'')
 }
 function details(c){
  const t=c.temporal,m=t?.mind
  if(!m)return 'Original controller · no temporal layer'
  return (t.asleep?'Asleep':'Awake')+' · '+percent(m.forecast)+' chance of a safe target in 120 ticks · '+
   m.dream.input.length+' dream neurons · '+m.dreams+' replays · '+m.kept+'/'+m.attempts+' changes kept'
 }
 function inspect(c,a){
  $('mind21').hidden=!p.language&&!p.integrated
  if($('mind21').hidden)return
  $('model21').textContent=model(c)
  $('rest21').textContent=c.temporal?.asleep?'Resting':''
  $('memory21').textContent=details(c)
  const m92=c.events92
  $('forecast92').hidden=!m92
  if(m92){
   const last=m92.prev?.blocks[1].att[0]
   const focus=last?m92.events[last.indexOf(Math.max(...last))].tag:'No context'
   $('forecast92').textContent='Transformer · '+m92.events.length+'/32 events · '+m92.updates+
    ' updates · Block 2, head 1 focuses on '+focus+
    (m92.n?' · Error '+(m92.loss/m92.n).toFixed(3)+' vs '+(m92.naive/m92.n).toFixed(3)+' for persistence':'')
  }
  SocialView.inspect(c,a)
  $('inspect23').hidden=!c.body
  $('inspect41').hidden=!c.pain
  $('inspect38').hidden=!c.pain
  $('inspect35').hidden=!c.rim
  $('inspect34').hidden=!c.mouth||c.hunter&&!(p.web?.nursery||p.web?.flexible)
  $('inspect33').hidden=!c.fly
  $('inspect32').hidden=!c.imagine?.trust
  $('inspect31').hidden=!c.imagine
  $('intent31').hidden=!c.imagine
  if(c.imagine){
   const q=c.imagine.last
   $('intent31').textContent=q?(c.imagine.active?'Now':'Last choice')+' · '+ImaginationView.moves[q.arm]+
    (q.stop?' · interrupted by '+q.stop:q.explore?' · exploring':'')+' · '+c.imagine.samples[0]+' short forecasts learned':'Waiting for a change in breathing or contact with sediment.'
  }
  $('inspect30').hidden=!c.palate?.flex
  $('inspect29').hidden=!c.nose
  $('inspect28').hidden=!c.palate
  $('inspect27').hidden=!c.review
  $('inspect26').hidden=!c.line
  $('inspect24').hidden=!c.places
  const raw=a.language?.raw
  $('bars21').innerHTML=raw?raw.map((v,i)=>'<span title="'+L.names[i]+' · '+v.toFixed(3)+'" style="--tone:'+L.colors[i]+';--level:'+percent(Math.min(1,v))+'"></span>').join(''):''
 }
 function draw(p,pose,width,height,ratio,selected){
  const canvas=$('waves21')
  canvas.hidden=!p.language||!p.signals||p.language.hide
  if(canvas.hidden)return
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
  const g=canvas.getContext('2d')
  g.setTransform(ratio,0,0,ratio,0,0)
  g.clearRect(0,0,width/ratio,height/ratio)
  g.globalCompositeOperation='lighter'
  for(const e of p.language.waves){
   const age=p.t-e.t,call=e.kind==='sound'
   const pos=pose.project(e),focus=selected?.id===e.id
   const color=L.colors[(call?6:9)+e.band]
   if(call){
    const r=Math.min(360,(age+.35)*L.speed)
    g.strokeStyle=color
    g.lineWidth=focus?2:1.25
    g.globalAlpha=(focus ? .85:.41)*e.power*Math.max(0,1-age/10)
    g.beginPath()
    g.ellipse(pos.x,pos.y,r*pose.sx,r*pose.sy,0,0,Math.PI*2);g.stroke()
   }else{
    const radius=(focus?90:54)*(.55+e.power)
    const glow=g.createRadialGradient(pos.x,pos.y,0,pos.x,pos.y,radius)
    glow.addColorStop(0,'#fff');glow.addColorStop(.13,color);glow.addColorStop(1,color+'00')
    g.fillStyle=glow
    g.globalAlpha=.78*e.power*(1-age/(e.duration+1))
    g.fillRect(pos.x-radius,pos.y-radius,2*radius,2*radius)
   }
  }
  g.globalAlpha=1
 }
 function timeline(l){
  const g=$('timeline21').getContext('2d')
  g.clearRect(0,0,1440,264)
  for(let k=0;k<12;k++){
   const y=k*21+8
   g.font='18px monospace';g.fillStyle=L.colors[k]
   g.fillText(L.names[k],10,y+15)
   for(let i=0;i<120;i++){
    const n=l.history[i-120+l.history.length]?.sent[k]||0
    g.globalAlpha=n?Math.min(1,.32+.68*n/(k<6?25:2)):.06
    g.fillRect(110+i*11,y,9,17)
   }
   g.globalAlpha=1
  }
 }
 function context(){
  const l=p.language,k=+$('channel21').value
  if(!l)return
  const a=l.stats[k],all=l.stats[12]
  const rate=(r,field)=>r.n?percent(r[field]/r.n):'—'
  $('context21').innerHTML=[['target','Target in sight'],['threat','Hunter nearby'],['hungry','Hungry']].map(
   ([field,text])=>'<div>'+text+'<b>'+rate(a,field)+'</b>All decisions · '+rate(all,field)+'</div>').join('')
  $('contextNote').textContent=numbers(a.n)+' emissions · '+numbers(l.received[k])+' receiver readings · '+numbers(all.n)+' decisions. A reading may include the swimmer’s own trail.'
 }
 const option=(el,text,value)=>el.add(new Option(text,String(value)))
 function receiver(){
  const c=p.cells.find(o=>o.id===+$('animal21').value)
  $('hybrid21').hidden=!c?.temporal
  if(c?.temporal){
   const m=c.temporal.mind
   const weights=Skepticism.weights(m.reason)
   $('hybrid21').innerHTML=['Learned forecast','Cue delay','Target rhythm'].map((name,i)=>
    '<div>'+name+'<b>'+percent(weights[i])+'</b></div>').join('')+
    '<p>Trust after '+m.n+' scored predictions · '+m.reason.changes+' resets · '+
     (m.n?(m.error/m.n).toFixed(3)+' mean squared error':'collecting evidence')+'</p>'
  }
  $('replay21').hidden=!p.language||!c
  $('live21').textContent=c?model(c)+' · '+details(c):'No living receivers.'
  if(!p.language||!c)return
  const last=c.voice.last
  $('channels21').innerHTML=L.names.map((name,i)=>'<div style="--tone:'+L.colors[i]+'"><b>'+name+
   '</b><span>'+ (last?last.sent[i].toFixed(2):'—')+'</span><span>'+(last?last.raw[i].toFixed(2):'—')+'</span></div>').join('')
  const value=$('sample21').value
  const angle=c.a+Number($('bearing21').value)*Math.PI/2
  const l={...p.language,waves:[],listen:{scent:true,sound:true,light:true}}
  const test={...p,language:l,signals:true,probeScent:Array(6).fill(0)}
  const a=decide(test,c)
  const chemical=value.startsWith('chem')
  $('bearing21').disabled=chemical
  let note
  if(chemical){
   const k=Number(value.slice(4))
   test.probeScent[k]=1
   note='One full-strength scent sample at the receiver.'
  }else{
   const e=value.startsWith('record')?p.language.recent[Number(value.slice(6))]:
    {kind:value,band:1,power:1,duration:3}
   l.waves.push({...e,x:(c.x+24*Math.cos(angle)+W)%W,y:(c.y+24*Math.sin(angle)+720)%720,z:c.z,id:-1,t:p.t-1})
   note=(e.id?'Recorded from #'+e.id+', replayed as a stranger':'Synthetic pulse')+' · strength '+e.power.toFixed(2)+' · '+e.duration+
    ' ticks. Test the first tick from 24 units away. A reef may block light.'
  }
  const b=decide(test,c)
  $('response21').innerHTML=['turn','thrust','dive'].map(key=>'<div>'+key+'<b>'+a[key].toFixed(3)+' → '+b[key].toFixed(3)+'</b></div>').join('')
  $('replayNote').textContent=note+' Both copies start with the other communication channels silent. '+(b.integration?.next.asleep?'This swimmer is resting.':'The live pond is unchanged.')
 }
 function refresh(){
  const l=p.language,m=p.integrated
  $('version21').textContent='106 / Day '+Math.floor(p.t/100)+' · Paused'
  $('intro21').textContent=!p.column?'Choose Set up a pond to try the 3D systems.':l?'Amber rings mark calls. Colored flashes carry light. Each swimmer can also leave six chemical trails.':
   'This pond uses the three original chemical signals. You can add the new channels without replacing your swimmers.'
  $('activityBody').hidden=!l
  $('enable21').hidden=!!l||!p.column
  $('upgrade21').hidden=!!p.social||!p.column
  $('now21').textContent=(p.architecture==='deep'?'Deep · ':p.architecture==='mixed'?'Mixed · ':'Classic · ')+(m?(m.mode==='competition'?'Six memories':'Hybrid'):'Pond brain')+(l?' + language':'')+(p.social?(p.social.mode==='individual'?' + recognition':' + anonymous learning'):'')+
   (m?' · '+numbers(m.dreams)+' replays · '+numbers(m.accepted)+' changes kept':'')
  const el=$('animal21')
  el.replaceChildren()
  for(const c of p.cells)option(el,'#'+c.id+' · '+(p.predation&&c.hunter?'Hunter':'Grazer')+' · G'+c.gen,c.id)
  if(selected&&p.cells.includes(selected))el.value=selected.id
  if(l){
   timeline(l);context()
   for(const input of $('filters21').querySelectorAll('input')){
    const {key,kind}=input.dataset
    input.checked=key==='all'?p.signals:key==='show'?!l.hide:l[key][kind]
    input.disabled=!p.signals&&key!=='all'
   }
   const list=$('sample21')
   list.replaceChildren()
   for(let i=l.recent.length-1;i>=0;i--){
    const e=l.recent[i]
    option(list,'#'+e.id+' · '+L.names[(e.kind==='sound'?6:9)+e.band]+' · t'+e.t,'record'+i)
   }
   option(list,'Test call','sound');option(list,'Test light','light')
   for(let i=0;i<6;i++)option(list,'Scent '+L.names[i],'chem'+i)
  }
  receiver()
  SocialView.refresh()
  SeaView.refresh()
  PlacesView.refresh()
  PassageView.refresh()
  UndertowView.refresh()
  JudgmentView.refresh()
  DigestionView.refresh()
  PlumeView.refresh()
  RelearningView.refresh()
  ImaginationView.refresh()
  ForesightView.refresh()
  FanoutView.refresh()
  TastingView.refresh()
  LedgeView.refresh()
  OrchardView.refresh()
  PainView.refresh()
  TwinView.refresh()
 }
 function tab(id){
  $('labSelect34').value=id
  $('intro21').hidden=id==='listen91'||id==='hunt90'||id==='reef86'||id==='synapses84'||id==='water82'||id==='skin81'||id==='impact80'||id==='field79'||id==='fork78'||id==='fork77'||id==='fork76'||id==='detour75'||id==='return74'||id==='land71'||id==='living70'||id==='trust69'||id==='flume68'||id==='optic67'||id==='return66'||id==='water64'||id==='joy63'||id==='tempo62'||id==='approach61'||id==='nudge60'||id==='sequence59'||id==='school58'||id==='nest56'||id==='web54'||id==='life53'||id==='safe52'||id==='shadow51'||id==='wait50'||id==='inquire49'||id==='tails48'||id==='look47'||id==='ripple46'||id==='faces45'||id==='tide44'||id==='reef43'||id==='curious42'||id==='future41'||id==='twins40'||id==='beds39'||id==='body38'||id==='garden36'||id==='rim35'||id==='mouth34'||id==='fly33'||id==='trust32'||id==='imagine31'||id==='return30'||id==='smell29'||id==='taste28'||id==='choice27'||id==='flow26'||id==='tides25'||id==='places24'||id==='sea23'||id==='social22'
  for(const button of document.querySelectorAll('[data-page]')){
   const current=button.dataset.page===id
   button.setAttribute('aria-pressed',current)
   $(button.dataset.page).hidden=!current
  }
  PersonalView.tab(id)
  ReefLearning.tab(id)
  if(id==='synapses84')SynapseView.show()
  if(id==='water82')LiquidView.show()
  if(id==='skin81')ReleaseView.show()
  if(id==='impact80')ImpactView.show()
  if(id==='field79')FieldView.show()
  if(id==='fork78')TideClassView.show()
  if(id==='fork77')ScoutView.show()
  if(id==='fork76')ForkView.show()
  if(id==='detour75')DetourView.show()
  if(id==='return74')RecallView.show()
  if(id==='land71')GrazeView.show()
  if(id==='living70')LivingView.show()
  if(id==='trust69')ReliabilityView.show(tab)
  if(id==='flume68')FlumeView.show(tab)
  if(id==='optic67')OpticView.show()
  if(id==='return66')ReturnView.show(tab)
  if(id==='water64')HydroView.show()
  if(id==='joy63')PleasureView.show()
  if(id==='tempo62')TempoView.show()
  if(id==='approach61')ApproachView.show()
  if(id==='nudge60')NudgeView.show()
  if(id==='sequence59')SequenceView.show()
  if(id==='school58')SchoolView.show()
  if(id==='nest56')NestView.show()
  if(id==='web54')WebView.show()
  if(id==='life53')LongevityView.show()
  if(id==='safe52')SafetyView.show()
  if(id==='shadow51')ShadowView.show()
  if(id==='wait50')PatienceView.show()
  if(id==='inquire49')InquiryView.show()
  if(id==='tails48')FinView.show()
  if(id==='look47')LookView.show()
  if(id==='ripple46')RippleView.show()
  if(id==='faces45')MarkView.show()
  if(id==='tide44')TideView.show()
  if(id==='twins40')TwinView.show()
  if(id==='beds39')TwinView.beds()
  if(id==='body38')PainView.show()
  if(id==='garden36')OrchardView.show()
  if(id==='rim35')LedgeView.show()
  if(id==='listen91')ListeningView.show()
  if(id==='hunt90')HuntView.show()
  if(id==='reef86')LivingReefView.show()
  if(id==='fly33')FanoutView.show()
  if(id==='trust32')ForesightView.load()
  if(id==='imagine31')ImaginationView.show()
 }
 function start(){
  for(const [i,name] of L.names.entries())option($('channel21'),name,i)
  $('filters21').innerHTML=L.types.map((k,i)=>'<div><b>'+label[i]+'</b>'+
   ['send','listen'].map(key=>'<label><input type="checkbox" data-key="'+key+'" data-kind="'+k+'"> '+(key==='send'?'Send':'Receive')+'</label>').join('')+'</div>').join('')+
   '<div><b>Display</b><label><input type="checkbox" data-key="show"> Pulses</label><label><input type="checkbox" data-key="all"> Signaling</label></div>'
  $('filters21').onchange=e=>{
   const {key,kind}=e.target.dataset
   if(key==='all')p.signals=e.target.checked
   else if(key==='show')p.language.hide=!e.target.checked
   else p.language[key][kind]=e.target.checked
   sync();refresh();render();save()
  }
  for(const button of document.querySelectorAll('[data-page]')){
   button.onclick=()=>tab(button.dataset.page)
   $('labSelect34').add(new Option(button.textContent,button.dataset.page))
  }
  $('labSelect34').onchange=e=>tab(e.target.value)
  ListeningView.start()
  HuntView.start()
  LivingReefView.start()
  const links={listenLink91:'listen91',huntLink90:'hunt90',reefLink86:'reef86',synapseLink:'synapses84',waterLink82:'water82',skinLink81:'skin81',impactLink80:'impact80',fieldLink79:'field79',schoolLink78:'fork78',lookLink77:'fork77',forkLink76:'fork76',detourLink75:'detour75',recallLink74:'return74',grazeLink71:'land71',livingLink70:'living70',trustLink69:'trust69',flumeLink:'flume68',opticLink:'optic67',return66Link:'return66',waterLink:'water64',joyLink:'joy63',tempoLink:'tempo62',aimLink:'approach61',nudgeLink:'nudge60',sequenceLink:'sequence59',schoolLink:'school58',nestLink:'nest56',webLink:'web54',lifeLink:'life53',safetyLink:'safe52',shadowLink:'shadow51',patienceLink:'wait50',inquiryLink:'inquire49',finLink:'tails48',lookLink:'look47',rippleLink:'ripple46',markLink:'faces45',seasonLink:'tide44',reefLink:'reef43',futureLink:'future41',twinLink:'twins40',bodyLink:'body38',gardenLink:'garden36',rimLink:'rim35',mouthLink:'mouth34',flyLink:'fly33',trustLink:'trust32',mindLink:'imagine31',
   returnLink:'return30',smellLink:'smell29',tasteLink:'taste28',choiceLink:'choice27',flowLink:'flow26',
   tideLink:'tides25',placeLink:'places24',seaLink:'sea23',socialLink:'social22'}
  for(const button of document.querySelectorAll('.listen21'))button.onclick=()=>{
   const link=Object.keys(links).find(name=>button.classList.contains(name))
   refresh()
   tab(links[link]??(button.closest('#mind21')?'receiver21':'activity21'))
   $('languageLab').showModal();$('languageLab').scrollTop=0
  }
  const selector=$('compare21'),rows=$('rows21')
  const original=rows.innerHTML
  selector.disabled=true
  if(location.protocol!=='file:')fetch('language-results.json?v=21').then(r=>r.json()).then(data=>{
   for(const seed of new Set(data.map(r=>r.seed)))option(selector,seed,seed)
   selector.disabled=false
   selector.onchange=()=>{
    rows.innerHTML=original
    if(selector.value==='all')return
    const entries=data.filter(r=>r.seed===selector.value)
    for(const [i,r] of entries.entries()){
     const cells=rows.rows[i].cells
     cells[1].textContent=r.day24.alive
     cells[2].textContent=r.alive
     cells[3].textContent=r.births
    }
   }
  }).catch(()=>{selector.disabled=true})
  $('exit21').onclick=()=>$('languageLab').close()
  $('channel21').onchange=context
  for(const id of ['animal21','sample21','bearing21'])$(id).onchange=receiver
  $('enable21').onclick=()=>{L.enable(p);refresh();sync();render();save()}
  $('upgrade21').onclick=()=>{configureColumn('v24');refresh();sync();render();save()}
  LedgeView.start(refresh,tab)
  OrchardView.start(refresh,tab)
  PersonalView.start(tab)
  ReefLearning.start(tab)
  ShadowView.start(tab)
  SafetyView.start(tab)
  HydroView.start(tab)
  PleasureView.start(tab)
  TempoView.start(tab)
  ApproachView.start(tab)
  NudgeView.start(tab)
  SequenceView.start(tab)
  SchoolView.start(tab)
  NestView.start()
  WebView.start(tab)
  LongevityView.start(tab)
  PatienceView.start(tab)
  InquiryView.start(tab)
  FinView.start(tab)
  LookView.start(tab)
  RippleView.start(tab)
  MarkView.start(tab)
  TideView.start(tab)
  TwinView.start(tab)
  PainView.start(refresh)
  TastingView.start(refresh)
  FanoutView.start(refresh)
  SharedView.start(tab)
  ForesightView.start(refresh,tab)
  ImaginationView.start(refresh)
  RelearningView.start(refresh)
  PlumeView.start(refresh)
  DigestionView.start(refresh)
  JudgmentView.start(refresh)
  UndertowView.start(refresh)
  PassageView.start(refresh)
  PlacesView.start()
  $('add24').onclick=$('upgrade21').onclick
  SeaView.start()
  $('add23').onclick=$('upgrade21').onclick
  SocialView.start()
  $('add22').onclick=$('upgrade21').onclick
  const page={'#listening':'listen91','#hunters':'hunt90','#living-reef':'reef86','#synapses':'synapses84','#place-cells':'places24','#moving-sea':'water82','#feeling-free':'skin81','#before-impact':'impact80','#field-school':'field79','#tide-school':'fork78','#look-around':'fork77','#blind-fork':'fork76','#detour':'detour75','#under-kelp':'detour75','#out-of-sight':'return74','#current':'land71','#practice':'land71','#graze':'land71','#touch':'living70','#living-reefs':'living70','#learning-safety':'trust69','#body-current':'flume68','#optic':'optic67','#homecoming':'return66','#outer':'tides25','#water':'water64','#physics':'water64','#pleasure':'joy63','#tempo':'tempo62','#approach':'approach61','#roll':'approach61','#nudge':'nudge60','#sequence':'sequence59','#school':'school58','#missing':'nest56','#nests':'nest56','#shoal':'web54','#copepods':'web54','#food-web':'web54','#lifespan':'life53','#safety':'safe52','#shadows':'shadow51','#shared':'fly33','#patience':'wait50','#inquire':'inquire49','#tails':'tails48','#look':'look47','#ripple':'ripple46','#faces':'faces45','#tide':'tide44','#turnover':'tide44','#anemones':'reef43','#curiosity':'curious42','#future':'future41','#world-model':'future41','#twins':'twins40','#grounds':'beds39','#body':'body38','#pain':'body38','#reach':'tides25','#gardens':'garden36','#arches':'rim35','#sample':'mouth34','#sparse':'fly33','#trust':'trust32','#imagine':'imagine31','#silt':'imagine31','#return':'return30','#scent':'smell29','#taste':'taste28','#prawn':'choice27','#oyster':'choice27','#choice':'choice27','#flow':'flow26','#tides':'tides25','#reef':'places24','#combined':'study21','#social':'social22','#sea':'sea23'}[location.hash]
  if(page){
   refresh();tab(page);$('languageLab').showModal()
  }
  if(location.hash==='#shared')SharedView.open()
  $('restart21').onclick=()=>{
   $('languageLab').close();$('reset').click()
   $('regime').value='column';$('regime').dispatchEvent(new Event('change'))
   $('system21').value='combined';options38();$('founders').value='deep';$('withHunters').checked=true
  }
 }
 return {start,inspect,draw}
})()
function setupLanguage(){LanguageView.start()}
