'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
async function check(browser,canvas){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
 page.setDefaultTimeout(90000)
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 if(canvas)await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(name,...args){return name==='webgl'?null:get.call(this,name,...args)}
 })
 await page.goto(url+'#missing')
 await page.waitForSelector('#return57')
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const before=await snapshot()
 assert.equal(await page.inputValue('#policy56'),'map')
 assert.equal(await page.locator('#approach57 option').count(),32)
 assert.match(await page.innerText('#result56'),/5 deliveries with 4/)
 await page.click('#return57')
 assert.match(await page.innerText('#reading57'),/looks empty/)
 await page.click('#change57 [value=add]')
 assert.match(await page.innerText('#result56'),/3 deliveries with 4/)
 await page.click('#return57')
 assert.match(await page.innerText('#reading57'),/new shell/)
 await page.selectOption('#policy56','pulse')
 assert(!await page.isVisible('#record57'))
 assert.match(await page.innerText('#result56'),/4 deliveries with 5/)
 await page.locator('#nest56 details').first().locator('summary').click()
 await page.click('#mistake57')
 assert.match(await page.innerText('#result56'),/too early/)
 assert.match(await page.innerText('#reading57'),/hidden patch/)
 assert.match(await page.getAttribute('#map57','aria-label'),/1 recalled/)
 for(const width of [320,1120,390]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
  if(process.env.SHOTS&&!canvas&&width!==320){
   await page.locator('#record57').evaluate(el=>el.scrollIntoView({block:'center'}))
   await page.screenshot({path:'/tmp/rim57-'+width+'.png'})
  }
 }
 assert(before===await snapshot())
 await page.click('#build56')
 assert.equal(await page.inputValue('#nestRule56'),'map')
 assert(await page.isChecked('#surge57'))
 await page.evaluate(()=>{$('newseed').value='weave';$('hold').checked=true;$('newpond').requestSubmit()})
 assert(await page.evaluate(()=>{
  for(let t=0;t<100;t++)Passage.advance(strait)
  render();save()
  return strait.basins.every(b=>b.nests?.mode==='map'&&b.nests.wash&&b.nests.observations.looks)&&
    strait.basins.some(b=>b.cells.some(c=>c.nest.image))
 }))
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 const saved=await snapshot()
 await page.reload()
 await page.waitForSelector('#live56')
 assert.equal(saved===await snapshot(),true)
 assert.match(await page.innerText('#census56'),/Surges moved/)
 assert.equal(await page.getAttribute('#ocean','data-renderer'),canvas?'Canvas':'WebGL')
 assert.deepEqual(errors,[])
 console.log(canvas?'Canvas':'WebGL','interventions, hidden patch, activity, 32 headings, live recall, layout and reload passed',url)
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
