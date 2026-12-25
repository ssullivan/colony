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
 await page.goto(url+'#approach')
 await page.waitForSelector('#spawn61')
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const before=await snapshot()
 const read=id=>page.innerText('#'+id)
 for(const width of [320,1120,390]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
  if(process.env.SHOTS&&!canvas&&width!==320){
   await page.locator('#approach61').evaluate(el=>el.scrollIntoView({block:'start'}))
   await page.screenshot({path:'/tmp/approach61-'+width+'.png'})
  }
 }
 assert.match(await read('finish61'),/Direct .*missed.*Learned .*in the rim/)
 await page.click('#play61')
 await page.waitForFunction(()=>+$('frame61').value<5)
 await page.focus('#frame61');await page.keyboard.press('End')
 await page.selectOption('#piece61','stone')
 assert.doesNotMatch(await read('finish61'),/in the rim/)
 await page.selectOption('#piece61','shell')
 await page.focus('#start61');await page.keyboard.press('End')
 assert.doesNotMatch(await read('finish61'),/missed/)
 assert.match(await read('force61'),/71% downward · 71% left/)
 await page.focus('#tilt61');await page.keyboard.press('Home')
 assert.match(await read('force61'),/98% right/)
 assert(before===await snapshot())
 await page.uncheck('#allow61')
 await page.click('#spawn61')
 assert.equal(await page.inputValue('#nestRule56'),'angle')
 assert(!await page.isChecked('#bank61'))
 await page.keyboard.press('Escape')
 await page.evaluate(()=>{if(!$('languageLab').open)$('openLanguage').click()})
 await page.selectOption('#labSelect34','approach61')
 await page.check('#allow61')
 await page.click('#spawn61')
 assert(await page.isChecked('#bank61'))
 await page.evaluate(()=>{$('newseed').value='weave';$('hold').checked=true;$('newpond').requestSubmit()})
 assert(await page.evaluate(()=>{
  for(let t=0;t<75;t++)Passage.advance(strait)
  render();save()
  return strait.basins.every(b=>b.nests?.approach&&b.nests.wash&&b.ledges.bank&&b.cells.every(c=>Number.isFinite(c.roll)))&&p.nests.approach.strokes>0&&p.cells.some(c=>Math.abs(c.roll)>.1)
 }))
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 const saved=await snapshot()
 await page.reload()
 await page.waitForSelector('#live61')
 assert(saved===await snapshot())
 assert.match(await read('state61'),/Roll enabled/)
 await page.click('#follow61')
 await page.waitForSelector('#lock')
 assert.equal(await page.getAttribute('#ocean','data-renderer'),canvas?'Canvas':'WebGL')
 assert.match(await read('attitude35'),/Roll .+° · Pitch .+° · Yaw rate/)
 assert.deepEqual(errors,[])
 console.log(canvas?'Canvas':'WebGL','approach, replay, layout, roll and reload passed',url)
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
