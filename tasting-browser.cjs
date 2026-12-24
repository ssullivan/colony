'use strict'
// Optional Playwright check. All changes are made in a fresh browser context.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const url=process.argv[2]||pathToFileURL(__dirname+'/index.html').href
async function check(browser){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 const errors=[]
 page.on('pageerror',e=>errors.push(e))
 await page.goto(url+'#sample')
 await page.waitForSelector('#live34')
 await page.evaluate(()=>{
  paused=true
  $('exit21').click()
  $('reset').click()
  $('hold').checked=true
  $('system21').value='v34'
  $('newpond').requestSubmit()
  document.querySelector('.mouthLink').click()
 })
 const saved=()=>page.evaluate(()=>JSON.stringify(strait))
 const start=await saved()
 const test=i=>page.click('#scale34 button[value="'+i+'"]')
 await test(0)
 assert.equal(await page.textContent('#verdict34'),'Swallow')
 await test(4)
 assert.equal(await page.textContent('#verdict34'),'Spit out')
 assert(start===await saved())
 await page.selectOption('#labSelect34','fly33')
 assert.equal(await page.locator('#neuron33 option').count(),26)
 await page.selectOption('#labSelect34','taste28')
 assert(await page.isVisible('#taste28'))
 assert(await page.evaluate(()=>{
  paused=true
  $('languageLab').close()
  for(const mode of ['sham34','reflex34','v33']){
   $('reset').click()
   $('system21').value=mode
   $('hold').checked=true
   $('newpond').requestSubmit()
   if(currentSystem()!==mode)return false
  }
  if(strait.basins.some(b=>b.tasting))return false
  for(let i=0;i<4;i++)Passage.advance(strait)
  const memories=()=>JSON.stringify(strait.basins.map(b=>b.cells.map(c=>[c.id,c.fly,c.gut,c.imagine])))
  const before=memories()
  document.querySelector('.mouthLink').click()
  $('add34').click()
  return before===memories()&&currentSystem()==='v34'&&strait.basins.every(b=>b.tasting.since===4)
 }))
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 await page.reload()
 await page.waitForSelector('#live34')
 assert(await page.evaluate(()=>p.t===4&&strait.basins.every(b=>b.cells.every(o=>o.mouth))))
 await page.evaluate(()=>{
  for(let t=0;t<60;t++)Passage.advance(strait)
  $('exit21').click();update();render();document.querySelector('.mouthLink').click()
 })
 await page.waitForSelector('#recent34 button')
 const before=await saved()
 await page.locator('#recent34 button').last().click()
 await page.locator('#uncertainty34 summary').click()
 await test(2)
 assert((await page.textContent('#risk34 .chosen')).includes('226 of 710'))
 await test(3)
 assert((await page.textContent('#risk34 .chosen')).includes('490 of 579'))
 assert(before===await saved())
 await page.click('#follow34')
 await page.click('#inspect34')
 await page.waitForSelector('#live34')
 for(const width of [320,1100]){
  await page.setViewportSize({width,height:700})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
 }
 await page.click('[data-page=fly33]')
 assert(await page.isVisible('#cells33'))
 assert.deepEqual(errors,[])
 console.log('Modes, upgrade, persistence, tracking, replay, mobile and desktop controls passed')
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
