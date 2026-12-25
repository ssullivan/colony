'use strict'
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
async function check(browser){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto(url+'#body')
 await page.waitForSelector('#diagram38')
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const before=await snapshot()
 const parts=page.locator('#parts38 button')
 const turn=()=>page.locator('#motor38 span').first().textContent()
 assert.equal(await parts.count(),8)
 assert((await turn()).includes('right'))
 await parts.nth(3).click()
 assert((await turn()).includes('left'))
 for(let k=0;k<8;k++){
  await parts.nth(k).click()
  assert((await page.textContent('#reaction38')).includes('3 of 24'))
 }
 await page.click('#clear38')
 assert.equal(await page.inputValue('#strength38'),'0')
 assert(before===await snapshot())
 for(const width of [320,1120]){
  await page.setViewportSize({width,height:800})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
 }
 await page.click('#control38 summary')
 await page.selectOption('#mode38','pooled')
 await page.selectOption('#policy38','aim')
 assert(await page.evaluate(()=>strait.basins.every(b=>b.pain.mode==='pooled'&&b.pursuit.mode==='aim')))
 await page.click('#restart38')
 await page.waitForSelector('#life38')
 await page.selectOption('#life38','haven')
 await page.selectOption('#pain38','local')
 await page.check('#hold')
 await page.evaluate(()=>$('newpond').requestSubmit())
 assert(await page.evaluate(()=>{
  if(populationSize()!==63||!strait.basins.every(b=>b.pain.mode==='local'&&b.pursuit.mode==='aim'&&b.nursery.spacing))return false
  for(let j=0;j<5;j++)Passage.advance(strait)
  save()
  return true
 }))
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 await page.reload()
 await page.waitForSelector('#diagram38')
 assert(await page.evaluate(()=>p.t===5&&p.nursery.mode==='haven'&&populationSize()===63))
 await page.click('#follow38')
 await page.waitForSelector('#ache38')
 assert(await page.evaluate(()=>{
  $('reset').click()
  $('system21').value='v37'
  $('hold').checked=true
  $('newpond').requestSubmit()
  if(p.pain||currentSystem()!=='v37')return false
  const history=()=>JSON.stringify(strait.basins.map(b=>b.cells.map(c=>[c.id,c.age,c.gut,c.mouth,c.temporal])))
  const old=history()
  document.querySelector('#question .lifeLink').click()
  document.querySelector('[data-page=body38]').click()
  $('add38').click()
  return history()===old&&currentSystem()==='combined'&&strait.basins.every(b=>b.pain)
 }))
 assert.deepEqual(errors,[])
 console.log('Body probes, purity, settings, small schools, persistence, inspection, v37 upgrade and widths passed')
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
