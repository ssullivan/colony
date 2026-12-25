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
 await page.goto(url+'#nudge')
 await page.waitForSelector('#spawn60')
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const before=await snapshot()
 const read=id=>page.innerText('#'+id)
 for(const width of [320,1120,390]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
  if(process.env.SHOTS&&!canvas&&width!==320){
   await page.locator('#nudge60').evaluate(el=>el.scrollIntoView({block:'start'}))
   await page.screenshot({path:'/tmp/nudge60-'+width+'.png'})
  }
 }
 await page.click('#push60')
 await page.waitForFunction(()=>$('result60').textContent.includes('first piece reached'))
 await page.selectOption('#piece60','stone')
 await page.click('#push60')
 await page.waitForFunction(()=>$('result60').textContent.includes('stayed empty'))
 await page.check('#second60')
 await page.click('#push60')
 await page.waitForFunction(()=>$('result60').textContent.includes('second piece reached'))
 await page.click('#still60')
 assert.match(await read('result60'),/Without contact/)
 await page.uncheck('#second60')
 await page.focus('#aim60');await page.keyboard.press('End')
 await page.click('#push60')
 await page.waitForFunction(()=>!$('result60').textContent.includes('Following'))
 await page.click('#reset60')
 assert.equal(await page.inputValue('#aim60'),'0')
 assert.match(await read('copies60'),/with 2 · press at 3/)
 await page.selectOption('#course60','guided')
 assert.match(await read('copies60'),/with 2 · press at 2/)
 assert.match(await read('copies60'),/with 4 · press at 4/)
 await page.check('#erase60')
 assert.match(await read('copies60'),/with 4 · press at 3/)
 assert(before===await snapshot())
 assert(await page.isChecked('#trained60'))
 await page.click('#results60 summary')
 for(const width of [320,390]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
 }
 await page.uncheck('#trained60')
 assert.match(await read('odds60'),/50%/)
 await page.check('#trained60')
 assert.doesNotMatch(await read('odds60'),/50%/)
 await page.click('#spawn60')
 assert.equal(await page.inputValue('#nestRule56'),'practised')
 await page.keyboard.press('Escape')
 await page.evaluate(()=>{if(!$('languageLab').open)$('openLanguage').click()})
 await page.selectOption('#labSelect34','nudge60')
 await page.uncheck('#trained60')
 await page.click('#spawn60')
 assert.equal(await page.inputValue('#nestRule56'),'nudge')
 await page.evaluate(()=>{$('newseed').value='weave';$('hold').checked=true;$('newpond').requestSubmit()})
 assert(await page.evaluate(()=>{
  for(let t=0;t<120;t++)Passage.advance(strait)
  render();save()
  return strait.basins.every(b=>b.nests?.learning&&b.nests.wash)&&p.nests.placed>0&&p.nests.motion.pushes>0
 }))
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 const saved=await snapshot()
 await page.reload()
 await page.waitForSelector('#live60')
 assert(saved===await snapshot())
 assert.match(await read('water60'),/nudges/)
 await page.click('#find60')
 await page.waitForSelector('#lock')
 assert.equal(await page.getAttribute('#ocean','data-renderer'),canvas?'Canvas':'WebGL')
 assert.deepEqual(errors,[])
 console.log(canvas?'Canvas':'WebGL','collision, control, lesson, layout, live nudges and reload passed',url)
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
