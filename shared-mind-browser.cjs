'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const root=process.argv[2]||'http://127.0.0.1:8741/'
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
  page.setDefaultTimeout(90000)
  const open=async mode=>{
   await page.goto(root+'?ocean=1&seed=mind-check&thinking='+mode)
   await page.waitForFunction(()=>typeof p!=='undefined'&&p?.life100&&typeof live97!=='undefined'&&live97)
   assert.equal(await page.inputValue('#thinking101'),mode)
   assert.equal(await page.inputValue('#prey100'),mode)
   assert.equal(await page.evaluate(()=>p.life100.mode),mode)
  }
  await open('reflect')
  await page.waitForFunction(()=>live97.active&&live97.view()?.t>14)
  await page.click('#diet100')
  await page.locator('#choices100 button').first().click()
  const panel=page.locator('#workspace111')
  await panel.waitFor()
  await page.waitForFunction(()=>selected?.workspace?.samples>0)
  await page.evaluate(()=>{if(!paused)$('toggleTime').click()})
  await page.waitForFunction(()=>paused&&!live97.active&&$('status').textContent==='Saved on this device')
  assert(!/NaN|undefined/.test(await panel.innerText()))
  assert.equal(await panel.locator('.source111').count(),11)
  assert.equal(await panel.locator('.slots111 span').count(),8)
  assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth))
  const before=await page.evaluate(()=>[selected.id,selected.workspace])
  await page.reload()
  await page.waitForFunction(()=>typeof p!=='undefined'&&p&&paused)
  assert.deepEqual(await page.evaluate(id=>strait.basins.flatMap(b=>b.cells).find(c=>c.id===id).workspace,before[0]),before[1])
  await page.setViewportSize({width:1200,height:900})
  for(const mode of ['bus','workspace','loop']){
   await open(mode)
   assert.equal(await page.evaluate(()=>p.cells[0].workspace?.n),({bus:0,workspace:8})[mode])
  }
  assert.deepEqual(errors,[])
  console.log('Worker, mobile inspector, reload, desktop mode selection and isolated saves passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
