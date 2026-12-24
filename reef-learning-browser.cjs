'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
async function check(b,canvas){
 const page=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 page.setDefaultTimeout(60000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 if(canvas)await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(kind,...args){return kind==='webgl'?null:get.call(this,kind,...args)}
 })
 await page.goto(url+'#anemones')
 await page.waitForSelector('#give43')
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const before=await snapshot()
 const read=()=>page.locator('#risks43 .score43 span:last-child').allTextContents()
 const visit='0% · visit',skip='80% · skip'
 assert.deepEqual(await read(),[skip,visit])
 await page.click('#morphs43 button:nth-child(2)')
 await page.click('#give43')
 assert.deepEqual(await read(),[skip,skip])
 await page.selectOption('#test43','3')
 assert.deepEqual(await read(),[visit,visit])
 await page.selectOption('#test43','1')
 await page.click('#clear43')
 assert.deepEqual(await read(),[skip,visit])
 if(url.startsWith('http')){
  await page.click('#study43 summary')
  assert.equal(await page.locator('#seed43 option').count(),25)
  await page.selectOption('#seed43','4')
  assert.equal(await page.locator('#scores43 tr').count(),4)
  assert((await page.textContent('#note43')).includes('donor sea'))
 }
 for(const id of ['reef43','curious42']){
  await page.evaluate(id=>$('labSelect34').value===id||document.querySelector('[data-page='+id+']').click(),id)
  for(const width of [320,390,1120]){
   await page.setViewportSize({width,height:844})
   assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
   assert(await page.evaluate(id=>document.querySelector('#'+id+' .score43 i').offsetWidth>50,id))
  }
 }
 await page.click('#next42')
 assert.equal(await page.inputValue('#time42'),'7')
 assert.equal(await page.locator('#votes42 tr').count(),3)
 assert(before===await snapshot())
 await page.selectOption('#mode42','progress')
 await page.click('#to43')
 await page.selectOption('#mode43','learn')
 assert(await page.evaluate(()=>{
  for(let i=0;i<32;i++)Passage.advance(strait)
  render();save()
  return strait.basins.every(p=>p.anemones.beds.length===240&&p.curiosity.lessons)
 }))
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 await page.reload()
 await page.waitForSelector('#give43')
 assert.equal(await page.inputValue('#mode43'),'learn')
 assert(await page.evaluate(()=>p.t===32&&p.curiosity.mode==='progress'))
 await page.evaluate(()=>{
  $('languageLab').close();$('reset').click()
  $('choice42').value='watch';$('choice43').value='passive'
  $('hold').checked=true;$('newpond').requestSubmit()
 })
 assert(await page.evaluate(()=>strait.basins.every(p=>p.anemones.mode==='passive'&&p.curiosity.mode==='watch')))
 const renderer=await page.getAttribute('#ocean','data-renderer')
 assert.equal(renderer,canvas?'Canvas':'WebGL')
 assert.deepEqual(errors,[])
 console.log(renderer,'transfer, color specificity, controls, no drift, mobile widths, persistence and restart passed')
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
