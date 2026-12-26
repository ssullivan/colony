'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const root=process.argv[2]||'http://127.0.0.1:8743/'
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
  page.setDefaultTimeout(120000)
  const open=async mode=>{
   await page.goto(root+'?ocean=1&seed=learn-check&thinking='+mode)
   await page.waitForFunction(()=>typeof live97!=='undefined'&&live97&&p?.life100)
   assert.equal(await page.inputValue('#thinking101'),mode)
   assert.equal(await page.inputValue('#prey100'),mode)
   assert.equal(await page.evaluate(()=>p.life100.mode),mode)
  }
  await open('motivation')
  await page.waitForFunction(()=>live97.active&&live97.view()?.t>180)
  await page.click('#diet100')
  await page.locator('#choices100 button').first().click()
  const panel=page.locator('#world113')
  await panel.waitFor()
  await page.waitForFunction(()=>selected?.plasticMind?.heads[3].n>0)
  await page.evaluate(()=>{if(!paused)$('toggleTime').click()})
  await page.waitForFunction(()=>paused&&!live97.active&&$('status').textContent==='Saved on this device')
  assert(!/NaN|undefined|Infinity/.test(await panel.innerText()))
  assert.equal(await panel.locator('.weights113 span').count(),6)
  assert.equal(await panel.locator('.heat113 td').count(),24)
  assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth))
  assert.equal(await panel.locator('#alternatives114 .chosen114').count(),11)
  assert(await page.evaluate(()=>selected.plasticMind.future.reinforcements>0))
  await panel.scrollIntoViewIfNeeded()
  await page.screenshot({path:'/tmp/colony115/inspector.png'})
  const before=await page.evaluate(()=>[selected.id,selected.plasticMind])
  await page.reload()
  await page.waitForFunction(()=>typeof p!=='undefined'&&p&&paused)
  assert.deepEqual(await page.evaluate(id=>strait.basins.flatMap(b=>b.cells).find(c=>c.id===id).plasticMind,before[0]),before[1])
  await page.setViewportSize({width:1200,height:900})
  for(const mode of ['inherited','imagine','scrambled','noReward','world','worldFixed','plastic','reflect','loop']){
   await open(mode)
   assert.equal(await page.evaluate(()=>p.cells[0].plasticMind?.heads.length),({inherited:4,imagine:4,scrambled:4,noReward:4,world:4,worldFixed:4,plastic:1})[mode])
  }
  assert.deepEqual(errors,[])
  console.log('World model worker, four horizons, mobile display, private save, mode selection and legacy modes passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
