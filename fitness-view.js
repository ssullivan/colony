'use strict'
;(()=>{
 const $=id=>document.getElementById(id)
 const rows=FitnessResults
 const labels={
  wide:'Add 2,048 sparse cells and seven learned forecasts to the v84 brain. Both groups keep the existing taste network. This shorter trial measures the first 900 ticks.',
  noDream:'Rehearse generated experiences during sleep or skip rehearsal and its energy cost. Both sides can sleep, learn while awake and test candidate learning rules.',
  noTrust:'Keep learned social weights or clear them after each completed observation. Both sides can send and receive signals.',
  noTaste:'Keep the new v84 flavor, scent and coating weights or erase them as they form. Digestion, the older sparse taste network and other food memories stay active.'
 }
 const choice=location.hash.slice(1)
 let arm=Object.hasOwn(labels,choice)?choice:'wide',selected=0
 const mean=a=>a.reduce((x,y)=>x+y,0)/a.length
 const signed=(v,n=0)=>(v>0?'+':'')+v.toFixed(n)
 const buttons=[...document.querySelectorAll('nav button')]
 function plot(points){
  const svg=$('curve'),w=Math.max(240,svg.clientWidth),h=226,top=18,bottom=186
  svg.setAttribute('viewBox',[0,0,w,h].join(' '))
  const max=Math.ceil(Math.max(1,...points.map(({d,margin})=>Math.abs(d)+margin)))
  const x=i=>36+(w-62)*(i+1)/points.length,y=v=>(top+bottom)/2-v*(bottom-top)/(2*max)
  const path=points.map(({d},i)=>'L'+x(i)+' '+y(d)).join(' ')
  let html=''
  for(const v of [-max,0,max]){
   html+='<path stroke="'+(v?'#31535e':'#adc7ca')+'" d="M36 '+y(v)+' H'+(w-12)+'"/><text x="0" y="'+(y(v)+4)+'">'+signed(v)+'</text>'
  }
  html+='<path fill="none" stroke="#7aafbd" stroke-width="2" d="M36 '+y(0)+' '+path+'"/>'
  for(const [i,{t,d,margin}] of points.entries()){
   const color=d>=0?'#a8fbd1':'#ffbf8d'
   const axis=w>460||points.length<5||i%2===1
   html+='<g transform="translate('+x(i)+' 0)"><title>Tick '+t+' · '+signed(d,2)+'</title>'+
    '<path stroke="'+color+'" stroke-width="2" d="M0 '+y(d+margin)+' V'+y(d-margin)+'"/>'+
    '<circle fill="'+color+'" cy="'+y(d)+'" r="5"/>'+
    (axis?'<text text-anchor="middle" y="210">'+t+'</text>':'')+'</g>'
  }
  svg.innerHTML=html
 }
 function render(){
  const k=+$('metric').value
  const yes=arm==='wide'?arm:'intact',no=arm==='wide'?'intact':arm
  for(const b of buttons)b.setAttribute('aria-pressed',b.value===arm)
  $('description').textContent=labels[arm]
  $('tasteResult').hidden=arm!=='noTaste'
  const points=rows[0][yes].curve.map(([t],i)=>{
   const a=rows.map(r=>r[yes].curve[i][k]),b=rows.map(r=>r[no].curve[i][k])
   const diff=a.map((v,j)=>v-b[j]),d=mean(diff)
   const margin=2.068658*Math.sqrt(mean(diff.map(v=>(v-d)**2))/(diff.length-1))
   return {t,a,b,d,diff,margin}
  })
  const {a,b,d,diff,margin,t}=points.at(-1)
  $('heading').textContent='Mean per sea at tick '+t
  $('with').textContent=mean(a).toFixed(2)
  $('without').textContent=mean(b).toFixed(2)
  $('delta').textContent=signed(d,2)
  $('axis').textContent='Change in '+(k===1?'surviving founders':'adult offspring')+' per sea. Above zero favors the circuit.'
  plot(points)
  const wins=diff.filter(v=>v>0).length,ties=diff.filter(v=>!v).length
  $('comparison').textContent='At tick '+t+' the 95% interval runs from '+
   signed(d-margin,2)+' to '+signed(d+margin,2)+' fish per sea. '+wins+' positive pairs, '+(rows.length-wins-ties)+' negative, '+ties+' tied.'+(Math.abs(d)<=margin?' The interval includes zero, so the direction is uncertain.':'')
  const list=$('seas')
  list.replaceChildren()
  function pick(i){
   selected=i
   for(const [j,el] of [...list.children].entries())el.setAttribute('aria-pressed',j===i)
   $('selection').textContent='Sea '+(i+1)+' · '+a[i]+' with the circuit, '+b[i]+' without. Difference '+signed(diff[i])+'.'
  }
  diff.forEach((v,i)=>{
   const item=document.createElement('button')
   item.innerHTML='<span>'+String(i+1).padStart(2,'0')+'</span>'+signed(v)
   item.dataset.sign=Math.sign(v)
   item.setAttribute('aria-label','Sea '+(i+1)+' difference '+signed(v))
   item.onclick=()=>pick(i)
   list.append(item)
  })
  pick(selected)
 }
 const rate=r=>100*r.harm/r.bites
 const harmful=arm=>mean(rows.map(r=>rate(r[arm]))).toFixed(2)+'%'
 const safer=rows.filter(r=>rate(r.intact)<rate(r.noTaste)).length
 $('tasteResult').textContent='Taste learning reduced the share of harmful bites in '+safer+' of '+rows.length+
  ' seas. The average fell from '+harmful('noTaste')+' to '+harmful('intact')+' over 2,400 ticks.'
 $('download').href=URL.createObjectURL(new Blob([JSON.stringify(rows)],{type:'application/json'}))
 for(const b of buttons)b.onclick=()=>{
  arm=b.value
  history.replaceState(null,'','#'+arm)
  render()
 }
 $('metric').onchange=render
 window.addEventListener('resize',render)
 render()
})()
