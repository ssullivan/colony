'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
async function check(browser,canvas){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 if(canvas)await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(kind,...args){
   return kind==='webgl'?null:get.call(this,kind,...args)
  }
 })
 await page.goto(url+'#twins')
 await page.waitForSelector('#lanes40 strong')
 const before=await page.evaluate(()=>JSON.stringify(strait))
 const result=()=>page.locator('#lanes40 small').allTextContents()
 assert.deepEqual(await result(),['Alert 52%','Alert 0%','Alert 0%'])
 await page.click('#b40')
 assert.deepEqual(await result(),['Alert 0%','Alert 0%','Alert 52%'])
 await page.click('#a40')
 await page.selectOption('#erase40','both')
 assert((await result()).every(x=>x==='Alert 0%'))
 await page.selectOption('#erase40','transfer')
 assert((await result())[0]==='Alert 52%')
 await page.click('#side40')
 await page.click('#reset40')
 await page.click('#active40 summary')
 for(const mode of ['calibrated','equal','learn','mix'])await page.selectOption('#test40',mode)
 assert(before===await page.evaluate(()=>JSON.stringify(strait)))
 const fits=async()=>{
  for(const width of [320,1120]){
   await page.setViewportSize({width,height:844})
   assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
  }
 }
 await fits()
 await page.selectOption('#mode40','mix')
 await page.click('#grounds40')
 await page.click('#add39')
 assert.equal(await page.locator('#map39 g').count(),18)
 await page.selectOption('#basin39','2')
 await page.selectOption('#bed39','14')
 await fits()
 await page.evaluate(()=>{
  for(let i=0;i<18;i++)Passage.advance(strait)
  render();update();save()
 })
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 await page.reload()
 await page.waitForSelector('#lanes40 strong')
 assert(await page.evaluate(()=>strait.basins.every(b=>b.t===18&&b.warning.mode==='mix'&&b.grounds.mode==='patch')))
 await page.click('#map40')
 await page.waitForSelector('#diagram38')
 await page.click('#control38 summary')
 await page.click('#restart38')
 await page.selectOption('#warn40','calibrated')
 await page.selectOption('#ground39','quiet')
 await page.check('#hold')
 await page.evaluate(()=>$('newpond').requestSubmit())
 assert(await page.evaluate(()=>strait.basins.every(b=>b.warning.mode==='calibrated'&&b.grounds.mode==='quiet')))
 assert.deepEqual(errors,[])
 console.log('Twin probes, interventions, body map, 18 grounds, save and restart passed',canvas?'Canvas':'WebGL')
 await page.close()
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(browser,false);await check(browser,true)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
