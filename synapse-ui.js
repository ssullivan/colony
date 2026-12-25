'use strict'

const SynapseView=(()=>{
 const $=id=>document.getElementById(id)
 const signed=v=>(v>0?'+':'')+v.toFixed(2)
 function show(){
  const trial=SynapseTrial.experiment()
  let mode='own'
  const buttons=$('transfer84').querySelectorAll('button')
  function draw(){
   for(const b of buttons)b.setAttribute('aria-pressed',b.value===mode)
   const r=trial.run(mode,$('area84').value)
   const row=(id,text,v)=>{
    const el=$(id)
    el.querySelector('strong').textContent=text
    el.querySelector('i').style.setProperty('--v',v)
   }
   row('dream84',Math.round(100*r.dream)+'% safe',2*r.dream-1)
   row('trust84',r.turn===0?'Straight':r.turn>0?'Toward':'Away',r.value)
   row('taste84',r.spit?'Spit out':'Swallow',r.score)
   $('candidate84').textContent=r.replays?'One generated replay':'No replay · initial forecast'
   $('turn84').textContent='Turn bias '+signed(r.turn)
   $('score84').textContent='Meal score '+signed(r.score)
  }
  for(const b of buttons)b.onclick=()=>{mode=b.value;draw()}
  $('area84').value='all'
  $('area84').onchange=draw
  draw()
 }
 return {show}
})()
