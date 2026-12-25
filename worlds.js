'use strict'

function setupWorlds(){
 const dialog=$('worlds'),start=$('runWorlds'),status=$('worldStatus')
 const profiles=Object.keys(changing.profiles)
 const rows=profiles.map(id=>{
  const row=document.createElement('div')
  row.className='worldRow'
  row.innerHTML='<div><b>'+changing.profiles[id]+'</b><small></small></div><div class="ratio"><div></div></div>'+
   '<span></span>'.repeat(5)
  $('worldRows').append(row)
  return row
 })
 function paint(i,r,day,groups){
  const row=rows[i],total=groups[0].n+groups[1].n
  row.querySelector('small').textContent='Run '+(r+1)+' · Day '+day
  const bar=row.querySelector('.ratio')
  bar.style.opacity=total?1:0
  bar.firstChild.style.width=percent(groups[1].n/(total||1))
  const stats=[g=>g.n,g=>g.births,g=>g.founders,g=>g.ticks?Math.round(g.intake*100/g.ticks):'–',g=>g.n?Math.round(g.links/g.n):'–']
  row.querySelectorAll('span').forEach((el,j)=>{
   el.innerHTML=stats[j](groups[0])+' / <b>'+stats[j](groups[1])+'</b>'
  })
 }
 let jobs=[],timer,active=false
 function stop(message){
  if(!active)return
  active=false
  clearTimeout(timer)
  for(const job of jobs)job.terminate()
  jobs=[]
  start.textContent='Run comparison'
  status.textContent=message
  for(const input of dialog.querySelectorAll('select,input'))input.disabled=false
 }
 function run(){
  if(active)return stop('Stopped · partial results')
  const adapt=$('trialAdapt').checked
  const variants=$('trialVariants').checked
  const seed=$('trialSeed').value.trim()||p.seed
  const days=+$('trialDays').value,cost=+$('trialCost').value,count=+$('trialCount').value
  active=true
  for(const input of dialog.querySelectorAll('select,input'))input.disabled=true
  start.textContent='Stop'
  const totals=profiles.map(()=>[0,0])
  let repeat=0
  function batch(local){
   let done=0
   status.textContent='Running '+(repeat+1)+' of '+count+(local?' · local mode':'')
   function receive(i,{day,groups}){
    paint(i,repeat,day,groups)
    if(day!==days)return
    groups.forEach((g,j)=>totals[i][j]+=g.n)
    if(++done<profiles.length)return
    for(const job of jobs)job.terminate()
    jobs=[]
    if(++repeat<count)return batch(local)
    const shares=totals.map(([a,b],i)=>changing.profiles[profiles[i]]+' '+(a+b?percent(b/(a+b)):'extinct'))
    stop('Pooled deep share · '+shares.join(' · '))
   }
   if(local){
    // file:// pages cannot load a worker in some browsers. Yield between
    // slices so the same ponds can run offline and remain interruptible.
    let i=0
    const pools=[]
    function slice(){
     const pool=pools[i]??=Ecosystems.create(seed,profiles[i],cost,repeat,variants,adapt)
     const end=(pool.elapsed||0)+5
     const groups=Ecosystems.advance(pool,end)
     pool.elapsed=end
     if(end%100===0){
      receive(i,{day:end/100,groups})
      if(end===days*100&&i===profiles.length-1)return
     }
     i=(i+1)%profiles.length
     timer=setTimeout(slice,0)
    }
    timer=setTimeout(slice,0)
    return
   }
   profiles.forEach((regime,i)=>{
    const worker=new Worker('ecosystem-worker.js?v=70&width=960')
    jobs.push(worker)
    worker.onmessage=e=>{if(jobs[i]===worker)receive(i,e.data)}
    worker.onerror=()=>stop('Worker failed · reload and try again')
    worker.postMessage({seed,regime,cost,repeat,days,variants,adapt})
   })
  }
  for(const row of rows){
   row.querySelector('small').textContent='Starting…'
   row.querySelector('.ratio').style.opacity=0
   for(const el of row.querySelectorAll('span'))el.textContent='–'
  }
  batch(location.protocol==='file:'||!window.Worker)
 }
 $('openWorlds').onclick=()=>{
  if(!$('trialSeed').value)$('trialSeed').value=p.seed
  dialog.showModal()
 }
 start.onclick=run
 dialog.onclose=()=>stop('Stopped · partial results')
}
