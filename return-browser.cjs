'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
async function check(browser,canvas){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 page.setDefaultTimeout(90000)
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 if(canvas)await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(name,...args){return name==='webgl'?null:get.call(this,name,...args)}
 })
 await page.goto(url+'#homecoming')
 await page.waitForSelector('#setup66')
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const before=await snapshot()
 assert(await page.evaluate(()=>strait.basins.every(b=>b.navigation.outcomes)))
 for(const width of [320,1120,390]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
 }
 if(process.env.SHOTS&&!canvas)await page.screenshot({path:'/tmp/return66.png'})
 const result=()=>page.innerText('#choice66')
 assert.deepEqual(await page.locator('#results66 b').allTextContents(),['287 / 288','143 / 288','0 / 288'])
 assert.match(await result(),/left site/)
 await page.click('#controls66 button[value=swapped]')
 assert.match(await result(),/right site/)
 await page.selectOption('#side66','1')
 assert.match(await result(),/left site/)
 await page.selectOption('#subject66','11')
 await page.focus('#tick66');await page.keyboard.press('Home')
 assert.match(await result(),/Released/)
 await page.keyboard.press('End')
 await page.click('#inspect66')
 await page.waitForSelector('#animal24')
 assert(before===await snapshot())
 await page.selectOption('#labSelect34','return66')
 await page.click('#setup66')
 assert.equal(await page.inputValue('#sites66'),'learn')
 await page.evaluate(()=>{$('hold').checked=true;$('newpond').requestSubmit()})
 const credited=await page.evaluate(()=>{
  for(let t=0;t<110;t++)Passage.advance(strait)
  render();save()
  return p.cells.some(c=>c.places.cells?.w.taste.some(Boolean))
 })
 assert(credited)
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 const saved=await snapshot()
 await page.reload()
 await page.waitForSelector('#setup66')
 assert.equal(await snapshot()===saved,true)
 assert.match(await page.innerText('#live66'),/positive and/)
 await page.click('#inspect66')
 assert.match(await page.innerText('#records24'),/Meal · [+-]/)
 await page.selectOption('#labSelect34','return66')
 await page.click('#setup66')
 await page.selectOption('#sites66','original')
 await page.evaluate(()=>{$('hold').checked=true;$('newpond').requestSubmit()})
 assert(await page.evaluate(()=>strait.basins.every(b=>!b.navigation.outcomes)))
 assert.equal(await page.getAttribute('#ocean','data-renderer'),canvas?'Canvas':'WebGL')
 assert.deepEqual(errors,[])
 console.log(canvas?'Canvas':'WebGL','return replay, transfer, layout, live lessons, reload and old rules passed',url)
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
