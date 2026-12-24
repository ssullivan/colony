'use strict'

function ruleStats(rule){
 return ['Update','Span','Surprise'].map((label,i)=>
  '<div><b>'+[percent(rule.rate),Math.round(rule.span)+' ticks',percent(rule.reset)][i]+'</b>'+label+'</div>').join('')
}

function showRuleMeans(){
 const mean={rate:0,span:0,reset:0}
 for(const c of p.cells)for(const key of Object.keys(mean)){
  mean[key]+=(c.rule||adaptation.original)[key]/p.cells.length
 }
 $('ruleMeans').innerHTML=p.cells.length?ruleStats(mean):'No living swimmers'
}

function setupReversal(){
 const dialog=$('reversal'),board=$('scoreboard')
 let subject,root,results,row=0,index=8
 function choose(r,i){
  row=r;index=i
  $('swim').value=i+1
  $('backSwim').disabled=i===0
  $('nextSwim').disabled=i===23
  for(const button of board.querySelectorAll('button'))button.setAttribute('aria-pressed',false)
  board.querySelectorAll('button')[24*r+i].setAttribute('aria-pressed',true)
  const record=results[r].rounds[i]
  const score=results[r]
  const times=score.recovery.map(t=>t===null?'miss':t).join(' · ')
  $('reversalSummary').textContent=Reversal.labels[r]+' — Swims to two safe meals in a row after each switch · '+times+'   |   Total energy '+score.net
  $('swimTitle').textContent=Reversal.labels[r]+' · Swim '+(i+1)+' / 24'
  $('outcome').textContent=record.kind?changing.foods[record.kind]+(record.gain>0?' · +38 energy':' · −6 energy'):'No meal · 0 energy'
  $('ruleDetail').innerHTML=ruleStats(((r===1||r===2)?root:subject).rule||adaptation.original)
  const value=v=>Math.round(22+16*v)
  $('priorTaste').textContent='At the start, this copy estimates amber at '+value(record.prior[0])+' energy and pearl at '+value(record.prior[1])+'. '+changing.foods[record.good]+' is safe.'
  $('copyDescription').textContent=[
   'A fresh copy of swimmer #'+subject.id+' uses its own inherited brain and learning traits.',
   'The first recorded neural ancestor, #'+root.id+', uses its original brain and learning traits.',
   'Swimmer #'+subject.id+' keeps its brain and uses ancestor #'+root.id+'’s learning traits.',
   'The current brain starts each swim with no memory of earlier meals.'
  ][r]
  drawChoice(record)
 }
 function run(){
  const period=+$('period').value
  subject=p.cells.find(c=>c.id===+$('learner').value)
  root=p.origins[subject.root]
  results=Reversal.compare(subject,root,{period,mirror:$('mirror').checked})
  board.innerHTML='<div class="testRow"><b>Safe food</b><div class="swims"></div><b>After flip</b></div>'
  const header=board.querySelector('.swims')
  for(let i=0;i<24;i+=period){
   const good=results[0].rounds[i].good
   header.insertAdjacentHTML('beforeend','<span class="food'+good+'" style="grid-column:span '+period+'">'+(good===1?'◆':'○')+'</span>')
  }
  results.forEach((score,r)=>{
   const line=document.createElement('div')
   line.className='testRow'
   line.innerHTML='<span>'+Reversal.labels[r]+'</span><div class="swims"></div><b>'+score.after+' / '+(24-period)+'</b>'
   const cells=line.querySelector('.swims')
   score.rounds.forEach(({kind,gain},i)=>{
    const button=document.createElement('button')
    button.className=gain>0?'safe':gain<0?'toxic':'miss'
    if(i&&i%period===0)button.classList.add('phase')
    button.textContent=gain>0?'✓':gain<0?'×':'–'
    button.title=Reversal.labels[r]+', swim '+(i+1)+', '+(kind?changing.foods[kind]+(gain>0?' safe':' toxic'):'miss')
    button.setAttribute('aria-label',button.title)
    button.onclick=()=>choose(r,i)
    cells.append(button)
   })
   board.append(line)
  })
  choose(row,period)
 }
 function open(){
  const sample=focusSwimmer()
  if(!sample)return
  $('learner').replaceChildren(...p.cells.slice().sort((a,b)=>b.gen-a.gen).map(c=>
   new Option('#'+c.id+' · '+brainType(c)+' · Gen '+c.gen,c.id)))
  $('learner').value=sample.id
  row=0
  run()
  dialog.showModal()
 }
 $('openReversal').onclick=$('testReversal').onclick=open
 for(const id of ['period','mirror','learner'])$(id).onchange=run
 $('swim').oninput=e=>choose(row,+e.target.value-1)
 $('backSwim').onclick=()=>choose(row,index-1)
 $('nextSwim').onclick=()=>choose(row,index+1)
}

function drawChoice({points,food,good}){
 const g=$('choicePath').getContext('2d')
 const all=points.concat(food.map(f=>[f.x,f.y]))
 const xs=all.map(pt=>pt[0]),ys=all.map(pt=>pt[1])
 const left=Math.min(...xs),top=Math.min(...ys)
 const width=Math.max(...xs)-left,height=Math.max(...ys)-top
 const scale=Math.min(488/width,256/height)
 const X=x=>320+(x-left-width/2)*scale,Y=y=>191+(y-top-height/2)*scale
 const bg=g.createRadialGradient(280,120,5,300,140,370)
 bg.addColorStop(0,'#205351');bg.addColorStop(1,'#092b31')
 g.fillStyle=bg;g.fillRect(0,0,640,382)
 g.strokeStyle='#c6e4d926';g.lineWidth=2
 for(let r=10;r<=80;r+=10){
  g.beginPath();g.arc(X(480),Y(360),r*scale,0,TAU);g.stroke()
 }
 for(const f of food){
  const x=X(f.x),y=Y(f.y),color=f.kind===1?'#ffd078':'#ff9ece'
  g.strokeStyle=color;g.fillStyle=color+'25';g.lineWidth=2
  g.beginPath();g.arc(x,y,10*scale,0,TAU);g.fill();g.stroke()
  g.fillStyle=color;g.textAlign='center';g.font='bold 35px Arial'
  g.fillText(f.kind===1?'◆':'○',x,y+10)
  g.font='22px Arial';g.textAlign='right'
  g.fillText(changing.foods[f.kind]+(good===f.kind?' +38':' −6'),x-10*scale-16,y+(f.y<360?-25:34))
 }
 g.strokeStyle='#c5faae';g.lineWidth=4;g.beginPath()
 points.forEach(([x,y])=>g.lineTo(X(x),Y(y)));g.stroke()
 g.fillStyle='#f7ffee'
 for(const [x,y] of [points[0],points.at(-1)]){
  g.beginPath();g.arc(X(x),Y(y),8,0,TAU);g.fill()
 }
 g.font='20px monospace';g.fillText('Start',X(480)-18,Y(360)+7)
}
