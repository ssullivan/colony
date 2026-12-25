'use strict'

const HuntView=(()=>{
 const $=id=>document.getElementById(id)
 let pool=[],fish=[]
 const signed=x=>(x>0?'+':'')+x.toFixed(2)
 function track(r){
  const points=path=>path.map(o=>[22+4.7*o.x,95+4.7*o.y])
  const trail=(path,color,prey)=>{
   const pts=points(path),[x,y]=pts.at(-1)
   const prev=pts.at(-2)||pts[0],angle=Math.atan2(y-prev[1],x-prev[0])*180/Math.PI
   return '<g fill="'+color+'"><polyline fill="none" stroke="'+color+'" stroke-width="2" points="'+pts.join(' ')+'"/>'+
    pts.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="2.8"/>').join('')+
    '<g transform="translate('+x+' '+y+') rotate('+angle+') scale('+(prey?.72:1)+')">'+
    '<path d="M12 0Q4 -8 -7 -2L-13 -6L-12 0L-13 6L-7 2Q4 8 12 0"/><circle fill="#072830" cx="6" r="1.5"/></g></g>'
  }
  const last=r.samples.at(-1),line=points([last,last.prey]).join(' ')
  return '<svg viewBox="0 0 196 190" aria-hidden="true">'+
   '<polyline fill="none" stroke="#a9d5db" stroke-dasharray="3 4" points="'+line+'"/>'+
   trail(r.samples.map(o=>o.prey),'#fff',true)+trail(r.samples,'currentColor',false)+'</svg>'
 }
 function display(r,title){
  const a=r.samples[0]
  return '<section><b>'+title+'</b>'+track(r)+'<strong>'+Hunt.names[r.kind]+'</strong>'+
   '<span>Turn '+signed(a.turn)+'</span><span>Gap '+r.gap.toFixed(2)+'</span><b>'+(r.hit?'Contact':r.event?.outcome==='held'?'Waited':'Miss')+'</b></section>'
 }
 function renderTrial(){
  const c=fish[+$('hunter90').value],part=$('part90').value
  const r=HuntingRange.twins(c,+$('side90').value,+$('speed90').value,+$('lessons90').value,part,$('baseline91').value)
  $('training90').textContent='Practice · '+r.events.map(e=>Hunt.names[e.kind]+' / '+e.outcome).join('   ·   ')
  $('swim90').innerHTML=display(r.frozen,'Untrained')+display(r.learned,'Practised')+
   display(r.transfer,{both:'Both',value:'Tactics',aim:'Aim'}[part])
  const delta=r.learned.gap-r.frozen.gap
  $('result90').textContent=(Math.abs(delta)<.005?'Both reached the same gap.':
   'Practice brought the hunter '+Math.abs(delta).toFixed(2)+' units '+(delta<0?'closer.':'farther away.'))+
   ' The first turn changed by '+signed(r.learned.samples[0].turn-r.frozen.samples[0].turn)+'. Positive turns go right.'
  const m=c.hunt90
  const probe=m&&HuntingRange.run(c,m.w,r.course,'fixed',291)
  $('live90').textContent=!m?'No active Combined hunters. The copies use an example body.':
   'Hunter #'+c.id+' has made '+m.updates+' tactic updates and '+m.aims+' aim updates.'+
   ' With its own weights on this test it would choose '+Hunt.names[probe.kind]+' and turn '+signed(probe.samples[0].turn)+'.'+
   (m.pending?' It has an unfinished attempt.':'')+' Freezing applies to all basins and cancels unfinished attempts. Existing weights stay intact.'
  const freeze=$('freeze90')
  freeze.hidden=!m
  freeze.textContent=p.hunt90?.mode==='fixed'?'Resume hunter learning':'Freeze hunting weights'
  const sum=key=>pool.reduce((n,q)=>n+q.hunt90.counts[key],0)
  $('count90').textContent=sum('launched')+' bursts · '+sum('missed')+' visible misses · '+sum('lost')+' lost tracks · '+
   sum('defended')+' defended · '+sum('landed')+' caught · '+sum('empty')+' empty waits. Recent events clear on reload.'
  const rows=pool.flatMap(q=>Hunt.events(q).map(e=>({...e,basin:q.basin.name}))).sort((a,b)=>b.t-a.t).slice(0,16)
  $('log90').replaceChildren(...rows.map(e=>{
   const row=document.createElement('div')
   row.textContent='T'+e.t+' · '+e.basin+' #'+e.id+' · '+Hunt.names[e.kind]+' / '+e.outcome+
    (e.payoff==null?' · skipped':' · reward '+signed(e.payoff))
   return row
  }))
  if(!rows.length)$('log90').textContent='No recent attempts. Let the sea run while young fish grow.'
 }
 function show(){
  pool=(strait?.basins||[]).filter(q=>q.hunt90&&q.predation)
  const menu=$('hunter90')
  menu.replaceChildren()
  fish=[]
  for(const q of pool)for(const c of q.cells)if(c.hunter&&c.hunt90){
   menu.add(new Option(q.basin.name+' · '+Arms.names[c.arms.style]+' #'+c.id,fish.length))
   fish.push(c)
  }
  if(!fish.length){
   fish.push({id:1,arms:{style:0,power:.6},g:[.6,.5,.5],diving:[0,0,0,.5]})
   menu.add(new Option('Example pursuer',0))
  }
  const index=fish.indexOf(selected)
  menu.selectedIndex=index<0?Math.max(0,fish.findIndex(c=>p.cells.includes(c))):index
  renderTrial()
 }
 function start(){
  for(const id of ['hunter90','side90','speed90','lessons90','part90','baseline91'])$(id).onchange=renderTrial
  $('freeze90').onclick=()=>{
   Hunt.enable(strait,p.hunt90.mode==='fixed'?'learn':'fixed')
   save();renderTrial()
  }
 }
 return {start,show}
})()
