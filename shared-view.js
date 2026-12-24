'use strict'

// Offline comparisons only. The live inspector below still reads the
// selected animal's 512-cell food circuit.
const SharedView=(()=>{
 const $=id=>document.getElementById(id)
 const arms={native:'Current brain',bias:'Personal bias',linear:'Linear',stock512:'512 original',rich512:'512 rich',rich2048:'2,048 rich',fixed26:'2,048 · 26 active'}
 const tasks=['Danger','Skin pain','Gill effort','Pressure','Meal after call','Danger after call','Caller reward']
 let records,holdout,loading=false
 function trust(k){
  const table=$('trustRows50'),avg=f=>holdout.reduce((n,r)=>n+f(r),0)/holdout.length
  const mix=avg(r=>r.heads[k].mix/r.heads[k].n)
  const rules={native:'Current brain',bias:'Personal bias',stock512:'Full correction',quarter:'Fixed 25%',adaptive:'Learned weight'}
  if(k===5)rules.shared='Learned + transfer'
  $('trustTask50').textContent=tasks[k]+' · Learned weight averaged '+(100*mix).toFixed(1)+'%.'
  $('rankTitle50').hidden=k!==0
  $('ranking50').textContent=k===0?'Rank measures how often the fish gave a higher warning before a new threat than before a quiet interval. Both intervals began without an alarm. Ties count half. Higher is better.':
   k===5?'Transfer mixes in 25% of the short danger correction before learning a weight for the blend.':'Lower error is better.'
  table.replaceChildren()
  for(const [key,label] of Object.entries(rules)){
   const tr=table.insertRow()
   tr.insertCell().textContent=label
   tr.insertCell().textContent=avg(r=>r.heads[k].loss[key]/r.heads[k].n).toFixed(6)
   if(k===0)tr.insertCell().textContent=(100*avg(r=>r.discrimination.wins[key]/r.discrimination.n)).toFixed(1)+'%'
  }
 }
 function draw(){
  const k=+$('task50').value,which=$('water50').value
  const rows=records.filter(r=>which==='all'||which===r.seed)
  const sum=f=>rows.reduce((s,r)=>s+f(r),0)
  const error=(a,key)=>sum(r=>(key?r.arms[a][key]:r.arms[a].loss[k])/r.n[k])/rows.length
  const values=Object.keys(arms).map(a=>error(a)),max=Math.max(...values)
  const count=sum(r=>r.n[k]),name=k===0?'within eight ticks':k<4?'eight ticks later':'over the next 24 ticks'
  $('target50').textContent=count.toLocaleString('en-US')+' completed forecasts · '+name+'. Mean squared error, averaged by sea. Shorter bars mean smaller errors.'
  const graph=$('errors50')
  graph.replaceChildren()
  for(const [arm,label] of Object.entries(arms)){
   const v=error(arm),row=document.createElement('div')
   row.innerHTML='<span>'+label+'</span><div><b style="width:'+100*v/max+'%"></b></div><span>'+v.toFixed(6)+'</span>'
   if(v===Math.min(...values))row.className='lowest50'
   graph.append(row)
  }
  const better=a=>sum(r=>+(r.arms.rich2048.loss[k]<r.arms[a].loss[k]))
  $('compare50').textContent='With richer inputs, 2,048 cells beat 512 on '+better('rich512')+' of '+rows.length+
   ' seas and beat the current brain on '+better('native')+' of '+rows.length+'. Both widths activate about 5% of their cells.'
  trust(k)
  $('transfer50').hidden=k!==5
  if(k!==5)return
  const table=$('borrow50')
  table.replaceChildren()
  for(const arm of ['rich512','rich2048']){
   const tr=table.insertRow()
   tr.insertCell().textContent=arm==='rich512'?'512':'2,048'
   for(const key of [null,'shrunk','borrowed'])tr.insertCell().textContent=error(arm,key).toFixed(6)
  }
  const wins=sum(r=>+(r.arms.rich512.borrowed<r.arms.rich512.shrunk))
  $('effect50').textContent='With 512 rich cells, borrowing beat the 75% control on '+wins+' of '+rows.length+' seas.'
 }
 async function load(){
  if(loading||records||location.protocol==='file:')return
  loading=true
  $('loading50').textContent='Reading the six seas…'
  try{
   const read=async (file,study='shared-sparse')=>{
    const response=await fetch('experiments/'+study+'/'+file+'.json?v=50')
    if(!response.ok)throw Error('Missing scores')
    return response.json()
   }
   const [data,cost,fresh]=await Promise.all([read('scores'),read('costs'),read('scores','trust-sparse')])
   holdout=fresh
   const menu=$('water50')
   menu.add(new Option('All six seas','all'))
   for(const r of data)menu.add(new Option(r.seed,r.seed))
   for(const r of cost){
    const tr=$('cost50').insertRow()
    for(const v of [r.units.toLocaleString('en-US'),r.winners,r.us.toFixed(2),r.bytes/1024])tr.insertCell().textContent=v
   }
   records=data
   draw()
   $('results50').hidden=false;$('loading50').hidden=true
  }catch{
   $('loading50').textContent='Could not load the study. Close and reopen this panel to retry.'
  }finally{loading=false}
 }
 function open(){
  $('shared50').open=true
  $('shared50').scrollIntoView({block:'start'})
  load()
 }
 function start(tab){
  tasks.forEach((t,i)=>$('task50').add(new Option(t,i)))
  $('task50').value='5'
  $('task50').onchange=$('water50').onchange=draw
  $('shared50').ontoggle=()=>{if($('shared50').open)load()}
  $('wide50').onclick=()=>{tab('fly33');open()}
 }
 return {start,open}
})()
if(typeof module!=='undefined')module.exports=SharedView
