'use strict'

const SeaView=(()=>{
 const $=id=>document.getElementById(id)
 const pct=x=>Math.round(100*x)+'%'
 const swimmer=()=>p.cells.find(c=>c.id===+$('animal23').value)
 const labels=['Pressure sense','Breathing effort','Distress','Reserve']
 const tones=['#a3b3ff','#ffce78','#ff8479','#82f2d2']
 const sample=c=>[c.body.pressure,c.body.breath,c.body.distress,c.air]
 function field(){
  if(!p.sea)return
  const c=swimmer(),key=$('field23').value,layer=Math.floor((c?.y??360)/60)
  const canvas=$('slice23'),g=canvas.getContext('2d'),w=canvas.width,h=canvas.height
  const a=60,b=12,dx=(w-a-b)/Sea.X,dy=(h-2*b)/Sea.Z
  const colors={oxygen:[95,235,211],algae:[194,237,104],nutrients:[169,155,241],debris:[250,163,92]}
  g.fillStyle='#061d29';g.fillRect(0,0,w,h)
  g.font='22px monospace';g.textBaseline='middle'
  for(let z=0;z<Sea.Z;z++){
   const y=b+dy*z
   g.fillStyle='#aed1d5';g.fillText(z*30,6,y+6)
   for(let x=0;x<Sea.X;x++){
    const i=layer*Sea.X+z*Sea.S+x,f=p.sea[key][i]
    const v=Math.min(1,f*(key==='debris'?4:key==='nutrients' ? .75:1))
    const rgb=colors[key].map((n,j)=>Math.round([8,32,46][j]*(1-v)+n*v))
    g.fillStyle=Sea.cells[i].solid?'#52616a':'rgb('+rgb.join(',')+')'
    g.fillRect(a+x*dx,y,dx-2,dy-2)
   }
  }
  if(c){
   g.beginPath();g.arc(a+c.x/60*dx,b+c.z/30*dy,10,0,Math.PI*2)
   g.strokeStyle='#001929';g.lineWidth=6;g.stroke();g.fillStyle='white';g.fill()
  }
  const last=p.sea.history.at(-1)
  $('mapNote23').textContent=(c?'White dot · #'+c.id+' at '+Math.round(c.z)+' m. ':'')+
   'Section '+(layer+1)+' of 12, surface to 180 m. Brighter cells have more '+({oxygen:'oxygen',algae:'plankton',nutrients:'nutrients',debris:'detritus'})[key]+
   '. At tick '+last.t+', '+pct(last.low)+' of open water was below 35% oxygen.'
 }
 function chamber(){
  const c=swimmer()
  if(!c?.body)return
  const z=+$('depth23').value,o=+$('oxygen23').value/100
  $('o223').textContent=pct(o);$('z23').textContent=z+' m'
  $('recover23').textContent=o>.5?'Try oxygen-poor water':'Try oxygen-rich water'
  const copy={...c,z,body:{...c.body}}
  const test={sea:{oxygen:[],demand:[],respiration:0},physiology:{ticks:0,pumping:0,strain:0}}
  const i=Sea.index(copy)
  test.sea.oxygen[i]=o;test.sea.demand[i]=0
  const rows=[sample(copy)]
  const exposure=640,total=960
  for(let t=0;t<total;t++){
   if(t===exposure)test.sea.oxygen[i]=.95
   Body.exchange(test,copy,{thrust:.6},0,0)
   rows.push(sample(copy))
  }
  const canvas=$('trace23'),g=canvas.getContext('2d')
  g.fillStyle='#061d29';g.fillRect(0,0,1440,320)
  const boundary=83+1300*exposure/total
  g.fillStyle='#123c42';g.fillRect(boundary,0,1440-boundary,320)
  g.font='22px monospace';g.fillStyle='#9bbecb'
  for(let j=0;j<=4;j++){
   const y=22+62*j
   g.globalAlpha=.35;g.fillRect(83,y,1300,1);g.globalAlpha=1
   g.fillText((100-25*j)+'%',10,y+7)

  }
  for(let t=0;t<=total;t+=160)if(t<=exposure||t===total)g.fillText(t,80+t*1300/total,302)
  g.fillText('95% oxygen',boundary+142,302)
  tones.forEach((color,k)=>{
   g.beginPath();g.strokeStyle=color;g.lineWidth=5
   rows.forEach((s,j)=>g.lineTo(83+j*1300/total,270-248*s[k]))
   g.stroke()
  })
  $('values23').innerHTML=labels.map((label,k)=>'<div style="--tone:'+tones[k]+'">'+label+'<b>'+pct(rows[exposure][k])+' → '+pct(rows.at(-1)[k])+'</b></div>').join('')
  const onset=rows.findIndex(s=>s[2]>.1)
  $('response23').textContent='At tick 640 the water switches to 95% oxygen. Values show tick 640 → 960. Pumping cost '+test.physiology.pumping.toFixed(2)+' energy. '+
   (onset<0?'Distress stayed below 10%.':onset===0?'The swimmer began the test in distress.':'Distress crossed 10% at tick '+onset+'.')+' The live pond is unchanged.'
 }
 function show(){
  const c=swimmer()
  field()
  if(!c?.body)return
  const i=Sea.index(c)
  $('water23').textContent='Pond now · '+Math.round(c.z)+' m deep · Water oxygen '+pct(p.sea.oxygen[i])+' · Reserve '+pct(c.air)+
    ' · '+(c.temporal.asleep?'Asleep':'Awake')
  const b=c.body
  const values=[b.pressure,b.breath,b.distress,b.hunger]
  $('senses23').innerHTML=['Pressure sense','Breathing effort','Distress','Hunger'].map((s,i)=>
    '<div style="--tone:'+tones[i]+'">'+s+'<b>'+pct(values[i])+'</b><i style="width:'+pct(values[i])+'"></i></div>').join('')
  chamber()
 }
 function refresh(){
  const el=$('animal23')
  $('body23').hidden=!p.physiology||!p.cells.length
  $('map23').hidden=!p.sea
  $('old23').hidden=!!p.physiology&&!!p.cells.length
  $('add23').hidden=!p.column||!p.cells.length
  $('old23').querySelector('p').textContent=!p.cells.length?'No living swimmers. Set up a pond to begin again.':p.column?
   'Keep these residents and their memories. Add a living water column, pressure receptors, gills and new ways to learn from calls.':'Set up a 3D pond to try the breathing sea.'
  if(!p.physiology)return
  el.replaceChildren()
  for(const c of p.cells)el.add(new Option('#'+c.id+' · '+(p.predation&&c.hunter?'Hunter':'Grazer')+' · '+Math.round(c.z)+' m',c.id))
  if(selected&&p.cells.includes(selected))el.value=selected.id
  show()
 }
 function start(){
  $('animal23').onchange=show
  $('field23').onchange=field
  $('oxygen23').oninput=$('depth23').oninput=chamber
  $('recover23').onclick=()=>{$('oxygen23').value=+$('oxygen23').value>50?8:95;chamber()}
 }
 return {start,refresh}
})()
