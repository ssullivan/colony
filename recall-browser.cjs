'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
async function check(browser,canvas){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 const errors=[]
 page.setDefaultTimeout(60000)
 page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
 if(canvas)await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(name,...args){return name==='webgl'?null:get.call(this,name,...args)}
 })
 await page.goto(url+'#out-of-sight')
 await page.waitForSelector('#own74')
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const initial=await snapshot()
 for(const width of [320,1120,390]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
 }
 assert.match(await page.innerText('#explain74'),/2.3 units.*43.2 units/)
 if(process.env.SHOTS&&!canvas)await page.screenshot({path:'/tmp/recall74.png'})
 const jump=async n=>page.click('#jumps74 button:nth-child('+n+')')
 await jump(1);assert.equal(await page.innerText('#statusOwn74'),'First glimpse')
 await jump(2);assert.equal(await page.innerText('#statusOther74'),'Escaping')
 await jump(4);assert.equal(await page.innerText('#statusOwn74'),'Meal collected')
 await page.check('#gone74');await jump(4)
 assert.equal(await page.innerText('#statusOwn74'),'Gave up')
 await page.uncheck('#gone74')
 for(const mode of ['reflex','spin','stale','erase']){
  await page.selectOption('#twin74',mode)
  assert(!/NaN|undefined/.test(await page.innerText('#explain74')))
 }
 await page.locator('#return74 details summary').first().click()
 await page.selectOption('#body74','1')
 await page.selectOption('#twin74','resetTrust')
 await page.selectOption('#past74','lost')
 await page.check('#gone74')
 assert.match(await page.innerText('#lesson74'),/searched for 10 strokes.*searched for 12/)
 await page.uncheck('#gone74')
 await page.selectOption('#body74','5');await page.selectOption('#water74','-.32')
 await page.selectOption('#patch74','1');await page.selectOption('#turn74','-1')
 await page.click('#play74')
 await page.waitForFunction(()=>+$('frame74').value<+$('frame74').max)
 await page.waitForFunction(()=>$('play74').textContent==='Replay')
 assert.equal(initial===await snapshot(),true)
 await page.click('#setup74')
 assert.equal(await page.inputValue('#graze71'),'recall')
 await page.evaluate(()=>{$('hold').checked=true;$('newpond').requestSubmit()})
 assert(await page.evaluate(()=>strait.basins.every(b=>b.film.mode==='recall'&&b.film.beds.length)))
 await page.evaluate(()=>{
  for(let i=0;i<55;i++)Passage.advance(strait)
  render();save()
 })
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 assert(await page.evaluate(()=>strait.basins.some(b=>b.cells.some(c=>c.graze.recall))))
 const saved=await snapshot()
 await page.reload();await page.waitForSelector('#own74')
 assert.equal(saved===await snapshot(),true)
 assert(await page.isVisible('#inspect74'))
 await page.selectOption('#labSelect34','land71')
 await page.click('#copy71')
 assert.match(await page.innerText('#learned71'),/Remember the patch/)
 await page.selectOption('#labSelect34','return74')
 assert.equal(saved===await snapshot(),true)
 assert(await page.evaluate(()=>strait.basins.every(b=>Math.abs(FoodWeb.audit(b).error)<.00001)))
 assert.equal(await page.getAttribute('#ocean','data-renderer'),canvas?'Canvas':'WebGL')
 assert.deepEqual(errors,[])
 console.log(canvas?'Canvas':'WebGL','turn, removal, controls, replay, live inspection and save passed',url)
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
