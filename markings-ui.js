'use strict'
const MarkView=(()=>{
 const $=id=>document.getElementById(id),M=Markings
 const pct=x=>Math.round(x*100)+'%'
 const pigments=mark=>Array.from({length:5},(_,i)=>M.pigment(mark,i))
 const rgb=k=>'rgb('+M.colors[k].map(x=>Math.round(x*255)).join(',')+')'
 let fish,swapped=false
 function portrait(mark){
  const colors=pigments(mark),id='silk45-'+mark
  const dots=colors.map((k,i)=>'<circle cx="'+(116-13*i)+'" cy="'+(35+i*i*.34)+'" r="5.4" fill="'+rgb(k)+'" stroke="#104255" stroke-width="1.8"/>').join('')
  return '<svg role="img" aria-label="Spots from head to tail, '+colors.map(k=>M.names[k]).join(', ')+'" viewBox="0 0 180 86">'+
   '<defs><linearGradient id="'+id+'" x2="0" y2="1"><stop stop-color="#75eccf"/><stop offset=".4" stop-color="#388595"/><stop offset=".85" stop-color="#9fe1ca"/><stop offset="1" stop-color="#ffe6a8"/></linearGradient></defs>'+
   '<path fill="#63b8a4" d="M54 43Q22 41 10 22Q11 40 21 46L12 69Q30 55 54 49 M123 27Q93 4 64 14L75 27L57 37 M115 58Q88 84 69 60L82 47"/>'+
   '<path fill="none" stroke="#baffdf" opacity=".6" d="M46 46L16 32M46 46L18 40M46 46L17 60M93 30L75 16M102 32L84 16"/>'+
   '<path fill="url(#'+id+')" d="M39 43C75 23 126 4 161 38Q170 44 162 49C133 73 100 68 40 50Z"/>'+
   '<path d="M126 31Q117 48 129 55" fill="none" stroke="#205974" stroke-width="2"/>'+
   '<path d="M119 48Q86 50 82 68Q115 67 119 48" fill="#62ac99" stroke="#96e2c5"/>'+
   '<circle cx="143" cy="37" r="8" fill="#ffe1a1"/><circle cx="144" cy="37" r="5.8" fill="#001830"/><circle cx="146" cy="35" r="2" fill="white"/>'+dots+'</svg>'
 }
 function chart(){
  const hidden=$('blind45').checked,n=+$('checks45').value,mode=$('gate45').value
  const results=MarkTrial.compare(p,fish,n,mode,swapped,hidden)
  $('swap45').setAttribute('aria-pressed',swapped)
  $('pair45').innerHTML=results.map((r,i)=>{
   const history=!n?'No checks':hidden?'Unseen':i===Number(swapped)?'Rose sting':'False alarm'
   return '<article style="--tone:'+(r.visit?'#aaf5d3':'#ffca97')+'">Neighbor '+(i?'B':'A')+portrait(r.mark)+
    '<small>'+history+' · '+pct(r.trust)+' trust</small><strong>'+r.risk.toFixed(2)+' · '+(r.visit?'visit':'skip')+'</strong>'+
    '<div class="track45"><div style="width:'+pct(r.risk)+'"></div></div></article>'
  }).join('')
  $('caption45').textContent='Predicted pain from Ice. The white line is the 0.18 cutoff. '+(results[0].visit!==results[1].visit?
   'Changing who gave the warning changes the decision.':results[0].risk===results[1].risk?
   'Both warnings have the same weight.':'The forecasts differ but lead to the same decision.')
 }
 function live(){
  const s=p.anemones,m=fish.anemone?.context.sources
  $('mode45').value=M.modes[s?.mode]?s.mode:'faces'
  $('apply45').textContent=s?.hubs?'Apply to all basins':s?'Regroup all basins':'Plant in all basins'
  $('ratings45').replaceChildren()
  const season=s?.season?.next?'Change in '+(s.season.next-p.t)+' ticks':'Stable colors'
  $('status45').textContent=s?(s.hubs?'Gardens':'Scattered')+' · '+Anemones.modes[s.mode]+' · '+season+'.':
   'No anemones here yet. Planting adds food and risk to your sea.'
  if(!M.modes[s?.mode])return
  const half=Social.traits(fish).half
  $('status45').textContent+=' #'+fish.id+' saw '+(m?.seen??0)+' reactions and checked '+(m?.pool.n??0)+' by touch. '+(m?.known??0)+' came from familiar markings.'
  for(const row of m?.ratings??[]){
   const div=document.createElement('div')
   const colors=pigments(row.mark)
   div.innerHTML='<span role="img" aria-label="'+colors.map(k=>M.names[k]).join(', ')+'">'+
    colors.map(k=>'<i style="background:'+rgb(k)+'"></i>').join('')+'</span> '+row.hits+' of '+row.n+
    ' matched · '+pct(M.estimate(row,fish.age,half))+' trust'
   $('ratings45').append(div)
  }
 }
 function choose(){
  fish=p.cells.find(c=>c.id===+$('fish45').value)
  chart();live()
 }
 function show(){
  const list=p.cells.filter(c=>!c.hunter)
  const ok=!!(p.pursuit&&p.pain?.mode==='local'&&p.social&&list.length)
  $('ready45').hidden=!ok;$('early45').hidden=ok
  if(!ok)return
  const el=$('fish45')
  el.replaceChildren()
  for(const c of list.sort((a,b)=>Social.traits(b).attention-Social.traits(a).attention))
   el.add(new Option('Grazer #'+c.id,c.id))
  if(list.includes(selected))el.value=selected.id
  choose()
 }
 function study(data){
  const seed=$('seed45')
  seed.add(new Option('All 16 seas','all'))
  for(const v of new Set(data.map(r=>r.seed)))seed.add(new Option(v,v))
  const arms={scattered:'Scattered',record:'Gardens',pooled:'Pooled',faces:'Faces'}
  seed.onchange=()=>{
   const body=$('rows45')
   body.replaceChildren()
   for(const [arm,name] of Object.entries(arms)){
    const rows=data.filter(r=>r.arm===arm&&(seed.value==='all'||seed.value===r.seed))
    const sum=f=>rows.reduce((s,r)=>s+f(r),0),n=sum(r=>r.n)
    const tr=body.insertRow()
    for(const v of [name,sum(r=>r.known),(sum(r=>r.stings)/n).toFixed(2),
     (sum(r=>10*(r.visits-2*r.stings))/n).toFixed(2),(sum(r=>r.alive)*100/n).toFixed(1)+'%'])
     tr.insertCell().textContent=v
   }
  }
  seed.onchange()
  $('study45').hidden=false
 }
 function start(change){
  for(const [k,name] of Object.entries(M.modes))for(const id of ['mode45','gate45'])$(id).add(new Option(name,k))
  $('checks45').onchange=$('gate45').onchange=$('blind45').onchange=chart
  $('fish45').onchange=choose
  $('swap45').onclick=()=>{swapped=!swapped;chart()}
  $('setup45').onclick=()=>$('restart21').click()
  $('back44').onclick=()=>change('tide44')
  $('transfer45').onclick=()=>change('reef43')
  $('apply45').onclick=()=>{
   Anemones.enable(strait,$('mode45').value)
   Thickets.plant(strait);Turnover.cycle(strait)
   live();save();render();update()
  }
  if(location.protocol!=='file:')fetch('markings-results.json?v=45').then(r=>r.json()).then(study).catch(()=>{$('study45').hidden=true})
 }
 return {start,show}
})()
