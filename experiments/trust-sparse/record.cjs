'use strict'
// New seas for the trust comparison, held out of the width pilot.
const {record}=require('../shared-sparse/record.cjs')
const fs=require('node:fs'),path=require('node:path')
const seeds=Array.from({length:6},(_,i)=>'trust-reef-'+i)
if(require.main===module){
 const dir=process.argv[2]
 if(!dir)throw Error('Provide an output directory for the recordings')
 fs.mkdirSync(dir,{recursive:true})
 for(const seed of seeds){
  const data=record(seed)
  fs.writeFileSync(path.join(dir,seed+'.json'),JSON.stringify(data))
  console.error(seed)
 }
}
module.exports={seeds}
