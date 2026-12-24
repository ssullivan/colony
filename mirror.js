'use strict'

// Learn from the onset of a curl in one's own body. For a neighbor,
// only two visible poses and the viewer's own pressure sense are inputs.
const Mirror=(()=>{
 const D=typeof module==='undefined'?Dialect:require('./dialect')
 const modes={delay:'Wait only',body:'Any curl',pulse:'Ripple only',motion:'Second look',both:'Motion + ripple'}
 const zero=()=>({n:0,hits:0})
 function memory(){
  return {bins:Array.from({length:4},zero),pending:null,samples:0,watched:0,lost:0,last:null}
 }
 function enable(w,mode){
  if(mode!=='off'&&!Object.hasOwn(modes,mode))throw Error('Unknown observation rule')
  for(const p of w.basins){
   const s=p.anemones
   if(mode!=='off'&&(!p.lateral||s?.mode!=='faces'))throw Error('Enable recognition and ripple sense first')
   if(!s)continue
   delete s.follow
   if(mode!=='motion')delete s.fins
   if(mode==='off')delete s.mirror
   else s.mirror=mode
   for(const c of p.cells){
    const m=c.anemone.context.mirror
    if(m)m.pending=null
   }
  }
 }
 function snap(c){
  const pulse=c.lateral.last
  return pulse?.age===c.age-1&&pulse.band===1
 }
 function remember(m,held,ripple,ache){
  const b=m.bins[Number(held)*2+Number(ripple)]
  b.n++;b.hits+=Number(ache);m.samples++
 }
 function learn(c,previous,awake,tail){
  const ctx=c.anemone.context
  if(!awake){if(ctx.mirror)ctx.mirror.pending=null;return}
  const held=c.anemone.bend===1
  if(!held&&!ctx.mirror?.pending)return
  const m=ctx.mirror??=memory()
  const a=m.pending
  if(a&&a.age+1===c.age){
   remember(m,held,a.ripple,a.ache)
   if(tail!=null)D.own(ctx,tail,held,a.ache)
  }
  m.pending=held&&previous<1?{age:c.age,ripple:snap(c),ache:c.lateral.skin>.15}:null
 }
 // A prior of one ordinary warning. Missing sight is not evidence of
 // relaxation. Preserve the original warning if the next pose was lost.
 function estimate(m,mode,held,ripple){
  let n=0,hits=0
  if(mode!=='delay'&&held!=null)for(let i=0;i<4;i++){
   if((mode==='motion'||mode==='both')&&Boolean(i&2)!==held)continue
   if((mode==='pulse'||mode==='both')&&Boolean(i&1)!==ripple)continue
   n+=m.bins[i].n;hits+=m.bins[i].hits
  }
  return {value:(.8+hits)/(1+n),n}
 }
 function record(ctx,mode,held,ripple,k,age){
  const m=ctx.mirror??=memory()
  const scores=Object.fromEntries(Object.keys(modes).map(key=>[key,estimate(m,key,held,ripple)]))
  m.watched++;if(held==null)m.lost++
  m.last={k,age,ripple,held,mode,scores}
  return scores[mode].value
 }
 return {modes,memory,enable,snap,learn,remember,estimate,record}
})()
if(typeof module!=='undefined')module.exports=Mirror
