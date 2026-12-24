'use strict'
// Diagnostic replay. Count how much energy a successful hunt actually
// moves to the gut, including meals cut short by the death of a hunter.
const F=require('./food-web'),P=require('./passage'),D=require('./digestion'),L=require('./longevity-study.cjs')
function measure(seed,diet,end,larger){
 const w=F.enable(L.setup(seed,'long'),{flexible:diet==='contact',larger})
 const prey=F.carcass
 let captures=0,stock=0,taken=0,capped=0,pending=0,first=null,died=0,empty=0,last=0,incidental=0
 F.carcass=(p,c,n)=>{
  if(n){
   captures++;stock+=F.animal(c);taken+=n
   if(n===(larger?85:58))capped++
  }else if(c.hunter){
   died++
   if(!c.captures)empty++
   for(const q of c.gut.packets)pending+=q.organic*(1-q.steps/D.absorption)
  }
  prey(p,c,n)
 }
 try{
  const initial=w.basins.flatMap(b=>b.cells).filter(c=>c.hunter).reduce((sum,c)=>sum+c.e,0)
  for(let t=1;t<=end;t++){
   P.advance(w)
   for(const p of w.basins)if(!(Math.abs(F.audit(p).error)<1e-5))throw Error('Unbalanced intake')
   last=0
   for(const p of w.basins)for(const c of p.cells)if(c.hunter)last++
   if(!last)first??=t
  }
  incidental=w.basins.reduce((s,b)=>s+b.web.incidental,0)
  console.log({seed,diet,larger,end,initial,captures,capped,stock,taken,mean:taken/captures,died,empty,pending,first,last,incidental})
 }finally{F.carcass=prey}
}
measure(process.argv[2],process.argv[3]||'hunt',Number(process.argv[4]||2000),process.argv[5]==='larger')
