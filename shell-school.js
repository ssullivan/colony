'use strict'
// The examiner makes the scenes. The quantity learner only receives a
// flat pixel buffer. One held shell is its only teaching signal.
const ShellSchool=(()=>{
 const Q=typeof module==='undefined'?Agency:require('./agency')
 const rng=seed=>{const m={state:seed};return ()=>Q.draw(m)}
 // The calibration set has no stars, mixed trays or perforated objects.
 // Vary aspect ratio and facing on each single-object lesson.
 function object(a,x,y,kind,rand){
  if(kind==='shell'||kind==='ring'){
   Q.disc(a,x,y,kind==='ring'?4+rand()*3:2.5+5*rand())
   if(kind==='ring')a[Math.round(y)*Q.side+Math.round(x)]=0
   return
  }
  const facing=rand()<.5?-1:1
  if(kind==='minnow'){
   // Keep the original fixed silhouette as a separate transfer test.
   for(let dx=-7;dx<=7;dx++)for(let dy=-4;dy<=4;dy++){
    if(((dx-1)/6)**2+(dy/4)**2<=1||dx<=-4&&Math.abs(dy)<=-dx-3)
     a[(Math.round(y)+dy)*Q.side+Math.round(x)+dx*facing]=1
   }
   return
  }
  const w=5+2*rand(),h=3+2*rand()
  for(let dx=-7;dx<=7;dx++)for(let dy=-7;dy<=7;dy++){
   const u=dx/w,v=dy/h
   let on
   if(kind==='fish')on=((u-.15)/.85)**2+v*v<=1||(u>=-1&&u<-.45&&Math.abs(v)<=(-u-.45)*1.8)
   else if(kind==='pebble')on=Math.abs(u)**3+Math.abs(v)**3<=1
   else if(kind==='star')on=Math.hypot(u,v)<=.78+.22*Math.cos(5*Math.atan2(v,u))
   else throw Error('Unknown object')
   if(on)a[(Math.round(y)+dy)*Q.side+Math.round(x)+dx*facing]=1
  }
 }
 const examples=['shell','fish','pebble']
 function train(seed,n=32,mixed=false){
  const eye=Q.visual(),rand=rng(seed)
  for(let i=0;i<n;i++){
   const a=Q.retina()
   object(a,39+rand(),39+rand(),mixed?examples[i%3]:'shell',rand)
   Q.touch(eye,a)
  }
  return eye
 }
 // Closest pixels to a randomly shifted centre form one solid patch.
 // Each matched pair can be painted with exactly equal total lit area.
 function patch(a,x,y,k){
  const w=Q.side,r=Math.ceil(Math.sqrt(k/Math.PI))+2,order=[]
  for(let v=Math.max(1,Math.floor(y-r));v<=Math.min(w-2,y+r);v++){
   for(let u=Math.max(1,Math.floor(x-r));u<=Math.min(w-2,x+r);u++)
    order.push([(x-u)**2+(y-v)**2,v*w+u])
  }
  order.sort((a,b)=>a[0]-b[0])
  for(let j=0;j<k;j++)a[order[j][1]]=1
 }
 function scene(seed,n,kind='spread',pixels=null){
  if(!Number.isInteger(n)||n<0||n>16)throw Error('Choose zero to sixteen shells')
  const image=Q.retina(),rand=rng(seed),w=Q.side
  const slots=Array.from({length:16},(_,i)=>i)
  for(let i=0;i<n;i++){
   const j=i+Math.floor((16-i)*rand())
   ;[slots[j],slots[i]]=[slots[i],slots[j]]
   let x=10+20*(slots[i]%4)+2*rand()-1,y=10+20*Math.floor(slots[i]/4)+2*rand()-1
   if(kind==='crowd'){x=w/2+(x-w/2)*.46;y=w/2+(y-w/2)*.46}
   if(pixels!=null)patch(image,x,y,pixels)
   else if(kind==='crowd')Q.disc(image,x,y,4+rand()*3)
   else object(image,x,y,kind==='spread'?'shell':kind==='mix'?[...examples,'star'][Math.floor(rand()*4)]:kind,rand)
  }
  return image
 }
 function match(seed,n){
  if(!Number.isInteger(n)||n<1||n>15)throw Error('Choose a pair from 1/2 to 15/16')
  const k=Math.ceil(48/n)
  const small=scene(seed,n,'spread',k*(n+1)),large=scene(seed^0x89acf,n+1,'spread',k*n)
  return [small,large]
 }
 // The examiner randomly assigns the two actions in each pair, then
 // supplies only the result of the chosen one. No counterfactual labels.
 function interventions(seed,type,pairs){
  const q=Q.mind(seed),rand=rng(seed^0x9e3779b9),events=[]
  for(let i=0;i<pairs;i++){
   const first=Q.draw(q)<.5
   for(const press of [first,!first]){
    const held=Q.hold(type,press,rand())
    Q.outcome(q,{press,trial:true},held)
    events.push({press,held,gain:Q.effect(q)})
   }
  }
  return {q,events}
 }
 // Each prediction precedes BOTH actions. The observer alone knows the
 // change point. Stable twins use the same trial order and weather.
 function switching(seed,change=true){
  const q=Q.mind(seed,null,true),rand=rng(seed^0xab83d5e7)
  const split=20+Math.floor(21*rng(seed^0x720efa91)())
  const rows=[]
  for(let i=0;i<64;i++){
   const spring=Boolean(seed%2)!==(change&&i>=split)
   const adaptive=Q.effect(q),lifetime=Q.rate(q.press)-Q.rate(q.wait)
   const fast=[Q.predict(q,false,true),Q.predict(q,true,true)]
   const row={spring,adaptive,lifetime,recent:fast[1]-fast[0],adaptiveLoss:0,lifetimeLoss:0,recentLoss:0}
   const predictions=[Q.predict(q,false),Q.predict(q,true)]
   const first=Q.draw(q)<.5
   for(const press of [first,!first]){
    const held=Q.hold(spring?'spring':'fragile',press,rand())
    row.recentLoss+=(fast[+press]-held)**2/2
    row.adaptiveLoss+=(predictions[+press]-held)**2/2
    row.lifetimeLoss+=(Q.rate(press?q.press:q.wait)-held)**2/2
    Q.outcome(q,{press,trial:true},held)
   }
   rows.push(row)
  }
  return {rows,split}
 }
 return {train,scene,match,interventions,switching}
})()
if(typeof module!=='undefined')module.exports=ShellSchool
