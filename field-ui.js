'use strict'
const FieldView=(()=>{
 const percent=v=>(100*v).toFixed(1)+'%'
 let selected,shown=false
 function plot(t){
  const rows=selected.rows,start=Math.max(0,t-32),x=i=>305+(i-t)*9.1,y=r=>160-r*1.75
  const path=(a,b)=>rows.slice(a,b+1).map(([v],j)=>(j?'L':'M')+x(a+j)+' '+y(4*v)).join(' ')
  const line=path(start,t),end=x(t+16)
  const dot=(i,color)=>'<circle cx="'+x(i)+'" cy="'+y(4*rows[i][0])+'" r="4" fill="'+color+'"/>'
  const next=rows.slice(t+1,t+17).findIndex(r=>r[0]===16)
  const mark=shown&&next>=0?dot(t+1+next,'#fff5ae'):''
  $('track79').innerHTML=`<defs>
   <linearGradient id="depth79" x2="0" y2="1">
    <stop stop-color="#54daba" stop-opacity=".42"/><stop offset="1" stop-color="#54daba" stop-opacity=".025"/>
   </linearGradient>
   <pattern id="blind79" width="10" height="10" patternUnits="userSpaceOnUse">
    <path d="M-1 1L1 -1M0 10L10 0M9 11L11 9" stroke="#8bc1ca" opacity=".13"/>
   </pattern>
   </defs>
   <rect x="305" y="15" width="${end-305}" height="145" fill="${shown?'#ffe2b10a':'url(#blind79)'}"/>
   <g stroke="#b5dbdd" stroke-opacity=".18">
    <path d="M14 76H451M14 104H451M14 132H451M14 160H451"/>
   </g>
   <path d="M14 48H451" stroke="#ffdc84" stroke-dasharray="4 5"/>
   <text x="14" y="34" font-size="17" fill="#ffdf93">Clear · 64+</text>
   <path d="${line} L305 160H${x(start)}Z" fill="url(#depth79)"/>
   <path d="${line}" stroke="#82ffd6" fill="none" stroke-width="3"/>
   <path d="M305 14V163" stroke="#b2dadd" opacity=".7"/>
   ${shown?'<path d="'+path(t,t+16)+'" stroke="#ffd090" stroke-width="3" fill="none"/>':'<text x="378" y="116" fill="#bdd6df" font-size="30" text-anchor="middle">?</text>'}
   ${dot(t,'#e6fff7')}${mark}
   <g font-size="16" fill="#b0ced7">
    <text x="${x(start)}" y="182">−${t-start}</text><text x="305" y="182" text-anchor="middle">Now</text>
    <text x="451" y="182" text-anchor="end">+16</text>
   </g>`
  const button=$('reveal79')
  button.textContent=shown?'Hide outcome':'Reveal next 16'
  button.setAttribute('aria-pressed',shown)
  $('answer79').textContent=shown?(next<0?'The water stayed below 64 for all 16 strokes.':
   'Sight reached 64 after '+(next+1)+(next===0?' stroke.':' strokes.')):
   rows[t][0]>12?'The fish only makes this forecast in short sight. Move to a reading below 52 units.':'Sight now reaches '+4*rows[t][0]+' units. The striped area is still hidden.'
 }
 function draw(){
  const t=+$('stroke79').value
  const m={},stats={scored:0,clearings:0,trendError:0,levelError:0}
  // Stop inference at the selected stroke, before revealing any outcome.
  let q,x
  for(let i=0;i<=t;i++){
   const [b,...signals]=selected.rows[i]
   q=Visibility.predict(m.visibility,4*b,signals)
   if(i<t)Visibility.commit(m,q,stats,false)
   else x=FieldBrain.input(b,...signals)
  }
  const other={erased:FieldBrain.predict(x).base,
   current:FieldBrain.current(x),adaptive:q.forecast,murk:0}
  $('graduate79').textContent=q.bin<=12?percent(q.field.base):'—'
  $('control79').textContent=q.bin<=12?percent(other[$('twin79').value]):'—'
  $('count79').textContent=selected.at+t
  $('cells79').replaceChildren(...q.field.h.map((value,i)=>{
   const span=document.createElement('span')
   span.title='Cell '+(i+1)+' · '+value.toFixed(2)
   span.style.height=(2+20*Math.abs(value))+'px'
   span.style.background=value>=0?'#71e9cb':'#f7b97f'
   span.style.alignSelf=value>=0?'end':'start'
   span.style.gridArea=(value>=0?1:2)+' / '+(i+1)
   return span
  }))
  plot(t)
 }
 function jump(t){shown=false;$('stroke79').value=t;draw()}
 function choose(){
  selected=FieldExamples[+$('case79').value]
  $('stroke79').max=selected.rows.length-17
  jump(selected.t)
 }
 function show(){
  if(!selected){
   FieldExamples.forEach((s,i)=>$('case79').add(new Option('Sea '+(i+1)+' · Fish '+s.id,i)))
   $('case79').onchange=choose
   $('stroke79').oninput=()=>jump(+$('stroke79').value)
   $('twin79').onchange=draw
   $('reset79').onclick=choose
   $('reveal79').onclick=()=>{shown=!shown;plot(+$('stroke79').value)}
   $('setup79').onclick=()=>{
    GrazeView.setup('recall')
    $('travel75').value='fieldFixed';$('spurs76').checked=true
    $('size65').value='5';$('eyes67').value='split';$('nestRule56').value='tracks'
    $('bank61').checked=$('trail70').checked=$('surge57').checked=true
    options38();$('travel75').focus()
   }
  }
  choose()
  const s=p.imagination?.travel
  $('live79').textContent=['field','fieldFixed'].includes(s?.mode)?p.basin.name+' · '+s.scored+' completed forecasts. '+s.clearings+
   ' clearings. '+s.starts+' inspections began. '+s.completed+' finished.':
   'Release graduates to set up a five-basin sea with private learning. Review the settings before starting.'
 }
 return {show}
})()
