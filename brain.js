'use strict'

;(()=>{
 const byId=id=>document.getElementById(id)
 function drawFish(){
  let rays='',web=''
  for(let i=0;i<11;i++){
   const t=i/10
   rays+='<path d="M343 102Q370 '+(95+14*t)+' '+(394+19*(2*t-1)**2)+' '+(58+86*t)+' M'+(129+126*t)+' '+(54+19*t*t)+' L'+(162+64*t)+' '+(18+28*t*t)+'"/>'
  }
  byId('rays').innerHTML=rays
  const paths=['73 102 100 83 125 90 140 71 166 84 190 71 212 89 255 96 293 100 346 103',
   '100 83 121 69 140 71 155 60 190 71 228 78 255 96',
   '100 83 116 106 125 90 149 106 166 84 180 100 212 89 235 116 293 100',
   '116 106 149 106 171 121 180 100 192 112 212 89 228 78',
   '121 69 125 90 166 84 155 60','140 71 149 106 180 100 190 71',
   '149 106 125 122 137 137','171 121 192 112 235 116 212 136']
  const points=new Set()
  for(const path of paths){
   web+='<path d="M'+path+'" stroke="#a7fbe7" stroke-opacity=".68" stroke-width="1"/>'
   for(const pair of path.match(/\d+ \d+/g))points.add(pair)
  }
  let i=0
  for(const point of points){
   const [x,y]=point.split(' '),pos=' cx="'+x+'" cy="'+y+'"'
   if(++i%3===0)web+='<circle'+pos+' r="12" fill="url(#glow)"/>'
   web+='<circle'+pos+' r="'+(i%3===0?3:1.9)+'" fill="'+(i%3===0?'#fff0bf':'#befff6')+'"/>'
  }
  byId('neurons').innerHTML=web
 }
 const art={
  senses:['#93e4df','<path d="M3 20Q20-4 37 20Q20 44 3 20Z"/><circle cx="20" cy="20" r="8"/><circle cx="20" cy="20" r="3" fill="currentColor"/><path d="M20 3V6M20 34V37M7 7L10 10M7 33L10 30M33 7L30 10M33 33L30 30"/>'],
  memory:['#e3c399','<path d="M7 17L17 7L31 12L34 26L20 34L7 29Z M7 17L20 20L31 12M17 7L20 20L34 26M7 29L20 20V34"/>'+[[7,17],[17,7],[31,12],[34,26],[20,34],[7,29],[20,20]].map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="3.3" fill="#15383e"/>').join('')],
  workspace:['#a3c6ff','<path d="M3 14L20 5L37 14L20 23Z M3 20L20 29L37 20M3 26L20 35L37 26M11 14L20 9L29 14L20 19Z"/><circle cx="20" cy="14" r="1.5" fill="currentColor"/>'],
  reflection:['#beb6ff','<path d="M10 9A15 15 0 0 1 35 20M30 31A15 15 0 0 1 5 20M5 14L10 9L15 14M25 26L30 31L35 26 M11 20A9 9 0 0 1 29 20A9 9 0 0 1 11 20"/><circle cx="20" cy="20" r="3" fill="currentColor"/>'],
  action:['#ffb29c','<path d="M4 18C13 18 23 9 36 5Q28 21 36 35C23 31 13 22 4 22M8 20H32M10 20L32 11M10 20L32 29M4 13L11 11M4 27L11 29"/>'],
  learning:['#aee5a9','<path d="M4 34H36 M7 27Q17 29 20 18Q24 7 34 7 M7 12Q17 9 20 18Q24 28 34 28" /><circle cx="20" cy="18" r="3" fill="#15383e"/><path d="M28 3L35 7L32 13M28 24L35 28L29 31"/>']
 }
 const atlas={...BrainAtlas,connections:{
  title:'Neural connections',metric:'Recorded stroke · '+BrainSample.type+' #'+BrainSample.id+' · Tick '+BrainSample.tick,
  summary:'A weight sets how strongly one connection carries a signal. The activation is the value the neuron sends on this pass.'
 },anatomy:{
  title:'Body map',
  summary:'Choose a part of the fish to explore its connection to the model. The brain marker represents the controller as a whole. It doesn’t locate individual neurons.'
 }}
 const parents=new Map([['anatomy','root'],['connections','root']])
 for(const [id,node] of Object.entries(atlas)){
  for(const child of node.children||[])parents.set(child,id)
 }
 function el(tag,cls,text){
  const element=document.createElement(tag)
  if(cls)element.className=cls
  if(text)element.textContent=text
  return element
 }
 function link(id,text,cls){
  const a=el('a',cls,text)
  a.href='#'+encodeURIComponent(id)
  return a
 }
 function path(id){
  const ids=[id]
  while(parents.has(id))ids.unshift(id=parents.get(id))
  return ids
 }
 function card(id,index){
  const node=atlas[id],section=path(id)[1]
  const [tone,icon]=art[section]||art.memory
  const li=el('li'),a=link(id,'','card')
  a.style.setProperty('--tone',tone)
  const line=el('div','topline')
  line.setAttribute('aria-hidden','true')
  line.innerHTML='<svg class="symbol" viewBox="0 0 40 40">'+icon+'</svg>'
  line.append(el('span','number',String(index+1).padStart(2,'0')),el('span','arrow','↗'))
  a.append(line,el('strong','',node.label||node.title),el('p','',node.summary))
  const metric=el('div','metric')
  if(node.status)metric.append(el('span','status',node.status))
  if(node.metric)metric.append(node.metric)
  a.append(metric)
  li.append(a)
  return li
 }
 // Surface location and offset pin location, in the fish illustration's viewBox.
 const regions=[
  ['vision','Eyes',73,102,51,48],
  ['jaw','Mouth',41,114,25,151],
  ['reflection','Brain',124,80,135,27],
  ['body','Gills',103,112,107,159],
  ['digestion','Gut',180,132,193,173],
  ['touch','Flank',238,108,276,153],
  ['transmit','Light display',275,88,283,40],
  ['swimming','Tail',362,104,402,101]
 ]
 function bodyMap(ids,intro){
  const full=ids.at(-1)==='anatomy'
  const ancestry=full?previous:ids
  const areas=ancestry.map(id=>atlas[id].body).reverse().find(Boolean)||[]
  const pins=byId('pins'),key=byId('bodyKey'),lines=byId('markers')
  pins.replaceChildren();key.replaceChildren();lines.replaceChildren()
  document.body.classList.toggle('map',full)
  document.body.classList.toggle('located',areas.length>0)
  if(!full&&ids.at(-1)!=='connections'){
   const open=link('anatomy','Explore the body →','explore')
   if(areas.length){
    const names=regions.filter(([id])=>areas.includes(id)).map(([,name])=>name)
    open.append(el('span','',names.join(' · ')))
   }
   intro.append(open)
  }
  for(const [i,[id,name,x,y,px,py]] of regions.entries()){
   const selected=areas.includes(id)
   if(!full&&!selected)continue
   const marker=document.createElementNS(lines.namespaceURI,'g')
   marker.innerHTML=(full?'<path d="M'+x+' '+y+' L'+px+' '+py+'"/>':'')+
    '<circle cx="'+x+'" cy="'+y+'" r="9"/><circle cx="'+x+'" cy="'+y+'" r="3"/>'
   if(!full){lines.append(marker);continue}
   const spot=document.createElementNS(lines.namespaceURI,'a')
   spot.setAttribute('href','#'+id)
   spot.setAttribute('tabindex','-1')
   spot.append(marker)
   lines.append(spot)
   const number=String(i+1),pin=link(id,number,'pin'),item=link(id,'','region')
   const label=atlas[id].title
   pin.setAttribute('aria-label',name+' — '+label)
   pin.title=name+' — '+label
   pin.style.left=px/440*100+'%'
   pin.style.top=py/198*100+'%'
   const description=el('span','',name)
   description.append(el('small','',label))
   item.append(el('span','badge',number),description)
   for(const target of [pin,item,spot]){
    target.classList.toggle('related',selected)
    for(const event of ['pointerenter','pointerleave','focus','blur']){
     target.addEventListener(event,()=>{
      const on=event==='pointerenter'||event==='focus'
      for(const pair of [pin,item,marker])pair.classList.toggle('lit',on)
     })
    }
   }
   pins.append(pin);key.append(item)
  }
 }
 let previous=[]
 function render(event){
  let id
  try{id=decodeURIComponent(location.hash.slice(1))||'root'}catch{}
  let circuit,output
  if(id?.startsWith('connections/'))[id,circuit,output]=id.split('/')
  if(!Object.hasOwn(atlas,id)){
   history.replaceState(null,'','#root')
   id='root'
  }
  const node=atlas[id],isRoot=id==='root',ids=path(id)
  document.title=node.title+' · Colony brain atlas'
  document.body.classList.toggle('sub',!isRoot)
  document.body.classList.toggle('tracing',id==='connections')
  const trail=byId('trail'),intro=byId('intro'),content=byId('content')
  trail.replaceChildren();intro.replaceChildren();content.replaceChildren()
  if(!isRoot){
   const crumbs=el('div','crumbs'),up=link(parents.get(id),'↑ Up one level','up')
   up.setAttribute('aria-label','Up to '+atlas[parents.get(id)].title)
   for(const key of ids){
    if(crumbs.childNodes.length){
     const separator=el('span','','/')
     separator.setAttribute('aria-hidden','true')
     crumbs.append(separator)
    }
    if(key!==id)crumbs.append(link(key,atlas[key].title))
    else{
     const current=el('span','',node.title)
     current.setAttribute('aria-current','page')
     crumbs.append(current)
    }
   }
   trail.append(up,crumbs)
  }
  if(node.metric||node.status){
   const meta=el('div','meta')
   if(node.status)meta.append(el('span','status',node.status))
   if(node.metric)meta.append(node.metric)
   intro.append(meta)
  }
  const title=el('h1','',node.title)
  title.tabIndex=-1
  intro.append(title,el('p','',node.summary))
  bodyMap(ids,intro)
  if(id==='connections'){
   BrainConnections(content,circuit,output)
  }else{
   const branch=ids[1]
   const outputs={focus:'Left focus',jaw:'Jaw',bite:'Jaw',handling:'Grip',rest:'Sleep',transmit:'Light power',swimming:'A · Thrust'}
   const route=outputs[id]?'Motor/'+encodeURIComponent(outputs[id]):ids.includes('vision')?'Cameras':ids.includes('ssm')?'SSM':ids.includes('sparse')?'Sparse':
    ['senses','action'].includes(branch)?'Motor':['memory','workspace'].includes(branch)?'GRU':'Loop'
   const a=link('connections','Trace a connection →','trace')
   a.href+='/'+route
   intro.append(a)
   if(ids.includes('vision')){
    const experiment=id==='visual-cortex'
    const live=el('a','trace',experiment?'Open cortex lab ↗':'Open live cameras ↗')
    live.href=experiment?'./index.html?cortex=hybrid#vision-lab':'./index.html#eyes'
    intro.append(live)
   }
  }
  if(node.children?.length){
   const heading=el('div','heading')
   heading.append(el('h2','',isRoot?'One stroke':'Components'),el('span','','Choose a component to explore'))
   const items=el(isRoot?'ol':'ul',isRoot?'nodes flow':'nodes')
   for(const [i,child] of node.children.entries())items.append(card(child,i))
   content.append(heading,items)
  }
  if(node.details?.length){
   const notes=el('div','notes')
   for(const item of node.details){
    const section=el('section')
    section.append(el('h2','',item.title),el('p','',item.text))
    notes.append(section)
   }
   content.append(notes)
  }
  if(node.sources?.length){
   const sources=el('div','sources')
   sources.append(el('span','','Source files'))
   for(const item of node.sources){
    const a=el('a','',item.label)
    a.href=item.href
    sources.append(a)
   }
   content.append(sources)
  }
  if(event){
   const last=previous[ids.length]
   const index=previous[ids.length-1]===id?node.children?.indexOf(last):-1
   const card=index>=0?content.querySelectorAll('.card')[index]:null
   window.scrollTo(0,0)
   ;(card||title).focus({preventScroll:true})
   if(card)card.scrollIntoView({block:'nearest'})
  }
  previous=ids
 }
 drawFish()
 addEventListener('hashchange',render)
 render()
})()
