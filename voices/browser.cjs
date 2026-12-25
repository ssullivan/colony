'use strict'
const assert=require('node:assert/strict'),{chromium}=require('playwright')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/../index.html').href
async function check(browser,phone){
 const page=await browser.newPage({viewport:phone?{width:375,height:844}:{width:1280,height:920}})
 const errors=[]
 page.setDefaultTimeout(60000)
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
 page.on('response',r=>{if(r.status()>=400)console.error(r.status(),r.url())})
 let workers=0
 page.on('worker',()=>workers++)
 await page.goto(url+'?lab=voices')
 const shot=async name=>{if(process.env.SHOTS)await page.screenshot({path:'/tmp/voice-'+name+(phone?'mobile':'desktop')+'.png',fullPage:true})}
 await page.waitForFunction(()=>parseInt(document.querySelector('#rows89')?.textContent)>80)
 await page.click('#play89')
 assert.equal(await page.innerText('#play89'),'Resume')
 await shot('first')
 const test=async()=>{
  await page.selectOption('#kind89','sound')
  await page.click('#history89 button')
  await page.click('#run89')
  await page.waitForSelector('#results89 table')
 }
 await test()
 await page.click('#fit89')
 await page.waitForSelector('#report89 table')
 await shot('done')
 if(!url.startsWith('file:')){
  assert(workers)
  await page.click('#compare89')
  assert.equal(await page.locator('#pairResult89 tbody tr').count(),2)
 }
 assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
 await page.selectOption('#chemical89','5')
 await page.selectOption('#depth89','3')
 const dl=page.waitForEvent('download')
 await page.click('#export89')
 const file=JSON.parse(require('node:fs').readFileSync(await (await dl).path(),'utf8'))
 assert(file.records.length&&file.records.length<=2048&&file.samples.length>=80)
 for(const n of ['63','108']){
  await page.selectOption('#size89',n)
  assert.equal(await page.evaluate(()=>populationSize()),+n)
  await page.selectOption('#basin89','1')
  await page.click('#step89')
  assert.equal(await page.evaluate(()=>p.t),1)
  assert.match(await page.innerText('#extent89'),/[1-9]\d* records/i)
 }
 await page.selectOption('#size89','saved')
 await page.waitForFunction(()=>document.getElementById('status89').textContent.includes('compatible'))
 assert.equal(await page.evaluate(async()=>!!await PondStorage.read()),false)
 await page.evaluate(()=>{
  $('size89').value='63'
  $('size89').dispatchEvent(new Event('change'))
  PondStorage.write(strait,$('status'))
 })
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 const digest=()=>page.evaluate(async()=>JSON.stringify(await PondStorage.read()))
 const initial=await digest()
 await page.selectOption('#size89','saved')
 await page.waitForFunction(()=>$('status89').textContent.includes('Copy of your'))
 await page.click('#step89')
 assert.equal(await digest()===initial,true)
 assert.deepEqual(errors,[])
 console.log(phone?'phone':'desktop','live events, chamber, decoding, downloads, population sizes and isolation passed')
 await page.close()
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{for(const phone of [true,false])await check(browser,phone)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
