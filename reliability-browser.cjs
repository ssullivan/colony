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
 await page.goto(url+'#learning-safety')
 await page.waitForSelector('#setup69')
 for(const width of [320,1120,390]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
 }
 if(process.env.SHOTS&&!canvas)await page.screenshot({path:'/tmp/trust69.png'})
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const before=await snapshot(),read=()=>page.innerText('#decision69')
 assert.match(await read(),/choose Rose.*choose Honey/)
 await page.selectOption('#control69','fixed')
 assert.match(await read(),/Both fish choose Rose/)
 await page.selectOption('#control69','swap')
 assert.match(await read(),/Honey felt safe 240/)
 await page.selectOption('#control69','erase')
 assert.match(await read(),/Rose is unfamiliar.*Honey is unfamiliar/)
 await page.selectOption('#control69','own')
 await page.selectOption('#lesson69','both')
 assert.match(await read(),/pass both.*choose Rose/)
 await page.selectOption('#lesson69','safe')
 await page.focus('#delay69');await page.keyboard.press('Home')
 assert.match(await read(),/Both fish choose Honey/)
 await page.selectOption('#lesson69','sting')
 assert.match(await read(),/Both fish choose Rose/)
 assert.equal(before===await snapshot(),true)
 await page.click('#setup69')
 assert.equal(await page.inputValue('#choice43'),'adaptive')
 await page.evaluate(()=>{$('hold').checked=true;$('newpond').requestSubmit()})
 assert(await page.evaluate(()=>strait.basins.every(b=>b.anemones?.mode==='adaptive'&&b.anemones.hubs&&b.anemones.season.next)))
 await page.evaluate(()=>{for(let t=0;t<50;t++)Passage.advance(strait);render();save()})
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 const saved=await snapshot()
 await page.reload();await page.waitForSelector('#setup69')
 assert.equal(saved===await snapshot(),true)
 assert.match(await page.innerText('#live69'),/long, medium and short weights/i)
 for(const k of ['reef43','tide44','trust69']){
  await page.selectOption('#labSelect34',k)
  assert(!/NaN/.test(await page.innerText('#languageLab')))
 }
 assert.equal(await page.getAttribute('#ocean','data-renderer'),canvas?'Canvas':'WebGL')
 assert.deepEqual(errors,[])
 console.log(canvas?'Canvas':'WebGL','paired history, controls, setup, live weights, saved sea and legacy panels passed',url)
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
