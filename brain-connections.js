'use strict'

// Recorded weights and activations stay separate. Recalculate the selected
// projection locally so the experiment works over file:// and never edits a fish.
function BrainConnections(root,requested,output){
 const data=BrainSample
 const sections={
  Cameras:['Cameras','vision','12 features per eye (L for left, R for right)'],
  GRU:['GRU memory','gru','16 recurrent cells'],
  SSM:['SSM memory','ssm','32 state readouts'],
  Sparse:['Sparse memory','sparse','8 pattern sums and 8 predictions from the 104 active sparse cells'],
  Loop:['Transformer','transformer','32 normalized channels of the query token after attention'],
  Motor:['Motor layer','action','32 sensory inputs, 16 previous state values and 32 thought values']
 }
 const el=(tag,cls,text)=>{
  const item=document.createElement(tag)
  item.className=cls
  if(text!=null)item.textContent=text
  return item
 }
 function select(parent,title){
  const label=el('label','',title),control=el('select','')
  label.append(control);parent.append(label)
  return control
 }
 const options=(select,names)=>select.replaceChildren(...names.map((n,i)=>new Option(n,i)))
 const fmt=v=>v!==0&&Math.abs(v)<.0005?v.toExponential(1):v.toFixed(3)
 const sign=v=>v<0?'down':'rise'
 const panel=el('section','circuit')
 panel.setAttribute('aria-label','Trace a connection')
 root.append(panel)
 const top=el('div','trace-controls')
 const path=select(top,'Circuit'),pass=select(top,'Pass'),neuron=select(top,'Neuron')
 const names=Object.keys(sections)
 options(path,names.map(k=>sections[k][0]))
 path.selectedIndex=names.includes(requested)?names.indexOf(requested):names.indexOf('Loop')
 const context=el('p','trace-context')
 const legend=el('p','trace-caption','Follow the signal from left to right. Choose a branch or use the lists below. The largest contributions appear first. ')
 legend.append(el('span','','Green adds.'),' ',el('span','','Coral subtracts.'))
 const diagram=el('div','trace-diagram')
 const left=el('div','branches'),right=el('div','branches')
 const center=el('div','trace-cell')
 const caption=el('span',''),value=el('strong','')
 center.append(caption,value)
 const graphic=document.createElementNS('http://www.w3.org/2000/svg','svg')
 graphic.setAttribute('viewBox','0 0 100 100')
 graphic.setAttribute('preserveAspectRatio','none')
 graphic.setAttribute('aria-hidden','true')
 diagram.append(graphic,left,center,right)
 const pick=el('div','trace-pickers')
 const source=select(pick,'All inputs'),target=select(pick,'All destinations')
 const detail=el('div','trace-math')
 detail.setAttribute('aria-live','polite')
 const mute=el('button','mute')
 mute.type='button'
 const note=el('p','trace-note')
 const recorded=el('p','trace-recorded',data.type+' #'+data.id+' · Seed '+data.seed+' · Tick '+data.tick+' · '+data.lessons+' workspace updates. This is one recorded decision. ')
 const code=el('a','','Recording script')
 code.href='brain-record.cjs'
 recorded.append(code)
 panel.append(top,context,legend,diagram,pick,detail,mute,note,recorded)
 let key,circuit,projection,signals,sums,muted=false
 function strongest(values){
  return values.map((_,j)=>j).sort((a,b)=>Math.abs(values[b])-Math.abs(values[a]))
 }
 function updatePath(){
  key=names[path.selectedIndex]
  circuit=data.paths[key]
  projection=circuit.frames.length===1
  options(pass,projection?['Before loop']:circuit.frames.map((_,i)=>(i+1)+' of '+circuit.frames.length))
  pass.disabled=projection
  const cells=circuit.frames[0].hidden
  options(neuron,cells.map((_,i)=>(projection?'Projection ':'Neuron ')+(i+1)))
  neuron.selectedIndex=strongest(cells)[0]
  options(source,circuit.inputs)
  options(target,circuit.outputs)
  const [,id,desc]=sections[key]
  context.replaceChildren(desc+' feed '+cells.length+' '+(projection?'workspace channels. ':key==='Loop'?'hidden neurons. ':'motor neurons. '))
  const a=el('a','','How it works ↗')
  a.href='#'+id
  context.append(a)
  note.textContent=projection?'All 32 sums share a scale before tanh compresses them. Each slot gives this source a share of its attention. The replay recalculates the scale and holds attention fixed.':
   key==='Loop'?'The same weights run on each pass. Compare passes to see the input change. The outgoing contribution joins other neurons and a shortcut before the next operation.':
   'A, B and C are possible strokes. This fish chose '+['A','B','C'][data.choice]+' on the final pass. The final pass also drives the mouth, signals, sleep and focus. Each lens gets a small random adjustment after its weighted sum.'
  updateNeuron()
 }
 function updateNeuron(keepEdges=false){
  const {input}=circuit.frames[pass.selectedIndex],j=neuron.selectedIndex
  signals=input.map((x,i)=>x*circuit.w[j*input.length+i])
  sums=circuit.frames[0].hidden.map((_,row)=>input.reduce((total,x,i)=>total+x*circuit.w[row*input.length+i],0))
  if(!keepEdges){
   source.selectedIndex=strongest(key==='Cameras'?signals.slice(0,-1):signals)[0]
   target.selectedIndex=strongest(outWeights())[0]
  }
  muted=false
  draw()
 }
 function outWeights(){
  const stride=circuit.out.length/circuit.outputs.length
  return circuit.outputs.map((_,row)=>circuit.out[row*stride+neuron.selectedIndex])
 }
 function draw(){
  const j=neuron.selectedIndex,i=source.selectedIndex,o=target.selectedIndex
  const {input,hidden}=circuit.frames[pass.selectedIndex]
  const sum=sums[j]-(muted?signals[i]:0)
  const scale=projection?1/Math.sqrt(.001+sums.reduce((s,x,k)=>s+(k===j?sum:x)**2,0)/sums.length):1
  const activation=muted?Math.tanh(sum*scale):hidden[j]
  const outgoing=outWeights().map(w=>activation*w)
  caption.textContent=(projection?'Channel ':'Neuron ')+(j+1)
  value.textContent=fmt(activation)
  graphic.replaceChildren()
  function branches(container,select,labels,values,reverse){
   const selected=select.selectedIndex
   const order=strongest(values),peak=Math.abs(values[order[0]])||1
   const list=order.slice(0,4)
   if(!list.includes(selected))list[3]=selected
   const old=container.contains(document.activeElement)
   container.replaceChildren()
   for(const [position,index] of list.entries()){
    const active=index===selected,amount=active&&muted&&!reverse?0:values[index]
    const btn=el('button',sign(amount))
    btn.type='button'
    btn.setAttribute('aria-pressed',active)
    btn.append(el('span','',labels[index]),el('strong','',fmt(amount)))
    btn.onclick=()=>{select.selectedIndex=index;select.onchange()}
    container.append(btn)
    if(active&&old)btn.focus({preventScroll:true})
    const curve=document.createElementNS(graphic.namespaceURI,'path')
    const x=reverse?100:0,y=12.5+25*position
    curve.setAttribute('d','M'+x+' '+y+' C50 '+y+' 50 50 50 50')
    curve.setAttribute('class',sign(amount))
    curve.setAttribute('stroke-width',1+3*Math.abs(amount)/peak)
    curve.setAttribute('opacity',active?1:.38)
    graphic.append(curve)
   }
  }
  branches(left,source,circuit.inputs,signals,false)
  branches(right,target,circuit.outputs,outgoing,true)
  function step(label,formula,text){
   const div=el('div','')
   div.append(el('span','',label),el('strong','',formula),el('p','',text))
   return div
  }
  const weight=circuit.w[j*input.length+i],share=outWeights()[o]
  detail.replaceChildren(
   step('1 · '+circuit.inputs[i]+' → input',fmt(input[i])+' × '+fmt(muted?0:weight)+' = '+fmt(muted?0:signals[i]),
    'Input × weight gives one contribution.'+(muted?' Original weight '+fmt(weight)+'.':'')),
   step('2 · '+caption.textContent,'Sum '+fmt(sum)+' → '+fmt(activation),
    'All '+signals.length+' contributions add up. '+(projection?'After scaling, tanh':'The tanh function')+' keeps the activation between −1 and 1.'),
   step('3 · To '+circuit.outputs[o],fmt(activation)+' × '+fmt(share)+' = '+fmt(outgoing[o]),
    'Activation × '+(projection?'attention share':'outgoing weight')+' gives this neuron’s contribution.'))
  mute.textContent=muted?'Restore input weight ('+fmt(hidden[j])+' original activation)':'Mute this input weight'
  mute.setAttribute('aria-pressed',muted)
 }
 path.onchange=()=>{
  updatePath()
  history.replaceState(null,'','#connections/'+key)
 }
 neuron.onchange=()=>updateNeuron()
 pass.onchange=()=>updateNeuron(true)
 source.onchange=()=>{muted=false;draw()}
 target.onchange=draw
 mute.onclick=()=>{muted=!muted;draw()}
 updatePath()
 const preset=circuit.outputs.indexOf(output)
 if(preset>=0&&key==='Motor'){
  pass.selectedIndex=circuit.frames.length-1
  const {hidden}=circuit.frames.at(-1)
  const stride=circuit.out.length/circuit.outputs.length
  neuron.selectedIndex=strongest(hidden.map((v,i)=>v*circuit.out[preset*stride+i]))[0]
  updateNeuron()
  target.selectedIndex=preset
  draw()
 }
}
