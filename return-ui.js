'use strict'
// Recorded trajectories stay independent of the live sea and its RNG.
const ReturnView=(()=>{
 const $=id=>document.getElementById(id)
 const names={learned:'Keep',erased:'Erase',swapped:'Swap'}
 const modes=Object.keys(names)
 const mint='#97f3cb',coral='#ff9983',white='#f4fffb'
 let mode='learned'
 function draw(){
  const row=ReturnData[+$('subject66').value].trials[+$('side66').value]
  const slider=$('tick66'),copy=row[mode],end=slider.value===slider.max
  slider.max=copy.path.length-1
  if(end)slider.value=slider.max
  const tick=+slider.value
  const g=$('paths66').getContext('2d')
  const scale=7.3,point=([f,s])=>[390+s*scale,464-f*scale]
  const bg=g.createLinearGradient(0,0,0,528)
  bg.addColorStop(0,'#164650');bg.addColorStop(1,'#051a2b')
  g.fillStyle=bg;g.fillRect(0,0,780,528)
  g.save()
  g.textAlign='center'
  function disk(x,y,r,fill,stroke){
   g.beginPath();g.arc(x,y,r,0,Math.PI*2)
   g.fillStyle=fill;g.fill()
   if(stroke){g.strokeStyle=stroke;g.stroke()}
  }
  for(let j=0;j<145;j++)disk((257*j)%780,((j+5)*j*27)%528,1+j%3*.5,'#92dedf27')
  g.lineWidth=2
  for(const r of [100,200,300,400])disk(390,464,r,'transparent','#addeeb18')
  for(const side of [-1,1]){
   const [x,y]=point([46,32*side]),good=row.side===side,color=good?mint:coral
   disk(x,y,16*scale,color+'0e',color+'92')
   disk(x,y,9,color)
   g.fillStyle=color;g.font='30px Georgia'
   g.fillText(good?'Relief':'Nausea',x,y-42)
   const value=mode==='erased'?0:row.values[+(side===(mode==='swapped'?-1:1))]
   g.font='24px monospace';g.fillStyle=white
   g.fillText((value>0?'+':'')+value.toFixed(2),x,y+52)
  }
  g.lineCap='round'
  for(const key of [...modes.filter(k=>k!==mode),mode]){
   const path=row[key].path.slice(0,tick+1)
   g.setLineDash(key===mode?[]:[3,10])
   g.lineWidth=key===mode?5:3;g.strokeStyle=key===mode?white:'#a9ccda97'
   g.beginPath()
   for(const o of path)g.lineTo(...point(o))
   g.stroke()
  }
  const last=Math.min(tick,copy.path.length-1)
  const [x,y]=point(copy.path[last]),[u,v]=point(copy.path[Math.max(0,last-2)])
  g.fillStyle='#add5dc';g.font='22px monospace'
  g.fillText('START',390,510)
  g.translate(x,y);g.rotate(last?Math.atan2(y-v,x-u): -Math.PI/2)
  g.shadowBlur=18;g.shadowColor=mint
  g.fillStyle=mint;g.beginPath();g.moveTo(-9,0);g.lineTo(-24,10);g.lineTo(-24,-10);g.fill()
  g.fillStyle=white;g.beginPath();g.ellipse(0,0,16,8,0,0,Math.PI*2);g.fill()
  g.shadowBlur=0;disk(8,-3,2.6,'#082735')
  g.restore()
  $('time66').textContent=last
  $('choice66').textContent=names[mode]+' · '+(last===copy.path.length-1?
   copy.first?'Reached the '+(copy.first<0?'left':'right')+' site in '+last+' strokes.':'Neither site reached in 52 strokes.':
   last?'Swimming toward the '+(copy.choice<0?'left':'right')+' site.':'Released between two equally distant places.')+
   ' Depth change '+copy.path[last][2].toFixed(1)+' m.'
  for(const button of $('controls66').children)button.setAttribute('aria-pressed',button.value===mode)
 }
 function show(tab){
  const menu=$('subject66')
  if(!menu.length){
   for(const [i,r] of ReturnData.entries())menu.add(new Option('Sea '+(i+1)+' · #'+r.trials[0].id,i))
   menu.onchange=$('side66').onchange=$('tick66').oninput=draw
   for(const b of $('controls66').children)b.onclick=()=>{mode=b.value;draw()}
   const all=ReturnData.flatMap(r=>r.trials)
   for(const k of modes){
    const row=document.createElement('div'),count=all.filter(r=>r[k].first===r.side).length
    row.innerHTML='<span>'+names[k]+'</span><div><i style="width:'+100*count/all.length+'%"></i></div><b>'+count+' / '+all.length+'</b>'
    $('results66').append(row)
   }
   $('setup66').onclick=()=>{
    $('languageLab').close();$('reset').click()
    $('regime').value='column';$('system21').value='combined'
    $('regime').dispatchEvent(new Event('change'))
    $('sites66').value='learn';options38();$('sites66').focus()
   }
   $('inspect66').onclick=()=>tab('places24')
  }
  draw()
  const learned=p.cells.flatMap(c=>c.places?.cells?.w.taste??
   (c.places?.records??[]).filter(r=>r.credit).map(r=>r.outcome))
  $('live66').textContent=!p.navigation?.outcomes?'Your current sea keeps the earlier place memory. Enable meal-site learning when setting up a new Combined sea.':
   !p.memory||!p.routes?'Memory or return guidance is switched off.':
   (p.basin?.name??'This basin')+' · '+learned.filter(r=>r>0).length+' positive and '+learned.filter(r=>r<0).length+' negative site memories among '+p.cells.length+' swimmers.'
 }
 return {show}
})()
