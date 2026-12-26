'use strict'

// Shapes for drifting food and junk. Appearance only: nothing here holds a
// payoff, and no name or number from this file may reach a fish's brain.
// Food is smooth and regular, like living things. Junk is jagged and broken.
const FoodLooks=(()=>{
 const enabled=typeof module==='undefined'?new URLSearchParams(location.search).get('shapes')==='1':process.env.COLONY_SHAPES==='1'
 const TAU=Math.PI*2,dark=.06
 // Each shape is made of flat pieces in body space. u runs along the body,
 // v across it, both -1..1. A piece is [corners, tone]. Rims close the sides.
 function wheel(radius,n,hole,core){
  const at=(r,i)=>[r*Math.cos(i*TAU/n),r*Math.sin(i*TAU/n)],R=Array.from({length:n},(_,i)=>radius(i*TAU/n)),pieces=[],rims=[]
  for(let i=0;i<n;i++){
   const j=(i+1)%n
   pieces.push([hole?[at(hole,i),at(R[i],i),at(R[j],j),at(hole,j)]:[[0,0],at(R[i],i),at(R[j],j)],1])
   if(hole&&core!=null)pieces.push([[[0,0],at(hole,i),at(hole,j)],core])
   rims.push([at(R[i],i),at(R[j],j)])
   if(hole&&core==null)rims.push([at(hole,j),at(hole,i)])
  }
  return {pieces,rims}
 }
 function ribbon(n,center,half,tone=()=>1){
  const pieces=[],rims=[]
  const p=(i,s)=>{const u=-1+2*i/n;return [u,center(u)+s*half(u)]}
  for(let i=0;i<n;i++){
   pieces.push([[p(i,-1),p(i+1,-1),p(i+1,1),p(i,1)],tone(i,n)])
   rims.push([p(i,-1),p(i+1,-1)],[p(i+1,1),p(i,1)])
  }
  rims.push([p(0,1),p(0,-1)],[p(n,-1),p(n,1)])
  return {pieces,rims}
 }
 // Ear clipping for the broken outlines. Corners are listed counterclockwise.
 function outline(points){
  const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
  const area=points.reduce((s,p,i)=>{const q=points[(i+1)%points.length];return s+p[0]*q[1]-q[0]*p[1]},0)
  const ring=area<0?points.slice().reverse():points.slice(),pieces=[]
  const rims=ring.map((p,i)=>[p,ring[(i+1)%ring.length]]),left=ring.slice()
  while(left.length>3){
   const k=left.findIndex((b,i)=>{
    const a=left.at(i-1),c=left[(i+1)%left.length]
    return cross(a,b,c)>1e-9&&!left.some(p=>p!==a&&p!==b&&p!==c&&cross(a,b,p)>=0&&cross(b,c,p)>=0&&cross(c,a,p)>=0)
   })
   if(k<0)throw Error('Outline crosses itself')
   pieces.push([[left.at(k-1),left[k],left[(k+1)%left.length]],1]);left.splice(k,1)
  }
  pieces.push([left,1])
  return {pieces,rims}
 }
 const join=(...shapes)=>({pieces:shapes.flatMap(s=>s.pieces),rims:shapes.flatMap(s=>s.rims)})
 const oval=u=>Math.sqrt(Math.max(.02,1-u*u)),flat=()=>0
 const petals=(n,depth)=>a=>1-depth+depth*Math.cos(n*a)
 const spots=(shape,list)=>({...shape,marks:list.map(([x,y,r])=>Array.from({length:6},(_,i)=>[x+r*Math.cos(i*TAU/6),y+r*Math.sin(i*TAU/6)]))})
 const move=(shape,f)=>({pieces:shape.pieces.map(([p,t])=>[p.map(f),t]),rims:shape.rims.map(p=>p.map(f))})
 const box=(a,b,c,d)=>outline([[a,b],[c,b],[c,d],[a,d]])
 const bands=(i,n)=>Math.floor(i*7/n)%2?dark:1
 // name, food?, length, height, thickness, color, shape, held back?
 const rows=[
  ['Pearl',1,5.5,5.5,4,[.9,.92,1],wheel(()=>1,12)],
  ['Hoop',1,7,7,1.8,[.4,1,.85],wheel(()=>1,14,.56)],
  ['Banded rod',1,10,3.6,2.4,[.7,1,.4],ribbon(14,flat,u=>Math.abs(u)>.9?.75:1,bands)],
  ['Sea star',1,8,8,1.8,[1,.5,.35],wheel(petals(5,.36),20)],
  ['Bell',1,7,7,3,[.85,.6,1],join(move(ribbon(6,flat,u=>Math.sqrt(Math.max(.02,1-((u+1)/2)**2))),([u,v])=>[(u+1)/2,v]),box(-1,-.72,.02,-.5),box(-1,-.11,.02,.11),box(-1,.5,.02,.72))],
  ['Bean',1,8,5,3,[1,.75,.3],ribbon(8,u=>-.32+.62*u*u,u=>.6*oval(u))],
  ['Clover',1,7,7,1.8,[.45,1,.45],wheel(petals(4,.3),16,.28,dark)],
  ['Spotted egg',1,8,6,3.2,[1,.9,.55],spots(ribbon(10,flat,oval),[[.45,.32,.19],[-.4,.4,.2],[.02,-.45,.2],[-.58,-.25,.18],[.55,-.32,.17]])],
  ['Ribbon worm',1,13,5,1.6,[1,.55,.75],ribbon(12,u=>.66*Math.sin(u*4.7),()=>.3)],
  ['Bead chain',1,11,4,3,[.5,.8,1],join(...[-.67,0,.67].map(x=>move(wheel(()=>1,8),([u,v])=>[x+.34*u,v])))],
  // Held back. Do not put these in any sea used for training.
  ['Hollow star',1,8,8,1.8,[1,.8,.6],wheel(petals(5,.36),20,.27),1],
  ['Banded egg',1,8,6,3.2,[.75,.9,.5],ribbon(14,flat,oval,bands),1],
  ['Crescent',1,8,8,1.8,[.95,1,.6],move(ribbon(12,flat,u=>.32*oval(u)),([u,v])=>{const a=u*2.05,r=.7+v;return [-r*Math.cos(a),r*Math.sin(a)]}),1],
  ['Daisy',1,8,8,1.6,[1,.7,.95],wheel(petals(8,.26),32,.24,dark),1],
  ['Flake',0,7,7,1.2,[.8,.85,.7],outline([[1,.25],[.1,.35],[-.15,1],[-.45,.3],[-1,.5],[-.7,-.75],[-.05,-.4],[.25,-1],[.75,-.8],[.45,-.15]])],
  ['Splinter',0,12,3.6,1.6,[.9,.7,.45],outline([[1,.2],[.2,.5],[.1,.15],[-.7,1],[-1,-.3],[-.3,-.35],[-.1,-1],[.5,-.2]])],
  ['Cracked plate',0,8,6,1.2,[.7,.8,1],join(outline([[.95,.85],[.25,.9],[.05,.4],[.3,.05],[0,-.4],[.2,-.95],[.7,-1]]),outline([[0,.92],[-.8,1],[-1,-.7],[-.05,-.93],[-.25,-.38],[.05,.05],[-.2,.42]]))],
  ['Shard',0,7,6,1.4,[.6,1,.8],outline([[1,-.6],[-.9,.95],[-.55,-.9]])],
  ['Torn leaf',0,10,6,1,[.6,.9,.35],outline([[1,0],[.5,.65],[.3,.1],[0,.95],[-.35,.2],[-.75,.7],[-1,-.1],[-.4,-.85],[-.2,-.2],[.3,-.8]])],
  ['Elbow',0,8,8,1.6,[.85,.8,.75],outline([[-.9,-1],[-.35,-.9],[-.3,.3],[1,.35],[.8,1],[-1,.85]]),1],
  ['Broken hoop',0,8,8,1.6,[.75,.95,.9],outline([[.7,.7],[0,1],[-.75,.65],[-1,-.1],[-.6,-.85],[.1,-1],[.35,-.6],[-.3,-.45],[-.5,0],[-.3,.45],[.3,.4]]),1]]
 function build([name,food,L,H,T,rgb,shape,held],id){
  const points=[],faces=[],add=(p,w)=>points.push([p[0]*L/2,p[1]*H/2,w*T/2])-1
  function piece(p,w,tone){
   const at=p.map(q=>add(q,w))
   for(let i=2;i<at.length;i++)faces.push([at[0],at[i-1],at[i],tone])
  }
  for(const side of [-1,1]){
   for(const [p,tone] of shape.pieces)piece(p,side,tone)
   for(const p of shape.marks||[])piece(p,side*1.08,dark)
  }
  for(const [a,b] of shape.rims){
   const [i,j,k,l]=[add(a,-1),add(b,-1),add(b,1),add(a,1)]
   faces.push([i,j,k,.72],[i,k,l,.72])
  }
  return {id,name,food:!!food,held:!!held,length:L,height:H,rgb,points,faces}
 }
 const list=rows.map(build)
 const choices=food=>list.filter(k=>k.food===food&&!k.held).map(k=>k.id)
 const food=Object.freeze(choices(true)),junk=Object.freeze(choices(false))
 function draw(s){s.state=(Math.imul(s.state,1664525)+1013904223)>>>0;return s.state/4294967296}
 // Private random stream, so adding looks moves no other draw in the sea.
 function enable(p){
  p.looks??={state:(p.state^0x6f0d10c5)>>>0}
  dress(p)
  return p
 }
 // Give each new particle one lasting look: shape, size and tumble.
 // Copepods, mysids, buds, fruit and minerals keep their present forms.
 function dress(p){
  const s=p.looks
  if(!s)return
  for(const f of p.food)if(f.look==null&&!f.pod&&f.bud==null&&f.orchard==null&&!f.mineral){
   f.look=food[Math.floor(draw(s)*food.length)]
   f.scale=2**(1.6*draw(s)-.8);f.a=draw(s)*TAU;f.pitch=1.2*draw(s)-.6;f.roll=draw(s)*TAU
  }
 }
 return {enabled,list,food,junk,enable,dress}
})()
if(typeof module!=='undefined')module.exports=FoodLooks
