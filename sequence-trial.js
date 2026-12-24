'use strict'
// The examiner owns the tray and the correct answers. An event delivers
// only two local images and a mouth contact. Hidden events send nothing.
const SequenceTrial=(()=>{
 const R=typeof module==='undefined'?Sequence:require('./sequence')
 const K=typeof module==='undefined'?ShellSchool:require('./shell-school')
 const Q=typeof module==='undefined'?Agency:require('./agency')
 const ways={group:'One glance',stream:'One by one',carry:'Mouth contacts',mixed:'Mixed objects',
  move:'A second look',take:'Visible loss',hidden:'Hidden loss'}
 function trial(brain,seed,n,way,erase=false){
  if(!Object.hasOwn(ways,way)||!Number.isInteger(n)||n<1||n>12)throw Error('Unknown tray or quantity')
  const rng={state:seed},events=[]
  const view=(size,kind)=>size?K.scene((Q.draw(rng)*4294967296)>>>0,size,kind):empty
  const empty=Q.retina()
  let amount=0,truth=0
  function event(label,count,before=empty,after=empty,touch=false,hidden=false){
   if(!hidden)amount=R.step(brain,erase?0:amount,touch,before,after)
   truth+=count
   events.push({label,before,after,touch,hidden,amount,truth})
  }
  if(way==='group')event('A group of starfish appears',n,empty,view(n,'star'))
  if(way==='stream')for(let i=0;i<n;i++)event('One minnow enters',1,empty,view(1,'minnow'))
  if(way==='carry')for(let i=0;i<n;i++)event('A piece leaves the mouth',1,empty,empty,true)
  if(way==='mixed'){
   for(let i=0;i<n;i++){
    if(i%3===0)event('A pebble rolls in',1,empty,view(1,'pebble'))
    if(i%3===1)event('A shell leaves the mouth',1,empty,empty,true)
    if(i%3===2)event('A starfish enters',1,empty,view(1,'star'))
   }
  }
  if(way==='move'){
   const tray=view(n,'spread')
   event('Shells appear',n,empty,tray)
   event('The shells shift position',0,tray,view(n,'spread'))
  }
  if(way==='take'||way==='hidden'){
   for(let i=0;i<=n;i++)event('A piece leaves the mouth',1,empty,empty,true)
   if(way==='take')event('One shell rolls away',-1,view(1,'spread'))
   else event('A shell leaves out of sight',-1,empty,empty,false,true)
  }
  return events
 }
 return {ways,trial}
})()
if(typeof module!=='undefined')module.exports=SequenceTrial
