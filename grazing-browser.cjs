'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
async function check(browser,canvas){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 page.setDefaultTimeout(60000)
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 if(canvas)await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(name,...args){return name==='webgl'?null:get.call(this,name,...args)}
 })
 await page.goto(url+'#graze')
 await page.waitForSelector('#flank71')
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const before=await snapshot()
 for(const width of [320,1120,390]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
 }
 const result=()=>page.innerText('#result71')
 assert.match(await result(),/Own memory · meal collected.*Erased · algae scattered/)
 if(process.env.SHOTS&&!canvas)await page.screenshot({path:'/tmp/graze71.png'})
 await page.focus('#practice71');await page.keyboard.press('Home')
 assert.match(await result(),/Own memory · algae scattered.*Erased · algae scattered/)
 await page.keyboard.press('End')
 await page.selectOption('#compare71','swap')
 assert.match(await result(),/Swapped/)
 await page.selectOption('#flow71','-.14')
 await page.selectOption('#body71','3')
 await page.selectOption('#compare71','tuned')
 assert(!/NaN/.test(await page.innerText('#land71')))
 await page.click('#play71')
 await page.waitForFunction(()=>+$('frame71').value<+$('frame71').max)
 await page.waitForFunction(()=>$('play71').textContent==='Replay')
 assert.equal(before===await snapshot(),true)
 await page.click('#setup71')
 assert.equal(await page.inputValue('#graze71'),'learn')
 assert(await page.isVisible('#filmConfig71'))
 await page.selectOption('#webRule54','draw')
 assert(await page.isHidden('#filmConfig71'))
 await page.selectOption('#webRule54','pods')
 await page.evaluate(()=>{$('hold').checked=true;$('newpond').requestSubmit()})
 assert(await page.evaluate(()=>strait.basins.every(b=>b.film?.mode==='learn'&&b.film.beds.length>0&&b.cells.every(c=>c.graze))))
 await page.evaluate(()=>{
  for(let i=0;i<55;i++)Passage.advance(strait)
  render();save()
 })
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 const saved=await snapshot()
 await page.reload();await page.waitForSelector('#flank71')
 assert.equal(saved===await snapshot(),true)
 assert.match(await page.innerText('#live71'),/ripe patches/)
 await page.click('#copy71')
 assert(await page.isDisabled('#practice71'))
 assert.match(await page.innerText('#learned71'),/calibration of #/)
 assert.equal(saved===await snapshot(),true)
 assert(await page.evaluate(()=>strait.basins.every(b=>Math.abs(FoodWeb.audit(b).error)<.00001)))
 assert.equal(await page.getAttribute('#ocean','data-renderer'),canvas?'Canvas':'WebGL')
 assert.deepEqual(errors,[])
 console.log(canvas?'Canvas':'WebGL','grazing, practice, replay, mobile, live reef, food ledger and reload passed',url)
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
