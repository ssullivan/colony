'use strict'

// Each expanded cell reads six different inputs. Encode each signed
// connection in one Latin-1 character, so copies, IndexedDB and JSON all
// preserve the wiring without a decoder cache or an evolving seed log.
const Mushroom=(()=>{
 const width=48,units=512,fan=6,winners=26,kinds=3,rate=1.6
 const base=32,mutations=16
 function clear(m){
  m.samples.fill(0)
  m.weights.fill(0)
 }
 function create(seed,parent=null){
  let bits=seed>>>0
  const draw=n=>n*((bits=(Math.imul(bits,1664525)+1013904223)>>>0)/4294967296)|0
  const wires=new Uint8Array(units*fan)
  function connect(i){
   const start=i-i%fan
   // Exclude the old input on mutation as well as its five neighbors.
   retry: for(;;){
    const input=draw(width)
    for(let j=start;j<start+fan;j++){
     if(wires[j]&&(wires[j]-base)%width===input)continue retry
    }
    wires[i]=base+input+width*draw(2)
    return
   }
  }
  if(parent){
   for(let j=0;j<wires.length;j++)wires[j]=parent.wires.charCodeAt(j)
   const used=new Uint8Array(units)
   for(let i=0;i<mutations;i++){
    let cell
    do{cell=draw(units)}while(used[cell])
    used[cell]=1
    connect(cell*fan+draw(fan))
   }
  }else for(let j=0;j<wires.length;j++)connect(j)
  return {wires:String.fromCharCode(...wires),weights:Array(kinds*units).fill(0),samples:[0,0,0]}
 }
 function links(m,unit){
  if(!Number.isInteger(unit)||unit<0||unit>=units)throw RangeError('Unknown expansion cell')
  return Array.from({length:fan},(_,j)=>{
   const v=m.wires.charCodeAt(unit*fan+j)-base
   return [v%width,v<width?1:-1]
  })
 }
 // Scratch space is overwritten synchronously. No returned code or
 // delayed lesson retains a reference to it.
 const signed=new Float64Array(2*width),top=new Float64Array(winners)
 function encode(m,x){
  if(x.length!==width)throw RangeError('Expected 48 mushroom body inputs')
  for(let i=0;i<width;i++){
   const v=x[i]
   if(!Number.isFinite(v))throw RangeError('Non-finite mushroom body input')
   signed[i]=v;signed[i+width]=-v
  }
  const code=Array(winners),w=m.wires
  top.fill(-Infinity)
  for(let i=0,j=0;i<units;i++,j+=fan){
   const score=signed[w.charCodeAt(j)-base]+signed[w.charCodeAt(j+1)-base]+
    signed[w.charCodeAt(j+2)-base]+signed[w.charCodeAt(j+3)-base]+
    signed[w.charCodeAt(j+4)-base]+signed[w.charCodeAt(j+5)-base]
   if(score<=top[winners-1])continue
   // A short, stable insertion list. Lower unit index wins ties.
   let k=winners-1
   while(k>0&&score>top[k-1]){
    top[k]=top[k-1];code[k]=code[k-1];k--
   }
   top[k]=score;code[k]=i
  }
  return code
 }
 function predict(m,x){
  const code=encode(m,x)
  return {code,risk:[read(m,code,0),read(m,code,1),read(m,code,2)]}
 }
 function read(m,code,kind){
  const start=units*kind
  let sum=0
  for(let j=0;j<winners;j++)sum+=m.weights[start+code[j]]
  return 1/(1+Math.exp(-sum/winners))
 }
 // Learn from the code captured at the bite. Recompute the current
 // prediction on that same code because another meal may have matured.
 const seen=new Uint32Array(units/32)
 function learn(m,code,kind,adverse,share=1){
  if(!Number.isInteger(kind)||kind<0||kind>=kinds)throw RangeError('Unknown food class')
  if(code.length!==winners)throw RangeError('Expected 26 active cells')
  seen.fill(0)
  for(let j=0;j<winners;j++){
   const i=code[j]
   if(!Number.isInteger(i)||i<0||i>=units||(seen[i>>>5]&(1<<(i&31))))
    throw RangeError('Invalid active cell')
   seen[i>>>5]|=1<<(i&31)
  }
  if(typeof adverse==='boolean')adverse=+adverse
  if(!Number.isFinite(adverse)||adverse<0||adverse>1||!Number.isFinite(share)||share<0||share>1)
   throw RangeError('Expected adverse reaction and credit in [0,1]')
  const before=read(m,code,kind)
  if(!share)return before
  const delta=rate*share*(adverse-before)
  for(let j=0;j<winners;j++){
   const i=kind*units+code[j]
   m.weights[i]=Math.max(-4,Math.min(4,m.weights[i]+delta))
  }
  m.samples[kind]+=share
  return before
 }
 return {width,units,fan,winners,kinds,rate,create,links,clear,encode,predict,learn}
})()
if(typeof module!=='undefined')module.exports=Mushroom
