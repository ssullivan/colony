'use strict'
const {dataset,score}=require('./release-study.cjs'),fs=require('node:fs')
const cases=[],gains=[],mistakes=[]
for(const row of dataset().test)score(row,e=>{
 const {personal:p,fixed:f,y}=e
 if(p.pick===f.pick)return
 if(!y[p.pick][0]&&y[f.pick][0])gains.push(e)
 if(y[p.pick][0]&&!y[f.pick][0])mistakes.push(e)
})
for(const [rows,k] of [[gains,2],[gains,6],[gains,7],[gains,-1],[mistakes,-1]]){
 const options=rows.filter(e=>(k<0||e.personal.pick===k)&&!cases.some(c=>c.seed===e.seed&&c.id===e.id))
 const strength=e=>Math.max(...e.x.slice(0,14))
 options.sort((a,b)=>strength(b)-strength(a))
 const {personal,fixed,flat,...view}=options[0]
 console.log(view.id,view.seed,view.prior,personal.pick,fixed.pick,view.y[personal.pick],view.y[fixed.pick])
 cases.push(view)
}
fs.writeFileSync('release-examples.js',"'use strict'\nconst ReleaseExamples="+JSON.stringify(cases)+"\nif(typeof module!=='undefined')module.exports=ReleaseExamples\n")
