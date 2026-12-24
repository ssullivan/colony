'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
async function check(browser){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 page.setDefaultTimeout(60000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto(url+'#future')
 await page.waitForSelector('#signals41 strong')
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const before=await snapshot()
 assert.equal(await page.locator('#signals41 strong').count(),10)
 assert.equal(await page.inputValue('#mode41'),'watch')
 if(url.startsWith('http')){
  await page.waitForSelector('#evidence41 summary')
  await page.click('#evidence41 summary')
  assert.equal(await page.locator('#case41 option').count(),24)
  assert.equal(await page.inputValue('#axis41'),'4')
  assert((await page.textContent('#result41')).includes('less'))
  await page.selectOption('#case41','2')
  assert((await page.textContent('#result41')).includes('more'))
  await page.selectOption('#case41','8')
  await page.selectOption('#axis41','8')
  assert.equal(await page.locator('#moves41 tr').count(),4)
 }
 for(const t of [9,10]){
  await page.click('#run41')
  await page.waitForFunction(t=>$('when41').textContent.endsWith('→ '+t),t)
 }
 await page.selectOption('#record41',{label:'Biggest miss'})
 for(const width of [320,390,1120]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
 }
 await page.click('#live41')
 assert(before===await snapshot())
 await page.click('#run41')
 await page.click('#live41')
 await page.waitForTimeout(150)
 assert((await page.textContent('#when41')).includes('Live'))
 assert(before===await snapshot())
 const id=await page.inputValue('#fish41')
 await page.click('#branches41')
 assert.equal(await page.inputValue('#animal31'),id)
 await page.click('[data-page=future41]')
 await page.selectOption('#mode41','plan')
 assert(await page.evaluate(()=>strait.basins.every(p=>p.personal.mode==='plan')))
 await page.evaluate(()=>{
  for(let i=0;i<18;i++)Passage.advance(strait)
  save()
 })
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 await page.reload()
 await page.waitForSelector('#signals41 strong')
 assert.equal(await page.inputValue('#mode41'),'plan')
 assert(await page.evaluate(()=>p.t===18&&p.cells.some(c=>c.personal.samples)))
 await page.evaluate(()=>{
  $('languageLab').close();$('reset').click()
  $('choice41').value='off';$('hold').checked=true;$('newpond').requestSubmit()
 })
 assert(await page.evaluate(()=>!p.personal))
 await page.click('.webLink:visible')
 await page.click('#prior53')
 await page.click('[data-page=future41]')
 assert.equal(await page.inputValue('#mode41'),'off')
 const state=()=>page.evaluate(()=>JSON.stringify(strait,(k,v)=>k==='personal'?undefined:v))
 const old=await state()
 await page.selectOption('#mode41','watch')
 assert(old===await state())
 assert.deepEqual(errors,[])
 console.log('Personal forecast, second forecast, cancellation, no drift, widths, policy, save, v40 upgrade and branch selection passed')
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
