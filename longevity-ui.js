'use strict'
const LongevityView=(()=>{
 const $=id=>document.getElementById(id),L=Longevity
 const percent=x=>(100*x).toFixed(1)+'%',f=x=>x.toFixed(1)
 const rules=['standard','long'],colors=['#ffc18d','#79edbc']
 let records,summary,series,loading=false
 function row(id,cells){
  const tr=$(id).insertRow()
  for(const entry of cells)tr.insertCell().textContent=entry
  return tr
 }
 function cohort(rows,kind){
  if(kind==='survival'){
   const deaths=Array(301).fill(0)
   for(const r of rows)for(const c of r.fish)if(c.death!=null)deaths[Math.ceil(c.death/10)]++
   const n=rows.length*93
   let remaining=n
   return deaths.map(d=>(remaining-=d)/n*100)
  }
  const grazers=kind==='grazers'
  return [grazers?93:15,...rows[0].pop.map((_,i)=>L.mean(rows,r=>r.pop[i][grazers?0:1]))]
 }
 function graph(){
  const kind=$('group53').value,survival=kind==='survival',time=+$('tick53').value
  const high=survival?100:Math.max(10,Math.ceil(Math.max(...series.flat())/10)*10)
  const x=v=>44+320*v,y=v=>170-150*v/high,at=time/3000
  const mark=survival?'%':'',value=v=>f(v)+mark
  let svg=''
  for(const q of [0,.25,.5,.75,1]){
   const v=q*high,py=y(v)
   svg+='<path d="M44 '+py+'h320" stroke="#325560" stroke-dasharray="3 4"/>'+
    '<text x="37" y="'+(py+4)+'" text-anchor="end">'+Number(v.toFixed(1))+mark+'</text>'
  }
  for(let d=0;d<=30;d+=5)svg+='<text text-anchor="middle" x="'+x(d/30)+'" y="191">'+d+'</text>'
  svg+='<path d="M'+x(at)+' 14V171" stroke="#d5f9f9" opacity=".7"/>'
  const values=[]
  for(const [i,arr] of series.entries()){
   const a=arr[Math.round(at*(arr.length-1))]
   values.push(value(a))
   const line=arr.map((v,j)=>(!j?'M':survival?'H':'L')+x(j/(arr.length-1)).toFixed(2)+(j&&survival?'V':' ')+y(v).toFixed(2)).join('')
   svg+='<path d="'+line+'" stroke="'+colors[i]+'" stroke-width="2.6" fill="none" stroke-linejoin="round"/>'+
    '<circle cx="'+x(at)+'" cy="'+y(a)+'" r="5" stroke="#041d26" stroke-width="2" fill="'+colors[i]+'"/>'
  }
  $('graph53').innerHTML=svg
  $('day53').textContent='Day '+Number((time/100).toFixed(1))
  $('at53').textContent=time.toLocaleString('en-US')+' ticks'
  $('old53').textContent=values[0];$('new53').textContent=values[1]
  $('graph53').setAttribute('aria-label',$('group53').selectedOptions[0].textContent+' on day '+time/100+
   '. Original '+values[0]+'. Long lives '+values[1]+'.')
 }
 function select(){
  const seed=$('seed53').value,kind=$('group53').value,survival=kind==='survival'
  const step=survival?10:300,t=$('tick53')
  t.step=step;t.value=Math.round(+t.value/step)*step
  series=rules.map(k=>cohort(records.filter(r=>r.mode===k&&(seed==='all'||r.seed===seed)),kind))
  const [a,b]=seed==='all'?[summary.standard,summary.long]:rules.map(k=>summary.rows.find(r=>r.seed===seed)[k])
  $('caption53').textContent=survival?
   (seed==='all'?'The average of the 24 median lifetimes':'Median lifetime')+' went from '+Math.round(a.median).toLocaleString('en-US')+
    ' to '+Math.round(b.median).toLocaleString('en-US')+' ticks. Each day lasts 100 ticks.':
   'Counts include descendants in all three basins. Each point is a three-day census'+(seed==='all'?' averaged across 24 seas.':'.')
  $('trade53').textContent='By day 30, each founding grazer averaged '+f(a.meals)+' meals under Original and '+f(b.meals)+
   ' under Long lives. The average number of offspring reaching age 180 went from '+a.adultYoung.toFixed(2)+' to '+b.adultYoung.toFixed(2)+'.'
  graph()
 }
 function founder(){
  const id=+$('one53').value
  const twins=rules.map(k=>records.find(r=>r.seed===$('oneSea53').value&&r.mode===k).fish.find(c=>c.id===id))
  $('twins53').replaceChildren()
  row('twins53',['Ticks lived',...twins.map(c=>c.death??'3,000+')])
  row('twins53',['Meals',...twins.map(c=>c.meals)])
  row('twins53',['Adult young',...twins.map(c=>c.adultYoung)])
 }
 function install(rows){
  summary=L.assess(rows);records=rows
  $('seed53').add(new Option('All 24 seas','all'))
  for(const seed of L.seeds){
   for(const key of ['seed53','oneSea53'])$(key).add(new Option(seed,seed))
  }
  for(const c of rows[0].fish)$('one53').add(new Option('Grazer #'+c.id,c.id))
  $('seed53').onchange=()=>{
   if($('seed53').value!=='all')$('oneSea53').value=$('seed53').value
   select();founder()
  }
  $('oneSea53').onchange=$('one53').onchange=founder
  $('group53').onchange=select
  $('tick53').oninput=graph
  const {life,grazers,hunters,gates,passed}=summary
  const change=(grazers-1)*100
  ;[['Median life','≥ 1.50×',life.toFixed(2)+'×'],['Late grazers','Within 20%',(change>0?'+':'')+f(change)+'%'],
    ['Hunters left','≥ 22 seas',hunters+' of 24']].forEach((cells,i)=>{
   const tr=row('tests53',cells)
   tr.cells[2].textContent=(gates[i]?'✓ ':'✕ ')+cells[2]
   tr.cells[2].style.color=colors[+gates[i]]
  })
  const finalChange=summary.long.lastGrazers/summary.standard.lastGrazers-1
  $('verdict53').textContent=(passed?'Long lives passed all three targets in this study.':'The new rules missed at least one target. Original remains the default.')+
   ' On day 30 alone, the mean grazer count went from '+f(summary.standard.lastGrazers)+' to '+f(summary.long.lastGrazers)+
   ' ('+percent(Math.abs(finalChange))+(finalChange>=0?' higher':' lower')+').'+
   (Math.abs(finalChange)>.2?' This single reading falls outside the 20% band.':'')
  select();founder()
  $('load53').hidden=true;$('curves53').hidden=false
 }
 async function show(){
  const m=strait?.lifetimes
  $('family94').hidden=!p.nursery
  if(p.nursery){
   const count=k=>strait.basins.reduce((n,b)=>n+(b.familyStats?.[k]??0),0)
   const sum=fn=>strait.basins.reduce((n,b)=>n+fn(b),0)
   const shore=k=>sum(b=>b.shore95?.[k]??0)
   const beds=sum(b=>b.shore95?.sites.length??0)
   $('web95').textContent='All basins · '+sum(b=>b.cells.length)+' grazers and hunters · '+
    sum(b=>b.web?.shoal?.fish.length??0)+' silvers · '+sum(b=>b.food.filter(f=>f.pod&&!f.pod.mysid).length)+' copepods'+(p.web?.mysids?' · '+sum(b=>b.food.filter(f=>f.pod?.mysid).length)+' mysids':'')
   $('cover95').textContent=beds?beds+' planted beds · '+shore('covered')+' of '+shore('fryTicks')+
    ' young grazer strokes in cover · '+shore('meals')+' meals there · '+shore('caught')+' young grazers caught there':
    'This sea has no planted nursery shores. Start a new sea to add them.'
   $('actions94').textContent='Across all basins · '+count('follow')+' strokes following a parent · '+count('cover')+' toward kelp · '+count('charge')+' challenging a hunter.'
   $('learning94').textContent=count('contact')+' hunters driven back · '+count('updates')+' updates to private weights. Counts show intentions before reflexes. The same hunter can be driven back more than once.'
  }
  $('losses93').hidden=!p.nursery
  if(p.nursery){
   for(const key of ['energy','hunted','age']){
    $(key+'93').textContent=strait.basins.reduce((n,b)=>n+(b.nursery.deaths?.[key]??0),0)
   }
   $('deathNote93').textContent='All basins · Founders and descendants since tracking began. Energy losses include the cost of movement, breathing, brain activity and reproduction. Age limit '+(p.nursery.lifespan??changing.lifespan).toLocaleString('en-US')+' ticks.'
  }
  $('school53').hidden=!m
  if(m){
   $('alive53').textContent=m.alive+' / '+m.n
   $('age53').textContent=m.median==null?'Pending':m.median+' ticks'
   $('offspring53').textContent=m.adultYoung
   $('where53').textContent='Day '+Math.floor(p.t/100)+' · Across all basins. The median appears when half the founding grazers have died. Adult young count their direct offspring that survived to age 180.'
  }
  const status=Nursery.names[p.nursery?.mode]??'Original rules'
  $('now53').textContent='Current sea · '+status+'. A different life history starts with a new sea. Your current school stays intact until you choose Start pond.'
  if(records||loading)return
  if(location.protocol==='file:'){
   $('load53').textContent='Open the hosted lab to explore the 24 paired survival curves.'
   return
  }
  loading=true
  try{
   const r=await fetch('longevity-results.json?v=53')
   if(!r.ok)throw Error('Could not fetch lifetime data')
   install(await r.json())
  }catch(error){
   $('load53').textContent='The study records could not load. Reopen Lifetimes to retry.'
   console.warn(error)
  }finally{loading=false}
 }
 function start(tab){
  $('prior52').onclick=()=>{tab('safe52');$('languageLab').scrollTop=0}
  $('new95').onclick=()=>{
   setup(null,true)
   $('size65').value='5';$('founders').value='deep';$('withHunters').checked=true
   $('webRule54').value='learn';$('land70').checked=$('shores95').checked=true
   $('starter93').checked=false
   options38()
  }
  $('start93').onclick=()=>setup(null,true)
  $('start53').onclick=()=>setup()
  $('trySeed53').onclick=()=>setup($('oneSea53').value)
  function setup(seed,coast=false){
   $('languageLab').close();$('reset').click()
   if(seed)$('newseed').value=seed
   $('regime').value='column';$('regime').dispatchEvent(new Event('change'))
   $('system21').value='combined';$('life38').value=coast?'hunters':'long'
   if(coast){
    $('nestRule56').value='free';$('ground39').value='living'
   }else $('webRule54').value='draw'
   options38()
   $('life38').focus()
  }
 }
 return {show,start}
})()
