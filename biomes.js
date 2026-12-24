'use strict'

let watchedRegion=0
function setupBiomes(){
 regions.sites.forEach(([name,,,color],i)=>{
  const button=document.createElement('button')
  button.innerHTML='<b><i style="background:'+color+'"></i>'+(i+1)+' · '+name+'</b><span></span><div><div></div></div>'
  button.onclick=()=>{watchedRegion=i;showBiomes(p);render()}
  $('regions').append(button)
 })
}

function showBiomes(pool){
 const active=!!pool.regions
 $('worldName').textContent=active?'Regional ecology':'The changing world'
 $('regional').hidden=!active
 for(const id of ['context','routes'])$(id).parentElement.hidden=!active
 if(!active)return
 pool.regions.forEach((r,i)=>{
  const button=$('regions').children[i]
  button.setAttribute('aria-pressed',i===watchedRegion)
  const warning=r.at-pool.t<=regions.warning
  button.querySelector('span').textContent=(r.until?'Resting '+((r.until-pool.t)/100).toFixed(1)+'d':r.stock+' / 20')+(warning?' · Pulse':'')
  button.querySelector('div div').style.width=percent(r.stock/regions.capacity)
 })
 const i=watchedRegion,r=pool.regions[i]
 $('chemistry').textContent=regions.sites[i][0]+' · '+regions.states[r.state]
 $('cue').textContent=pool.relearning?'Target values · Food changes gradually':pool.plumes?'Forecast hidden from swimmers':regions.cueName(r.signal)
 $('localFood').innerHTML=changing.foods.map((name,k)=>{
  const value=regions.nutrition(pool,i,k)
  return '<span class="food'+k+'">'+['●','◆','○'][k]+' '+name+' '+(value>0?'+':'')+value+'</span>'
 }).join('')
}

function showKnowledge(c,action){
 $('knowledge').hidden=!p.regions
 if(!p.regions)return
 const i=regions.zone(c)
 const strategy=c.strategy||regions.founder
 if(p.digestion){
  const taste=changing.foods.map((name,k)=>name+' '+Digestion.estimate(p,c,k).toFixed(2))
  $('knowledge').textContent='Fullness '+percent(c.gut.full)+' · Nausea '+percent(c.gut.nausea)+' · '+taste.join(' / ')
  return
 }
 const estimate=changing.foods.map((name,k)=>name+' '+Math.round(22+16*regions.estimate(p,c,k)))
 $('knowledge').textContent=regions.sites[i][0]+' · '+regions.cueName(p.regions[i].signal)+
  (p.predation&&c.hunter?' · Hunting':(p.reinforce?' · Estimates in energy units — '+estimate.join(' / '):' · Reward off'))+
  ' · Cue trust '+percent(strategy.trust)+' · Return after '+strategy.delay+' ticks'+
  (action.route?.kind==='relief'?' · Seeking easier breathing':action.targets?.[0]?.route?' · Revisiting a meal':'')
}

function paintBiomes(pool){
 ctx.save()
 regions.sites.forEach(([,x,y,color],i)=>{
  const r=pool.regions[i],left=i%3*320,top=i<3?0:360
  const glow=ctx.createRadialGradient(x,y,0,x,y,215)
  glow.addColorStop(0,color+(r.stock?'33':'12'));glow.addColorStop(1,color+'05')
  ctx.fillStyle=glow;ctx.fillRect(left,top,320,360)
  ctx.strokeStyle='#cdffed35';ctx.lineWidth=1;ctx.setLineDash([3,7])
  ctx.strokeRect(left,top,320,360);ctx.setLineDash([])
  ctx.strokeStyle=color+'50';ctx.lineWidth=3
  ctx.beginPath();ctx.arc(x,y,62,0,TAU);ctx.stroke()
  if(r.stock){
   ctx.strokeStyle=color;ctx.lineWidth=3
   ctx.beginPath();ctx.arc(x,y,62,-Math.PI/2,-Math.PI/2+TAU*r.stock/regions.capacity);ctx.stroke()
  }
  if(i===watchedRegion){
   ctx.strokeStyle='#f6ffe3bb';ctx.lineWidth=1.5;ctx.setLineDash([3,6])
   ctx.beginPath();ctx.arc(x,y,69,0,TAU);ctx.stroke();ctx.setLineDash([])
  }
  if(r.at-pool.t<=regions.warning){
   const q=pool.t%34/34
   ctx.globalAlpha=1-q;ctx.strokeStyle='#eaffbf';ctx.lineWidth=3
   ctx.beginPath();ctx.arc(x,y,66+42*q,0,TAU);ctx.stroke();ctx.globalAlpha=1
  }
  ctx.fillStyle='#062324ee'
  ctx.beginPath();ctx.arc(x,y-65,13,0,TAU);ctx.fill()
  ctx.fillStyle=color;ctx.textAlign='center';ctx.font='bold 16px monospace'
  ctx.fillText(i+1,x,y-60)
 })
 ctx.restore()
}
