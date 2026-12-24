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
 await page.goto(url+'#food-web')
 await page.waitForSelector('#start54')
 const click=id=>page.click('#'+id)
 const read=id=>page.innerText('#'+id)
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const initial=await snapshot()
 const widths=async()=>{
  for(const width of [320,390,1120]){
   await page.setViewportSize({width,height:844})
   assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
  }
  await page.setViewportSize({width:390,height:844})
 }
 if(url.startsWith('http')){
  const rows=require('./web-results.json'),stats=require('./web-report').assess(require('./web-larger-results.json'))
  await page.waitForSelector('#chart54 circle')
  assert(await page.evaluate(ok=>strait.basins.every(b=>!!b.web===ok),stats.passed))
  assert.equal(await page.locator('#source54 option').count(),13)
  await page.selectOption('#source54','4')
  await page.selectOption('#diet54','cycle')
  await page.selectOption('#basin54','2')
  assert.equal(await read('balance54'),'Balanced')
  const b=rows[4].basins[2]
  assert.equal(await page.textContent('#food54'),Math.round(b.pools.food).toLocaleString('en-US'))
  assert.equal(await page.textContent('#remains54'),Math.round(b.pools.debris+b.pools.buried).toLocaleString('en-US'))
  await page.focus('#day54');await page.keyboard.press('Home')
  assert.equal(await read('graze54'),'93 grazers')
  await page.keyboard.press('End')
  assert.equal(await read('hunt54'),rows[4].history.at(-1)[1]+' hunters')
  assert.equal(await page.locator('#scores54 tr').count(),3)
  await page.click('#scores54 button[value=larger]')
  assert.equal(await page.inputValue('#diet54'),'larger')
  assert.equal(await page.inputValue('#source54'),'4')
  const large=require('./web-larger-results.json')[4]
  assert.equal(await read('graze54'),large.history.at(-1)[0]+' grazers')
  await page.selectOption('#diet54','hunt')
  const reference=require('./web-hunt-results.json')[4]
  assert.equal(await read('graze54'),reference.history.at(-1)[0]+' grazers')
  assert.equal(await page.textContent('#food54'),Math.round(reference.basins[2].pools.food).toLocaleString('en-US'))
  await page.selectOption('#diet54','cycle')
  await page.click('#ledger54 summary')
  assert.equal(await page.locator('#accounts54 tr').count(),8)
  assert(!/NaN|undefined|Infinity/.test(await read('web54')))
 }
 await widths()
 assert(initial===await snapshot())
 await click('start54')
 assert.equal(await page.inputValue('#webRule54'),'cycle')
 if(url.startsWith('http'))assert.equal(await page.inputValue('#newseed'),'longwater-4')
 await page.selectOption('#webRule54','draw')
 assert(!await page.isVisible('#webNote54'))
 await click('cancel')
 assert(initial===await snapshot())
 await page.click('.webLink:visible')
 await click('start54')
 await page.evaluate(()=>{$('hold').checked=true;$('newpond').requestSubmit()})
 assert(await page.evaluate(()=>{
  if(!strait.basins.every(p=>p.web?.flexible))return false
  for(let i=0;i<45;i++)Passage.advance(strait)
  render();save()
  return strait.basins.every(p=>p.web.spawned>0&&Math.abs(FoodWeb.audit(p).error)<1e-6)
 }))
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 const after=await snapshot()
 await page.reload()
 await page.waitForSelector('#balance54')
 assert.equal(await page.inputValue('#source54'),'live')
 assert.equal(await read('balance54'),'Balanced')
 for(const i of ['1','2','0']){
  await page.selectOption('#basin54',i)
  assert.equal(await read('balance54'),'Balanced')
  const value=await page.evaluate(i=>Math.round(FoodWeb.inventory(strait.basins[i]).fish).toLocaleString('en-US'),i)
  assert.equal(await page.textContent('#fishEnergy54'),value)
 }
 await widths()
 assert(after===await snapshot())
 await click('prior53')
 await click('start53')
 assert.equal(await page.inputValue('#webRule54'),'draw')
 await page.evaluate(()=>{$('hold').checked=true;$('newpond').requestSubmit()})
 assert(await page.evaluate(()=>strait.basins.every(b=>b.web===undefined)))
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 const original=await snapshot()
 await page.reload()
 await page.waitForSelector('#start54')
 assert(original===await snapshot())
 await page.evaluate(()=>{$('languageLab').close();$('reset').click()})
 assert.equal(await page.inputValue('#webRule54'),'draw')
 await page.selectOption('#webRule54','hunt')
 await page.evaluate(()=>{$('hold').checked=true;$('newpond').requestSubmit()})
 assert(await page.evaluate(()=>strait.basins.every(b=>b.web?.flexible===false&&!b.web.larger)))
 await page.evaluate(()=>{$('reset').click();$('webRule54').value='larger';$('hold').checked=true;$('newpond').requestSubmit()})
 assert(await page.evaluate(()=>strait.basins.every(b=>b.web?.larger&&!b.web.flexible)))
 assert.equal(await page.getAttribute('#ocean','data-renderer'),canvas?'Canvas':'WebGL')
 assert.deepEqual(errors,[])
 console.log(canvas?'Canvas':'WebGL','food web, energy accounting, setup, save, prior rules, charts and layout passed',url)
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
