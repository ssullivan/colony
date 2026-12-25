'use strict'
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const url=process.argv[2]||pathToFileURL(__dirname+'/index.html').href
async function check(browser){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 const errors=[]
 page.on('pageerror',e=>errors.push(e))
 await page.goto(url+'#arches')
 await page.waitForSelector('#path35')
 const saved=()=>page.evaluate(()=>JSON.stringify(strait))
 const start=await saved()
 const scrub=(id,x)=>page.locator('#'+id).evaluate((o,x)=>{o.value=x;o.dispatchEvent(new Event('input'))},x)
 await page.selectOption('#arch35','1')
 await scrub('depth35',115)
 await scrub('time35',8)
 assert((await page.textContent('#frame35')).startsWith('Tick 9'))
 await page.click('#keys35 button:last-child')
 assert((await page.textContent('#detail35')).includes('Swapped'))
 await page.click('#smell35')
 await page.waitForSelector('#odor35')
 await scrub('odor35',8)
 assert.equal(await page.textContent('#level35'),'25%')
 assert(start===await saved())
 assert(await page.evaluate(()=>{
  paused=true
  $('exit21').click()
  for(const mode of ['local35','pooled35','fixed35','naive35','reactive35','v34']){
   $('reset').click()
   $('system21').value=mode
   $('hold').checked=true
   $('newpond').requestSubmit()
   if(currentSystem()!==mode)return false
  }
  if(p.ledges||p.waters)return false
  for(let t=0;t<18;t++)Passage.advance(strait)
  const before=()=>JSON.stringify(strait.basins.map(b=>b.cells.map(c=>[c.id,c.mouth.contact,c.mouth.fast,c.gut,c.fly])))
  const old=before()
  document.querySelector('.rimLink').click()
  $('add35').click()
  return old===before()&&currentSystem()==='v35'&&strait.basins.every(b=>b.ledges.since===18&&b.cells.every(c=>c.rim&&!c.mouth.coating.value.some(Boolean)))
 }))
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 await page.reload()
 await page.waitForSelector('#path35')
 assert(await page.evaluate(()=>p.t===18&&p.ledges&&p.waters.mode==='local'))
 await page.click('#track35')
 await page.waitForSelector('#attitude35')
 assert((await page.textContent('#attitude35')).includes('Yaw rate'))
 await page.click('#inspect35')
 for(const width of [320,1120]){
  await page.setViewportSize({width,height:700})
  await page.waitForSelector('#path35')
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
 }
 await page.click('[data-page=mouth34]')
 assert(await page.isVisible('#odor35'))
 assert.deepEqual(errors,[])
 console.log('Arches, scrubbing, scent control, old saves, motor display, navigation, mobile and desktop passed')
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
