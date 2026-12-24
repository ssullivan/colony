'use strict'
const WebView=(()=>{
 const $=id=>document.getElementById(id),F=FoodWeb,R=WebReport
 const whole=v=>Math.round(v).toLocaleString('en-US')
 const basins=['Sunlit Reef','Shaded Sound','Amber Reach']
 let rows,trials,loading=false
 const archived=()=>$('source54').value!=='live'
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
 function ledger(){
  const idx=+$('basin54').value,live=!archived(),b=strait?.basins[idx]
  const book=live?(b?.web?{...b.web,...F.audit(b)}:null):rows[+$('source54').value].basins[idx]
  const a=book?.pools,values=a?[a.algae+a.plants,a.food,a.fish,a.debris+a.buried]:null
  for(const [i,id] of ['producer54','food54','fishEnergy54','remains54'].entries())$(id).textContent=values?whole(values[i]):'—'
  $('books54').hidden=!book
  $('dietPanel54').hidden=live
  const name=live?(p.web?.larger?'Larger meals':p.web?.flexible?'Mixed diet':'Prey only'):rows[+$('source54').value].seed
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
   $('answer54').textContent=({hunt:'With prey alone',cycle:'With contact feeding',larger:'With larger prey meals'})[diet]+
    ', '+atEnd+' of 12 seas had hunters on day 100. '+returned+' of those had already lost all hunters at least once. A newborn can switch roles and bring them back.'
   $('comparison54').textContent=r.seed+' had '+whole(births)+' births over 100 days.'+
    (feeding?' Across both roles, swimmers absorbed '+whole(feeding.absorbed)+' net energy from meals. Hunters made '+
     whole(feeding.captures)+' captures and swallowed '+whole(feeding.incidental)+' other meals.':'')
   $('precision54').textContent='The Long lives baseline was '+whole(s.baseline)+' ticks. Largest energy discrepancy across the study was '+s.worst.toExponential(2)+
    ' units. We required less than 0.00001, both roles continuously present in every sea and a mean median within 10% of the earlier experiment.'
  }
  ledger();plot()
 }
 function install(cycle,hunt,larger){
  trials={cycle:{data:cycle,stats:R.assess(cycle)},hunt:{data:hunt,stats:R.assess(hunt)},larger:{data:larger,stats:R.assess(larger)}}
  for(const [key,label] of [['hunt','Prey only'],['cycle','Mixed diet'],['larger','Larger meals']]){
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
  $('basin54').value=String(strait?.focus??0)
  $('source54').value=p.web||!rows?'live':'0'
  $('diet54').value=p.web?.larger?'larger':p.web?.flexible===false?'hunt':'cycle'
  $('how54').textContent='Setup keeps Long lives on. In a food web, tapping the water gathers food from algae only if the patch can pay. Your current school stays intact until you start a new one.'
  select()
  if(rows||loading)return
  if(location.protocol==='file:'){
   $('load54').textContent='The hosted lab also has the 12 archived seas.'
   return
  }
  loading=true
  try{
   const data=await Promise.all(['web-results','web-hunt-results','web-larger-results'].map(async name=>{
    const response=await fetch(name+'.json?v=54')
    if(!response.ok)throw Error('Study unavailable')
    return response.json()
   }))
   install(...data)
   $('load54').textContent=''
  }catch(e){
   $('load54').textContent='Could not load the study. Reopen the food web to retry.'
   console.warn(e)
  }finally{loading=false}
 }
 function start(tab){
  $('prior53').onclick=()=>{tab('life53');$('languageLab').scrollTop=0}
  $('start54').onclick=()=>{
   $('languageLab').close();$('reset').click()
   $('regime').value='column';$('regime').dispatchEvent(new Event('change'))
   if(archived())$('newseed').value=rows[+$('source54').value].seed
   $('system21').value='combined';$('life38').value='long';$('webRule54').value=$('diet54').value
   options38();$('webRule54').focus()
  }
  $('diet54').onchange=select
  $('source54').onchange=select
  $('basin54').onchange=ledger
  $('day54').oninput=plot
 }
 return {show,start}
})()
