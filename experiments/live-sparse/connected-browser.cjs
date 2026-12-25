'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/../../index.html').href
async function check(browser,canvas){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 page.setDefaultTimeout(90000)
 const errors=[]
 page.on('pageerror',e=>{console.error(e.stack);errors.push(e.message)})
 if(canvas)await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(name,...args){return name==='webgl'?null:get.call(this,name,...args)}
 })
 await page.goto(url+'#sparse')
 const n=2048
 await page.waitForSelector('#preview85')
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const original=await snapshot()
 await page.click('#preview85')
 await page.waitForSelector('#layer85')
 await page.selectOption('#readout85','1')
 assert.match(await page.innerText('#signal85'),/Preview/)
 assert.equal(await snapshot()===original,true)
 await page.click('#preview85')
 await page.evaluate(()=>{
  paused=true
  for(let i=0;i<49;i++)Passage.advance(strait)
  FanoutView.refresh()
  save()
 })
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 assert(await page.evaluate(n=>strait.basins.every(b=>b.fly.association===n&&b.cells.some(c=>c.fly?.association?.brains[0].n===n)),n))
 const before=await snapshot()
 await page.click('#silence85')
 assert.match(await page.innerText('#effect85'),/silenced/)
 assert.equal(await page.locator('#outputs85 tbody tr').count(),7)
 assert.equal(await snapshot()===before,true)
 for(const width of [320,1120,390]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
 }
 await page.reload()
 await page.waitForSelector('#outputs85 tbody tr')
 assert.equal(await snapshot()===before,true)
 await page.click('#pause85')
 assert(await page.evaluate(()=>strait.basins.every(b=>b.fly.muteAssociation)))
 await page.click('#pause85')
 assert(await page.evaluate(()=>strait.basins.every(b=>!b.fly.muteAssociation)))
 await page.click('#exit21')
 assert(await page.evaluate(()=>strait.basins.every(b=>b.fly.association===2048)))
 assert.equal(await page.getAttribute('#ocean','data-renderer'),canvas?'Canvas':'WebGL')
 assert.deepEqual(errors,[])
 console.log(canvas?'Canvas':'WebGL','connected layer, mute, isolation, layout and save passed',n,url)
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
