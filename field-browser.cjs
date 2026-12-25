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
 await page.goto(url+'#field-school')
 await page.waitForSelector('#graduate79')
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const initial=await snapshot()
 for(const width of [320,1120,390]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
 }
 if(process.env.SHOTS&&!canvas)await page.screenshot({path:'/tmp/field79.png'})
 const initialForecast=await page.innerText('#graduate79')
 assert.equal(await page.locator('#cells79 span').count(),12)
 assert.notEqual(initialForecast,await page.innerText('#control79'))
 await page.click('#reveal79')
 assert.match(await page.innerText('#answer79'),/reached 64/)
 assert.equal(initialForecast,await page.innerText('#graduate79'))
 await page.selectOption('#case79','1')
 assert.match(await page.innerText('#answer79'),/hidden/)
 await page.click('#reveal79')
 assert.match(await page.innerText('#answer79'),/stayed below/)
 for(const mode of ['current','adaptive','murk','erased']){
  await page.selectOption('#twin79',mode)
  assert.match(await page.innerText('#control79'),/^[0-9]+\.[0-9]%$/)
 }
 await page.focus('#stroke79');await page.keyboard.press('Home')
 assert.match(await page.innerText('#answer79'),/hidden|short sight/)
 await page.selectOption('#case79','0')
 await page.click('#reset79')
 assert.equal(initialForecast,await page.innerText('#graduate79'))
 assert.equal(initial===await snapshot(),true)
 await page.click('#setup79')
 assert.equal(await page.inputValue('#travel75'),'fieldFixed')
 assert(await page.isChecked('#spurs76'))
 await page.evaluate(()=>{$('hold').checked=true;$('newpond').requestSubmit()})
 assert(await page.evaluate(()=>strait.basins.every(b=>b.imagination.travel.mode==='fieldFixed'&&b.nests.tracks)))
 await page.evaluate(()=>{
  if(strait.basins.map(b=>b.ledges.relief.forks||0).join(',')!=='1,0,0,2,0')throw Error('Missing split reefs')
  for(let i=0;i<55;i++)Passage.advance(strait)
  render();save()
 })
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 assert(await page.evaluate(()=>strait.basins.some(b=>b.imagination.travel.scored>0&&b.cells.some(c=>c.imagine.visibility?.past.at(-1)?.field?.h.length===12))))
 const saved=await snapshot()
 await page.reload();await page.waitForSelector('#graduate79')
 assert.equal(saved===await snapshot(),true)
 assert.match(await page.innerText('#live79'),/completed forecasts/)
 await page.selectOption('#labSelect34','fork78')
 await page.waitForSelector('#main78')
 await page.selectOption('#labSelect34','field79')
 assert.equal(saved===await snapshot(),true)
 assert(await page.evaluate(()=>strait.basins.every(b=>Math.abs(FoodWeb.audit(b).error)<.00001)))
 assert.equal(await page.getAttribute('#ocean','data-renderer'),canvas?'Canvas':'WebGL')
 assert.deepEqual(errors,[])
 console.log(canvas?'Canvas':'WebGL','field school, erasure, controls, replay, live inspection and save passed',url)
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
