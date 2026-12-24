'use strict'
;(()=>{
 const $=id=>document.getElementById(id)
 const controllers={combined:'Combined',direct:'Direct'}
 const feeds={local:'Local',value:'Value',location:'Location',both:'Both',falseLocal:'Shuffled local',falseMap:'Shuffled map',arrival:'Planned arrival'}
 const metrics={
  net:['Net energy','energy per founder','End balance less starting energy, plus 55 per conception. A fish that dies stops accumulating costs and gains at death.'],
  survival:['Survival','percentage points','Share of the eight founders still alive at tick 600.'],
  harm:['Harmful bites','bites per founder','Meals swallowed with negative nutritional value, even if digestion never finished.'],
  distress:['Distress','percentage points','Fraction of observed swimmer ticks above 0.12 respiratory distress.'],
  gut:['In the stomach','energy per founder','Signed energy still digesting in living fish at tick 600. Dead fish contribute zero.'],
  retained:['Retained energy','energy per founder','Final reserves and pending digestion in survivors plus reproductive investment, less starting reserves.'],
  lived:['Time alive','ticks per founder','Time observed through death or tick 600.'],
  eggs:['Conceptions','per founder','Reproductive commitments made during the study.'],
  bites:['All bites','bites per founder','Every food particle taken by a founder.'],
  absorbed:['Absorbed energy','energy per founder','Food energy that reached the bloodstream before death or the cutoff.'],
  remote:['Remote targets','ticks per founder','Decisions where the chosen food was beyond ordinary vision or out of sight.'],
  steered:['Direct steering','ticks per founder','Times a direct motor command entered the final movement stage.']
 }
 const mean=a=>a.reduce((s,v)=>s+v,0)/a.length
 const fmt=n=>(Math.abs(n)<.005?0:n).toFixed(2)
 const sign=n=>(n>=.005?'+':'')+fmt(n)
 function row(id,...values){
  const tr=$(id).insertRow()
  for(const value of values)tr.insertCell().textContent=value
 }
 function start({table,seeds,matched}){
  const options={native:'Native v32'}
  for(const [k,c] of Object.entries(controllers))for(const [s,v] of Object.entries(feeds))options[k+'-'+s]=c+' · '+v
  for(const selector of ['first','second'])for(const [k,label] of Object.entries(options))$(selector).add(new Option(label,k))
  for(const [k,[label]] of Object.entries(metrics))$('measure').add(new Option(label,k))
  const query=new URLSearchParams(location.search)
  for(const [key,base,allowed] of [['first','combined-both',options],['second','combined-local',options],['measure','net',metrics]]){
   $(key).value=Object.hasOwn(allowed,query.get(key))?query.get(key):base
   $(key).onchange=update
  }
  function update(){
   const [a,b,m]=['first','second','measure'].map(id=>$(id).value)
   const [label,unit,note]=metrics[m]
   const percent=['survival','distress'].includes(m)
   const values=key=>table[key].map(row=>row[m])
   const first=values(a),second=values(b)
   const show=v=>fmt(v)+(percent?'%':'')
   const diffs=first.map((x,j)=>x-second[j])
   const n=diffs.length,avg=mean(diffs)
   const width=2.068658*Math.sqrt(mean(diffs.map(d=>(d-avg)**2))/(n-1))
   const plus=diffs.filter(x=>x>1e-7).length,minus=diffs.filter(x=>x< -1e-7).length
   $('delta').textContent=sign(avg)
   $('unit').textContent=unit
   $('direction').textContent='First group '+show(mean(first))+' · Second group '+show(mean(second))+'. '+note
   $('summary').textContent=label+'. Each value is the mean across 24 starting worlds, with eight matched founders in each.'
   $('baseline').textContent='Native v32 · '+show(mean(values('native')))
   $('uncertainty').textContent='The first group was higher in '+plus+' seas, lower in '+minus+' and tied in '+(n-plus-minus)+'. The paired 95% interval runs from '+sign(avg-width)+' to '+sign(avg+width)+'. Each seed counts once.'
   const max=Math.max(.01,...diffs.map(Math.abs))
   $('chart').replaceChildren();$('individual').replaceChildren()
   $('chart').style.gridTemplateColumns='repeat('+n+',1fr)'
   for(const [j,d] of diffs.entries()){
    const col=document.createElement('div'),bar=document.createElement('i')
    bar.className=d<0?'down':'up'
    bar.style[d>=0?'bottom':'top']='50%'
    bar.style.height=(50*Math.abs(d)/max)+'%'
    col.title=seeds[j]+' · '+sign(d)
    col.append(bar);$('chart').append(col)
    row('individual',seeds[j].slice(-2),show(first[j]),show(second[j]),sign(d))
   }
   const scale=$('scale').children
   scale[0].textContent='Low '+sign(Math.min(...diffs))
   scale[1].textContent='One bar per seed'
   scale[2].textContent='High '+sign(Math.max(...diffs))
   $('all').replaceChildren()
   for(const [key,name] of Object.entries(feeds)){
    row('all',name,...Object.keys(controllers).map(c=>show(mean(values(c+'-'+key)))))
   }
   history.replaceState(null,'','?'+new URLSearchParams({first:a,second:b,measure:m}))
  }
  const sum=k=>matched.reduce((n,r)=>n+r[k],0),n=sum('n')
  const display=k=>sum(k).toLocaleString('en-US')
  $('contact').textContent='For '+display('n')+' bites, a grazer could see the particle at least one tick before eating it. '+display('turnBad')+' went from safe to harmful and '+display('turnGood')+' changed in the other direction. This excludes '+display('instant')+' immediate bites and all kelp and vent food.'
  for(const [k,name] of [['actual','Accept every bite'],['now','Value at first sight'],['eta','Planned arrival'],['arrival','Actual arrival']]){
   const line=document.createElement('div'),bar=document.createElement('i')
   line.className='bar'
   for(const v of [name,fmt(sum(k)/n)]){const el=document.createElement('span');el.textContent=v;line.append(el)}
   bar.style.width=Math.max(0,100*sum(k)/sum('arrival'))+'%'
   $('drift').append(line,bar)
  }
  $('ceiling').textContent='Perfect timing could recover '+fmt((sum('arrival')-sum('now'))/n)+' extra energy per delayed bite over perfect sensing at first sight on these paths.'
  update()
  $('notice').hidden=true
  for(const id of ['experiment','table','arrival'])$(id).hidden=false
 }
 fetch('oracle-summary.json').then(r=>r.json()).then(start).catch(()=>{
  $('notice').textContent='The study data could not load. Open this page over HTTP or download the records below.'
 })
})()
