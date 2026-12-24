const {create,advance,merge}=require('./observatory')
const [seed='delta',days=15,count=3,control='frozen',architecture='mixed']=process.argv.slice(2)
let total
for(let i=0;i<+count;i++){
 const id=i?seed+'-'+i:seed
 const pair=create(id,control,architecture)
 const scores=advance(pair,days*100)
 total=merge(total,scores)
 console.log(id,scores.map(s=>[s.living,s.births,s.offspring,s.safe,s.meals].join('/')).join(' '))
}
console.log(JSON.stringify(total))
