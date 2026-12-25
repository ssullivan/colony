'use strict'
// Independent supervised observers. A decision row ends on the sender's
// current stroke. Identity only defines the split and never enters a model.
const Rosetta=(()=>{
 const n=21,h=10,k=7
 const zeros=d=>Array(d).fill(0)
 const dot=(x,y)=>{let v=0;for(let j=0;j<x.length;j++)v+=x[j]*y[j];return v}
 const add=(w,x,r)=>{for(let j=0;j<w.length;j++)w[j]+=x[j]*r}
 const sigmoid=x=>1/(1+Math.exp(-x))
 const models=['prior','current','recurrent','attention']
 function fit(rows,held,epochs=5){
  if(!rows.length||!held.length)throw Error('Both training and test senders are required')
  for(const row of [...rows,...held]){
   if(row.seq.length!==4||row.seq.some(x=>x.length!==n||!x.every(Number.isFinite))||
    row.y.length!==k||!row.y.every(a=>a===0||a===1))throw Error('Invalid observation')
  }
  let state=17929
  const rand=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296)
  const random=d=>zeros(d).map(()=>.4*(rand()-.5))
  const counts=zeros(k)
  for(const {y} of rows)add(counts,y,1)
  const prior=counts.map(v=>(v+1)/(rows.length+2))
  const bias=()=>prior.map(p=>Math.log(p/(1-p)))
  const head=d=>({w:zeros(k).map(()=>random(d)),b:bias()})
  const linear=head(n),rnn=head(h),pool=head(n)
  const input=zeros(h).map(()=>random(n)),memory=zeros(h).map(()=>random(h)),offset=zeros(h)
  const query=random(n),recency=zeros(4)
  // For a training pass, return the negative loss gradient at the input.
  function output(m,x,y,rate){
   const v=y?zeros(x.length):zeros(k)
   for(let j=0;j<k;j++){
    const p=sigmoid(m.b[j]+dot(m.w[j],x))
    if(!y){v[j]=p;continue}
    const d=y[j]-p
    add(v,m.w[j],d)
    m.b[j]+=rate*d;add(m.w[j],x,rate*d)
   }
   return v
  }
  function run(seq,y,rate){
   const current=output(linear,seq[3],y,rate)
   const states=[zeros(h)]
   for(const x of seq){
    const prev=states.at(-1)
    states.push(offset.map((b,j)=>Math.tanh(b+dot(input[j],x)+dot(memory[j],prev))))
   }
   const recurrent=output(rnn,states[4],y,rate)
   if(y){
    let g=recurrent
    // Accumulate through all four observations before changing recurrent links.
    const grads=[]
    for(let t=3;t>=0;t--){
     const prev=zeros(h)
     const d=g.map((v,j)=>v*(1-states[t+1][j]**2))
     for(let j=0;j<h;j++)add(prev,memory[j],d[j])
     grads[t]=d;g=prev
    }
    for(let t=0;t<4;t++)for(let j=0;j<h;j++){
     const r=rate*grads[t][j]
     add(input[j],seq[t],r);add(memory[j],states[t],r);offset[j]+=r
    }
   }
   // One learned query and four position biases attend over the same window.
   const scores=seq.map((x,t)=>dot(query,x)+recency[t]),peak=Math.max(...scores)
   const weights=scores.map(s=>Math.exp(s-peak)),sum=weights.reduce((a,b)=>a+b)
   const x=zeros(n)
   weights.forEach((v,t)=>add(x,seq[t],v/sum))
   const attention=output(pool,x,y,rate)
   if(y){
    const avg=dot(attention,x)
    for(let t=0;t<4;t++){
     const r=rate*weights[t]/sum*(dot(attention,seq[t])-avg)
     add(query,seq[t],r);recency[t]+=r
    }
   }
   return {prior,current,recurrent,attention}
  }
  const order=rows.slice()
  for(let pass=0;pass<epochs;pass++){
   for(let j=order.length-1;j>0;j--){
    const i=Math.floor(rand()*(j+1))
    ;[order[i],order[j]]=[order[j],order[i]]
   }
   for(const r of order)run(r.seq,r.y,.018/(pass+1))
  }
  const events=zeros(k),loss=Object.fromEntries(models.map(name=>[name,zeros(k)]))
  const bands=Array.from({length:12},()=>({n:0,events:zeros(k)}))
  for(const row of held){
   const pred=run(row.seq)
   add(events,row.y,1)
   for(const name of models)for(let j=0;j<k;j++)loss[name][j]+=(pred[name][j]-row.y[j])**2/held.length
   for(let i=0;i<12;i++)if(row.seq[3][i]>.1){bands[i].n++;add(bands[i].events,row.y,1)}
  }
  return {train:rows.length,test:held.length,counts,events,loss,bands}
 }
 function live(rows){
  const hold=r=>r.id%4===0
  return fit(rows.filter(r=>!hold(r)),rows.filter(hold))
 }
 return {models,fit,live}
})()
if(typeof module!=='undefined')module.exports=Rosetta
else if(typeof document==='undefined')self.onmessage=({data})=>{
 try{self.postMessage(Rosetta.live(data))}catch(e){self.postMessage({error:e.message})}
}
