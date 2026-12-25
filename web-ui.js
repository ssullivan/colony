'use strict'
const WebView=(()=>{
 const $=id=>document.getElementById(id),F=FoodWeb,R=WebReport
 const whole=v=>Math.round(v).toLocaleString('en-US')
 const basins=['Sunlit Reef','Shaded Sound','Amber Reach','Violet Narrows','Jade Banks']
 let rows,trials,draws,study,loading=false
 const archived=()=>$('source54').value!=='live'
 // Compare the same founding body in the two runs. Censor both at
 // tick 1,000 even when the longer archive contains a later first kill.
 function twins(){
  const panel=$('fry55')
  panel.hidden=!archived()||$('diet54').value!=='fry'||!rows
  if(panel.hidden)return
  const index=+$('source54').value,r=rows[index],fish=r.founders,menu=$('fish55')
  if(menu.dataset.seed!==r.seed){
   const previous=menu.value
   menu.replaceChildren()
   for(const c of fish)menu.add(new Option(Arms.names[c.style]+' #'+c.id,c.id))
   if(fish.some(c=>String(c.id)===previous))menu.value=previous
   menu.dataset.seed=r.seed
  }
  const c=fish.find(c=>c.id===+menu.value)
  const meals=c.small===1?'one plankton meal':(c.small||'no')+' plankton meals'
  const harmful=c.bad===1?'One was harmful. ':c.bad?c.bad+' were harmful. ':''
  $('story55').textContent='Hunter #'+c.id+' ate '+meals+' before age 180. '+
   (c.small===1&&c.bad?'It was harmful. ':harmful)+'Both copies could hunt fish as adults.'
  const x=t=>12+.316*t
  let svg='<rect x="12" y="21" width="'+(x(180)-12)+'" height="90" rx="4" fill="#24505b"/>'+
   '<text x="'+x(180)+'" y="14" fill="#b5d9d5" font-size="13">Age 180</text>'+
   '<text x="290" y="14" fill="#b5d9d5" font-size="13">Tick 1,000</text>'
  const lines=[]
  for(const [i,name] of ['Prey only','Plankton first'].entries()){
   const y=51+i*50,t=c.first[i],end=c.death[i],stop=x(end??1000)
   svg+='<text x="16" y="'+(y-10)+'" style="text-anchor:start" font-size="14" fill="#e7fffa">'+name+'</text>'+
    '<path d="M12 '+y+' H328" stroke="#54767e" stroke-dasharray="2 4"/>'+
    '<path d="M12 '+y+' H'+stop+'" stroke="'+(i?'#8ce6bf':'#9abdd7')+'" stroke-width="5" stroke-linecap="round"/>'
   if(t!=null)svg+='<circle cx="'+x(t)+'" cy="'+y+'" r="6" fill="#ffcf84" stroke="#102f3c" stroke-width="2"/>'
   if(end!=null)svg+='<path d="M'+(stop-4)+' '+(y-5)+'l9 10m0 -10l-9 10" stroke="#ff9088" stroke-width="3"/>'
   const reason={'no sighting':' without seeing eligible prey','no contact':' after seeing prey but never reaching it',
    'missed strike':' after reaching prey','juvenile':' before maturity'}[c.loss[i]]||''
   lines.push(name+' · '+(t?'first catch at '+t:'no catch')+(end?', died at '+end+reason:', alive at 1,000')+'.')
  }
  $('path55').innerHTML=svg+'<path d="M'+x(180)+' 20V112" stroke="#aad8d5" stroke-dasharray="2 3"/>'
  $('pair55').textContent=lines.join(' ')+' A gold dot marks a first catch and × marks death.'
  const counts=f=>[0,1].map(i=>fish.filter(c=>f(c,i)).length).join(' → ')
  $('cohort55').textContent=r.seed+' · Prey only → Plankton first. Reached age 180 · '+counts((c,i)=>c.energy[i]!=null)+
   '. Caught fish by tick 1,000 · '+counts((c,i)=>c.first[i]!=null)+'. Alive at tick 1,000 · '+counts((c,i)=>!c.death[i])+'.'
  const draw=draws[index],old=trials.hunt.data[index]
  const gap=row=>row.missing[1]==null?'no gap':'first gap at tick '+whole(row.missing[1])
  $('draw55').textContent='All generations over 100 days. Hunters in the original food draw · '+gap(draw)+
   '. Prey only · '+gap(old)+'. Plankton first · '+gap(r)+'.'
 }
 function plot(){
  if(!rows)return
  const archivedSea=archived(),r=rows[archivedSea?+$('source54').value:0]
  const history=[[93,15,93,0],...r.history],k=+$('day54').value
  const high=Math.ceil(Math.max(...history.flatMap(a=>a.slice(0,2)))/20)*20
  const x=i=>36+310*i/40,y=n=>128-112*n/high
  let svg=''
  for(const val of [0,high/2,high]){
   svg+='<path d="M36 '+y(val)+'H346" stroke="#325560" stroke-dasharray="3 4"/>'+
    '<text x="15" y="'+(y(val)+4)+'" fill="#a6cdd3" font-size="12">'+val+'</text>'
  }
  for(let i=0;i<=40;i+=10)svg+='<text x="'+x(i)+'" y="148" fill="#a6cdd3" font-size="12">'+i*2.5+'</text>'
  svg+='<path d="M'+x(k)+' 8V128" stroke="#c9ebe8" opacity=".7"/>'
  for(const [j,color] of ['#8ff1c0','#ffb98c'].entries()){
   const path=history.map((v,i)=>(i?'L':'M')+x(i)+' '+y(v[j])).join('')
   svg+='<path d="'+path+'" fill="none" stroke="'+color+'" stroke-width="2.4"/>'+
    '<circle cx="'+x(k)+'" cy="'+y(history[k][j])+'" r="4.5" fill="'+color+'"/>'
  }
  for(const t of r.missing)if(t!=null){
   const at=x(t/250)
   svg+='<path d="M'+at+' 8V128" stroke="#ff9595" stroke-width="2" stroke-dasharray="3 3"/>'
  }
  $('chart54').innerHTML=svg
  const [g,h,a,young]=history[k]
  $('date54').textContent='Day '+k*2.5
  $('graze54').textContent=g+' grazers'
  $('hunt54').textContent=h+' hunters'
  const missing=r.missing.map((t,i)=>t?' First tick without '+(i?'hunters':'grazers')+' was '+whole(t)+'.':'').join('')
  $('pop54').textContent=r.seed+' · All basins. '+a+' of 93 founding grazers still alive and '+young+
   ' of their young reached adulthood by this day. The lowest counts over the full run were '+r.min[0]+' grazers and '+r.min[1]+' hunters.'+missing+(missing?' Red marks a first absence.':'')+
   (archivedSea?'':' Select an archived sea above to change this trace.')
 }
 function pods(b,idx){
  const demo=archived()?study?.[+$('source54').value]:null
  const live=!archived()&&b?.web?.pods
  const panel=$('pods55')
  panel.hidden=archived()&&$('diet54').value!=='fry'
  if(panel.hidden)return
  const animals=live?b.food.filter(f=>f.pod&&!f.pod.mysid):[]
  const animal=animals[0]
  const s=live||demo?.basins[idx]
  const pod=animal?.pod??{energy:45,heading:.42,phase:0}
  const g=$('pod55').getContext('2d')
  g.clearRect(0,0,640,280)
  Forage.paint(g,0,293,150,38,animal?Forage.phase(b,animal):1.25,true,{...pod,heading:.42})
  $('phase55').textContent=live?(animal?'Generation '+pod.gen:'No survivors'):'Separate 15-day trial'
  $('counts55').textContent=s?(live?'Your sea':demo.seed+' · Day 15')+' · '+basins[idx]+'. '+
   s.founders+' founders, '+whole(s.births)+' births, '+whole(live?animals.length:s.n)+' alive. Grazers ate '+
   whole(s.grazer)+', hunters ate '+whole(s.hunter)+(s.silver!=null?' and silvers ate '+whole(s.silver):'')+'. '+whole(s.deaths)+' died uneaten.'+
   (live?'':' This separate trial starts with some plankton replaced by copepods. The ledger below follows the selected diet.') :
   'Start with up to 16 copepods in each basin. They replace some of the starting plankton.'
  $('growth55').hidden=!s
  if(!s)return
  const stored=live?animals.reduce((v,f)=>v+F.price(f),0):s.energy
  $('grazing55').textContent=basins[idx]+' · Copepods grazed '+whole(s.grazed)+' units from algae. Survivors hold '+
   whole(stored)+' units. Other energy passed to fish, waste, remains and heat. The highest generation reached here was '+s.peakGen+'.'
  $('podTable55').hidden=!demo
  if(!demo)return
  $('podRows55').replaceChildren()
  const start=demo.basins.reduce((n,b)=>n+b.founders,0)
  for(const [j,[g,h,n]] of [[93,15,start],...demo.history].entries()){
   const row=$('podRows55').insertRow()
   for(const value of [j*2.5,n,g,h])row.insertCell().textContent=value
  }
 }
 function silvers(b,idx){
  const s=!archived()&&b?.web?.shoal,menu=$('whichSilver55')
  const last=menu.value
  menu.replaceChildren()
  if(s)for(const c of s.fish)menu.add(new Option('Silver '+(-c.id),c.id))
  if(s&&s.fish.some(c=>String(c.id)===last))menu.value=last
  menu.hidden=!menu.length
  const c=s&&s.fish.find(c=>c.id===+menu.value)
  const g=$('silverModel55').getContext('2d')
  g.clearRect(0,0,620,236)
  Forage.drawSilver(g,{x:0,y:0,z:0,a:.36,vz:-.35,age:c?c.age:180,id:c?c.id:-1},c?b.t:1,
   o=>({x:345+35*o.x,y:116+105*o.z,d:-o.y}))
  $('shoalStats55').textContent=s?basins[idx]+' · '+s.fish.length+' silvers alive. '+s.births+' born, '+s.eaten+
   ' eaten by hunters and '+s.deaths+' lost to age or starvation. The school ate '+s.bites+' copepods.':
   'Try a third kind of fish. Start a new school, let it swim, then reopen the food web to inspect a learner.'
  const m=c?.mind
  $('tinyBrain55').hidden=!m
  if(c&&!m)$('shoalStats55').textContent+=' This school uses reflexes only.'
  if(!m)return
  const strip=$('cells55')
  strip.replaceChildren()
  for(const x of m.x){
   const cell=document.createElement('span')
   cell.style.background=x>=0?'#85efca':'#ffbf77'
   cell.style.opacity=.18+.82*Math.abs(x)
   strip.append(cell)
  }
  strip.setAttribute('aria-label','Cell activity '+m.x.map(x=>x.toFixed(2)).join(', '))
  const rule={learn:'Six cells',rate:'Recent rate',pooled:'Lifetime rate',elapsed:'Time since sighting',mute:'Muted'}
  const pct=x=>Math.round(100*x)+'%'
  $('compare56').textContent=!m.windows||m.gap===0?'':(m.gap==null?'No sighting yet. ':'Last seen '+m.gap+' ticks ago. ')+
   'Six cells '+pct(m.risk)+' · Recent rate '+pct(m.rate)+' · Lifetime rate '+pct(m.pooled)+' · Time since sighting '+pct(m.elapsed)+'.'
  $('risk55').textContent='Silver '+(-c.id)+' · Age '+c.age+' ticks · '+m.lessons+' lessons. '+
   (c.age===0?'Waiting for the first stroke.':m.alarm===Shoal.horizon?'A hunter is visible. Escape comes first.':
    rule[s.mode]+' · '+pct(Shoal.forecast(m,s.mode))+' risk. '+(s.mode==='mute'?'The forecast is muted.':m.caution?'Holding back if food appears.':'No extra caution.'))+
   ' Green shows positive activity, amber negative.'
 }
 function ledger(){
  const menu=$('basin54'),live=!archived()
  const size=live&&strait?strait.basins.length:3
  const idx=+menu.value<size?+menu.value:0
  if(menu.length!==size){
   menu.replaceChildren(...basins.slice(0,size).map((name,i)=>new Option(name,i)))
   menu.value=String(idx)
  }
  const b=strait?.basins[idx]
  pods(b,idx);silvers(b,idx)
  const book=live?(b?.web?{...b.web,...F.audit(b)}:null):rows[+$('source54').value].basins[idx]
  const a=book?.pools,values=a?[a.algae+a.plants,a.food,a.fish,a.debris+a.buried]:null
  for(const [i,id] of ['producer54','food54','fishEnergy54','remains54'].entries())$(id).textContent=values?whole(values[i]):'—'
  $('books54').hidden=!book
  $('dietPanel54').hidden=live
  const name=live?(p.web?.mysids?'Silvers and mysids':p.web?.shoal?'Silvers':p.web?.pods?'Copepods':p.web?.nursery?'Plankton first':p.web?.larger?'Larger meals':p.web?.flexible?'Mixed diet':'Prey only'):rows[+$('source54').value].seed
  $('origin54').textContent=book?name+' · '+basins[idx]+' · Day '+(live?Math.floor(b.t/100):100)+
   '. Numbers show stored energy. The dotted arrow carries minerals.':
   'Your school uses the earlier food rules. Start a new living sea for live accounts, or select an archived sea above.'
  if(!book)return
  const valid=Math.abs(book.error)<R.epsilon
  $('balance54').textContent=valid?'Balanced':'Out of balance'
  $('balance54').style.color=valid?'#b8fcdd':'#ffab85'
  $('summary54').replaceChildren()
  for(const [key,value] of [['Light in',book.sun],['Heat out',book.heat],['Stored',book.stock]]){
   const cell=document.createElement('span'),n=document.createElement('b')
   n.textContent=whole(value);cell.append(key,n);$('summary54').append(cell)
  }
  $('accounts54').replaceChildren()
  for(const [key,value] of [['Opening energy',book.opening],['+ Light captured',book.sun],['+ Arrivals',book.imports],
   ['− Departures',book.exports],['− Heat',book.heat],['Expected',book.expected],['Counted',book.stock],['Difference',book.error]]){
   const tr=$('accounts54').insertRow()
   tr.insertCell().textContent=key
   tr.insertCell().textContent=key==='Difference'?value.toExponential(2):value.toLocaleString('en-US',{maximumFractionDigits:2})
  }
  $('recycled54').textContent='Since day zero, '+whole(book.carcasses)+' energy returned as remains, '+whole(book.waste)+
   ' as waste and '+whole(book.expired)+' as uneaten food. Algae funded '+whole(book.spawned)+' new drifting particles.'+
   (live?' The basin recorded '+whole(b.digestion.absorbed)+' net energy absorbed from meals and '+whole(b.births-book.initial)+' births.':'')+
   (book.nursery?' Juvenile hunters ate '+whole(book.plankton)+' plankton meals.':'')+
   (book.flexible?' Hungry hunters swallowed '+whole(book.incidental)+' particles on contact.':'')
 }
 function select(){
  if(trials){
   const diet=$('diet54').value,{data,stats:s}=trials[diet]
   rows=data
   for(const button of $('scores54').querySelectorAll('button'))button.setAttribute('aria-pressed',button.value===diet)
   const r=rows[archived()?+$('source54').value:0]
   const count=r.history.at(-1)
   const births=r.basins.reduce((n,b)=>n+b.deaths,0)+count[0]+count[1]-108
   const feeding=r.feeding?.at(-1)
   const atEnd=rows.filter(row=>row.history.at(-1)[1]>0).length
   const returned=rows.filter(row=>!row.min[1]&&row.history.at(-1)[1]>0).length
   $('answer54').textContent=({fry:'With plankton first',hunt:'With prey alone',cycle:'With contact feeding',larger:'With larger prey meals'})[diet]+
    ', '+atEnd+' of 12 seas had hunters on day 100. '+returned+' of those had already lost all hunters at least once. A newborn can switch roles and bring them back.'
   $('comparison54').textContent=r.seed+' had '+whole(births)+' births over 100 days.'+
    (r.stats?' Juvenile hunters ate '+whole(r.stats.plankton)+' plankton meals and adults made '+whole(r.stats.captures)+' captures.':'')+
    (feeding?' Across both roles, swimmers absorbed '+whole(feeding.absorbed)+' net energy from meals. Hunters made '+
     whole(feeding.captures)+' captures and swallowed '+whole(feeding.incidental)+' other meals.':'')
   $('precision54').textContent='The Long lives baseline was '+whole(s.baseline)+' ticks. Largest energy discrepancy across the study was '+s.worst.toExponential(2)+
    ' units. We required less than 0.00001, both roles continuously present in every sea and a mean median within 10% of the earlier experiment.'
  }
  ledger();twins();plot()
 }
 function install(cycle,hunt,larger,fry,draw,copepods){
  study=copepods
  draws=draw
  trials={fry:{data:fry,stats:R.assess(fry)},cycle:{data:cycle,stats:R.assess(cycle)},hunt:{data:hunt,stats:R.assess(hunt)},larger:{data:larger,stats:R.assess(larger)}}
  for(const [key,label] of [['fry','Plankton first'],['hunt','Prey only'],['cycle','Mixed diet'],['larger','Larger meals']]){
   const {stats}=trials[key],tr=$('scores54').insertRow(),button=document.createElement('button')
   button.textContent=label;button.value=key
   button.onclick=()=>{
    if(!archived())$('source54').value='0'
    $('diet54').value=key;select()
   }
   tr.insertCell().append(button)
   tr.insertCell().textContent=stats.survived+' / 12'
   tr.insertCell().textContent=whole(stats.median)
  }
  for(const [i,r] of cycle.entries())$('source54').add(new Option(r.seed,i))
  if(!p.web)$('source54').value='0'
  $('trial54').hidden=false
  select()
 }
 async function show(){
  if(strait)$('basin54').replaceChildren(...strait.basins.map(({basin},i)=>new Option(basin.name,i)))
  $('basin54').value=String(strait?.focus??0)
  $('source54').value=p.web||!rows?'live':'0'
  $('diet54').value=!p.web||p.web.nursery?'fry':p.web.larger?'larger':p.web?.flexible===false?'hunt':'cycle'
  $('how54').textContent='Setup keeps Long lives on. In a food web, tapping the water gathers food from algae only if the patch can pay. Your current school stays intact until you start a new one.'
  select()
  const focus=location.hash==='#shoal'?'silver55':location.hash==='#copepods'?'pods55':null
  if(focus)requestAnimationFrame(()=> $(focus).scrollIntoView({block:'start'}))
  if(rows||loading)return
  if(location.protocol==='file:'){
   $('load54').textContent='The hosted lab also has the 12 archived seas.'
   return
  }
  loading=true
  try{
   const data=await Promise.all(['web-results','web-hunt-results','web-larger-results','web-fry-results','hunter-draw-results','copepod-results'].map(async name=>{
    const response=await fetch(name+'.json?v=55')
    if(!response.ok)throw Error('Study unavailable')
    return response.json()
   }))
   install(...data)
   if(focus)$(focus).scrollIntoView({block:'start'})
   $('load54').textContent=''
  }catch(e){
   $('load54').textContent='Could not load the study. Reopen the food web to retry.'
   console.warn(e)
  }finally{loading=false}
 }
 function start(tab){
  $('prior53').onclick=()=>{tab('life53');$('languageLab').scrollTop=0}
  $('start54').onclick=()=>setup(!archived()&&p.web?.shoal?p.web.shoal.mode||'shoal':!archived()&&p.web?.pods?'pods':$('diet54').value)
  $('spawnSchool55').onclick=()=>setup('learn')
  $('whichSilver55').onchange=ledger
  $('spawn55').onclick=()=>setup('pods')
  function setup(diet){
   $('languageLab').close();$('reset').click()
   $('regime').value='column';$('regime').dispatchEvent(new Event('change'))
   if(archived())$('newseed').value=rows[+$('source54').value].seed
   $('system21').value='combined';$('life38').value='long';$('webRule54').value=diet
   $('withHunters').checked=true
   options38();$('webRule54').focus()
  }
  $('fish55').onchange=twins
  $('diet54').onchange=select
  $('source54').onchange=select
  $('basin54').onchange=ledger
  $('day54').oninput=plot
 }
 return {show,start}
})()
