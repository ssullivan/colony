'use strict'

const SkepticView=(()=>{
 const $=id=>document.getElementById(id),S=Skepticism,L=SkepticTrial
 const colors=['#ffb099','#c1afff','#83f5d2','#ffda7b']
 const pct=n=>(100*n).toFixed(1)+'%'
 const descriptions={
  shift:'The cue arrives 265 ticks before food instead of 120. Blooms stay 400 ticks apart.',
  steady:'The cue stays 120 ticks ahead. Blooms continue every 400 ticks throughout.',
  rhythm:'Blooms move from 400 to 512 ticks apart. The cue stays 120 ticks ahead.',
  both:'Blooms move from 400 to 512 ticks apart and the cue moves from 120 to 265 ticks ahead.'
 }
 const habitat={
  steady:'The cue stays 120 ticks ahead of food. Blooms repeat every 400 ticks.',
  shift:'The violet cue alternates between 120 and 265 ticks before food every six cycles. Blooms stay 400 ticks apart.',
  regular:'Regular blooms repeat every 400 ticks without any violet cue.'
 }
 function inheritance(p,c){
  const visible=!!p.founderTraits&&!!c?.g.skeptic
  $('inherited').hidden=!visible
  if(!visible)return
  $('heritage').textContent=p.reasoning==='redraw'?'Control · redrawn at birth':'Inherited trust'
  $('generation').textContent='Generation '+c.gen+' · '+(p.serial-36)+' births'
  const avg=S.mean(p.cells)
  const show=(g,i)=>{
   const t=S.traits(g)
   return [t.threshold.toFixed(2),pct(t.retained),(Math.log(.5)/Math.log(t.decay)).toFixed(1)][i]
  }
  $('genes20').innerHTML=['Reset threshold','Evidence retained','Error half-life'].map((label,i)=>{
   const y=g=>54-g[i]*48,first=y(p.founderTraits)
   const points=p.history.map((r,j)=>[j*2,y(r.traits)].join(',')).join(' ')
   return '<div><div class="row"><span>'+label+'</span><b style="color:'+colors[i]+'">'+show(c.g.skeptic,i)+'</b></div>'+
    '<svg viewBox="0 0 320 60" preserveAspectRatio="none" role="img" aria-label="'+label+' across the population">'+
    '<path d="M0 '+first+'H320" stroke="#92a8ac" stroke-dasharray="4 4"/>'+
    '<polyline fill="none" stroke="'+colors[i]+'" stroke-width="2.5" points="'+points+'"/></svg>'+
    'Mean gene · '+show(p.founderTraits,i)+' → '+show(avg,i)+'</div>'
  }).join('')
 }
 function inspect(c,p){
  const w=p.calendar,s=c?.mind.reason
  $('dreamHabitat').textContent=habitat[w.law]||seasonText
  $('subtitle').textContent=w.law==='shift'?'The violet cue changes every six cycles. Can a swimmer tell when to ignore it?':
   'Which prediction will a swimmer trust when its world changes?'
  $('tryBrain').disabled=!job&&!c
  $('reasoning').hidden=!s
  if(!s)return
  inheritance(p,c)
  $('reasonWorld').textContent='Swimmer #'+c.id+'  /  Cycle '+(1+w.cycle)
  $('reasonState').textContent=['shift','steady'].includes(w.law)?'Cue leads by '+w.lead+' ticks · observer only':
   w.law==='regular'?'Regular blooms':'Changing seasons'
  $('reasonTitle').textContent=s.mode==='fixed'?'Equal trust':s.period===null?'Learning the pattern':
   s.last&&c.age-s.last<=120?'Reconsidering the evidence':'Which forecast does it trust?'
  $('reasonForecast').textContent=c.asleep?'Resting':pct(c.mind.forecast)+' chance of safe food in 120 ticks'
  const mix=S.weights(s)
  const detail=['Brain'+(c.mind.cal?' + cue memory':''),s.delay===null?'Waiting for a pair':s.delay+' ticks observed',
   s.period===null?'Waiting for two blooms':s.period+' ticks apart']
  $('explanations').innerHTML=mix.map((v,i)=>'<div><div class="row"><b>'+S.labels[i]+'</b><span>'+detail[i]+'</span><b>'+
   pct(v)+'</b></div><div class="track"><div style="background:'+colors[i]+';width:'+pct(v)+'"></div></div></div>').join('')
  $('resets').textContent=s.changes+' resets'
  $('records').textContent=s.seen+' scored'
  const g=$('surprise').getContext('2d'),a=s.history
  g.clearRect(0,0,1120,166)
  g.fillStyle='#244459';g.fillRect(0,82,1120,2)
  g.beginPath()
  for(const [i,e] of a.entries()){
   const x=(100-a.length+i)*11.2
   if(e.label){g.fillStyle='#ffd07672';g.fillRect(x,0,11.3,166)}
   if(e.age===s.last){g.fillStyle=colors[0];g.fillRect(x,0,5,166)}
   const y=154-e.value*142
   if(!i||e.age!==a[i-1].age+8)g.moveTo(x+5,y)
   else g.lineTo(x+5,y)
   g.fillStyle=colors[2];g.fillRect(x+3,y-2,4,4)
  }
  g.strokeStyle=colors[2];g.lineWidth=4;g.stroke()
 }
 let published,trial,job,seasonText
 function render(){
  const world=$('challenge').value,key=$('score20').value
  const loss=key==='loss'
  $('condition').textContent=descriptions[world]
  $('published').hidden=!trial||!published
  $('result20').hidden=true
  if(!published&&!trial){
   $('cohort20').textContent='Test a selected genome or open the hosted lab for published scores.'
   return
  }
  const count=trial?1:published.size*published.runs.length
  $('cohort20').textContent=trial?'Fresh copies of swimmer #'+trial.id+' · '+trial.type:count+' founders · six seeds · all architectures'
  const metric=rows=>{
   const r=L.add(rows)
   return r[key]/(loss?r.n:key==='visits'?r.safe:key==='idle'?r.dry:count*rows.length)
  }
  const fmt=v=>loss?v.toFixed(4):pct(v)
  const modes=trial?.[world].selected?[...L.modes,'selected']:L.modes
  const names=[...L.names,'Selected traits']
  const sets=modes.map(mode=>trial?trial[world][mode]:L.summary(published.runs.map(r=>r[world][mode])))
  const data=sets.map(rows=>rows.map(r=>metric([r])))
  const max=loss?Math.max(.01,Math.ceil(100*Math.max(...data.flat()))/100):1
  const x=i=>22+40*i,y=v=>154-135*v/max
  let chart='<svg viewBox="0 0 724 161" preserveAspectRatio="none" role="img" aria-label="Scores across eighteen cycles. Averages follow in the table.">'+
   '<rect x="242" width="240" height="161" fill="#9580f61c"/><path d="M242 0V161 M482 0V161 M0 86H724" stroke="#67969b66" stroke-dasharray="4 5"/>'
  $('scores20').innerHTML=sets.map((rows,j)=>{
   const line=data[j].map((v,i)=>x(i)+','+y(v)).join(' ')
   chart+='<polyline fill="none" stroke="'+colors[j]+'" stroke-width="2.5" vector-effect="non-scaling-stroke" points="'+line+'"/>'
   chart+=data[j].map((v,i)=>'<circle cx="'+x(i)+'" cy="'+y(v)+'" r="3.5" fill="'+colors[j]+'"><title>'+
    names[j]+' · cycle '+(i+1)+' · '+fmt(v)+'</title></circle>').join('')
   return '<tr><td style="color:'+colors[j]+'">'+names[j]+'</td>'+[[0,6],[6,7],[7,12],[12,18]].map(
    ([a,b])=>'<td>'+fmt(metric(rows.slice(a,b)))+'</td>').join('')+'</tr>'
  }).join('')
  $('trajectory').innerHTML='<div class="row"><span>Cycles 1–6</span><span>7–12</span><span>13–18</span></div>'+chart+'</svg><small>Scale 0 – '+fmt(max)+'</small>'
  $('result20').hidden=false
 }
 function stop(){
  job=null
  $('tryBrain').textContent='Test selected genome'
  $('challenge').disabled=$('score20').disabled=$('published').disabled=false
 }
 function init(selected){
  seasonText=$('dreamHabitat').textContent
  document.querySelector('header span').textContent='20.1 / Mind lab'
  $('title').innerHTML='The Skeptical <em>Mind</em>'
  $('previousMind').hidden=$('reasonMode').hidden=$('recovery').hidden=false
  $('openDreamStudy').textContent='Test recovery ↓'
  $('openDreamStudy').href='#recovery'
  $('worldMode').add(new Option('Shifting cue','shift'))
  $('worldMode').add(new Option('Steady cue','steady'))
  $('challenge').onchange=$('score20').onchange=render
  $('published').onclick=()=>{trial=null;render()}
  $('tryBrain').onclick=async()=>{
   if(job){stop();render();return}
   const c=selected()
   if(!c)return
   const run=job={id:c.id,type:Temporal.names[c.g.type]}
   const source=L.newborn(c.g)
   $('tryBrain').textContent='Stop'
   $('challenge').disabled=$('score20').disabled=$('published').disabled=true
   $('result20').hidden=true
   for(const [i,world] of L.worlds.entries()){
    const iter=L.test(source,world)
    $('cohort20').textContent='Testing swimmer #'+run.id+' · world '+(i+1)+' of 4'
    let res
    do{
     await new Promise(resolve=>setTimeout(resolve,0))
     if(job!==run)return
     const until=performance.now()+18
     do res=iter.next();while(!res.done&&performance.now()<until)
    }while(!res.done)
    run[world]=res.value
   }
   trial=run;stop();render()
  }
  const local=location.protocol==='file:'
  render()
  if(!local)$('cohort20').textContent='Loading scores…'
  if(!local)fetch('skeptic-results.json?v=20').then(r=>r.json()).then(data=>{
   published=data
   if(!job)render()
  }).catch(()=>{if(!job&&!trial)$('cohort20').textContent='Scores unavailable. Try a selected genome.'})
 }
 return {init,inspect}
})()
