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
 await page.goto(url+'#body-current')
 await page.waitForSelector('#setup68')
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const before=await snapshot()
 assert(await page.evaluate(()=>strait.basins.every(b=>b.hydro.optic==='split')))
 for(const width of [320,1120,390]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
 }
 if(process.env.SHOTS&&!canvas)await page.screenshot({path:'/tmp/flume68.png'})
 const result=()=>page.innerText('#transfer68')
 const power=async()=>{
  const m=(await result()).match(/sends (\d+)% to A and (\d+)% to B/)
  return Math.sign(+m[1]-m[2])
 }
 assert.equal(await power(),1)
 await page.click('#phases68 button[value="252"]')
 assert.match(await page.innerText('#read68'),/dotted line/)
 if(process.env.SHOTS&&!canvas)await page.screenshot({path:'/tmp/end68.png'})
 for(const k of ['learn','freeze','swap','split']){
  await page.selectOption('#rule68',k)
  assert.equal(await power(),k==='split'?1:k==='swap'?-1:0)
 }
 await page.selectOption('#factor68','1.30')
 assert.equal(await power(),-1)
 await page.selectOption('#factor68','.80')
 assert.equal(await power(),-1)
 assert.match(await page.innerText('#scores68'),/80.3%/)
 await page.selectOption('#factor68','1.20')
 assert.equal(await power(),1)
 await page.selectOption('#fish68','11')
 await page.focus('#time68');await page.keyboard.press('Home')
 assert.match(await page.innerText('#read68'),/current of 0.00/)
 await page.keyboard.press('End')
 assert.equal(await power(),1)
 assert(before===await snapshot())
 await page.click('#setup68')
 assert.equal(await page.inputValue('#eyes67'),'split')
 await page.evaluate(()=>{$('hold').checked=true;$('newpond').requestSubmit()})
 const credited=await page.evaluate(()=>{
  for(let t=0;t<95;t++)Passage.advance(strait)
  render();save()
  return p.cells.some(c=>c.hydro.eye.samples>=4)
 })
 assert(credited)
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 const saved=await snapshot()
 await page.reload()
 await page.waitForSelector('#setup68')
 assert.equal(await snapshot()===saved,true)
 assert.match(await page.innerText('#live68'),/Kelp comparisons/)
 await page.click('#follow68')
 await page.waitForSelector('#lock')
 assert.match(await page.innerText('#senses64'),/Forward thrust scale/)
 await page.evaluate(()=>{$('reset').click()})
 await page.selectOption('#physics64','off')
 assert(await page.isHidden('#optics67'))
 await page.selectOption('#physics64','water')
 await page.selectOption('#eyes67','off')
 await page.evaluate(()=>{$('hold').checked=true;$('newpond').requestSubmit()})
 assert(await page.evaluate(()=>strait.basins.every(b=>!b.hydro.optic)))
 assert.equal(await page.getAttribute('#ocean','data-renderer'),canvas?'Canvas':'WebGL')
 assert.deepEqual(errors,[])
 console.log(canvas?'Canvas':'WebGL','matched paths, controls, live estimates, reload and old rules passed',url)
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
