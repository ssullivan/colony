async function showMotionInputs(){
  const el=id=>document.getElementById(id)
  const response=await fetch('data/motion-screen.csv')
  if(!response.ok)throw Error(response.status)
  const [header,...data]=(await response.text()).trim().split(/\r?\n/).map(line=>line.split(','))
  const rows=data.map(values=>Object.fromEntries(header.map((name,i)=>[name,values[i]])))
  const names={sigma:'Paint uncertainty',closing_residual:'Gap after projected travel',
    phase_x:'Paint facing',gyro_z:'Yaw rate',yaw_motor:'Yaw motor',yaw:'Horizontal bearing',
    planned_mark_x:'Paint facing at arrival',window_time:'Time to opening'}
  function draw(){
    const metric=el('test-metric').value,group=el('test-group').value
    const subset=rows.filter(r=>r.split===el('test-split').value)
    const base=Number(subset.find(r=>r.feature==='timing')[metric])
    const top=subset.filter(r=>r.group!=='baseline'&&(!group||r.group===group))
      .sort((a,b)=>a[metric]-b[metric]).slice(0,5)
    const unit={brier:'',angle_mae:'°',seconds_mae:' s'}[metric]
    const fmt=value=>value.toFixed(unit?3:5)+unit
    const tbody=el('feature-rows')
    tbody.replaceChildren()
    for(const r of top){
      const row=tbody.insertRow(),value=Number(r[metric])
      row.insertCell().textContent=names[r.feature]||r.feature.replaceAll('_',' ')
      row.insertCell().textContent=fmt(value)
      const cell=row.insertCell()
      cell.textContent=(value>base?'+':'')+fmt(value-base)
      if(value<base)cell.className='gain'
    }
    const label=unit?'Mean absolute error':'Brier score (mean squared probability error)'
    el('feature-note').textContent=label+' with five inputs was '+fmt(base)+'. Lower is better.'
  }
  for(const select of document.querySelectorAll('#inputs select'))select.onchange=draw
  draw()
}
showMotionInputs().catch(()=>{
  document.getElementById('feature-note').textContent='Rankings unavailable. The data files are linked below.'
})
