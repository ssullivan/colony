'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const base=process.argv[2]||'http://127.0.0.1:8699/'
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
  const errors=[]
  page.setDefaultTimeout(60000)
  page.on('pageerror',e=>{errors.push(e.stack);console.error(e.stack)})
  page.on('console',m=>{if(m.text().includes('reverting'))errors.push(m.text())})
  await page.goto(base+'planning.html')
  await page.click('#play')
  await page.waitForFunction(()=>+document.getElementById('time').value>=3)
  await page.locator('#time').fill('42')
  assert((await page.innerText('#count')).includes('42'))
  await page.screenshot({path:'/tmp/103.png'})
  await page.selectOption('#other','swap')
  await page.click('[data-scene="close"]')
  assert.equal(await page.inputValue('#other'),'oneStroke')
  await page.selectOption('#other','map')
  await page.locator('#time').fill('72')
  assert((await page.innerText('#panels')).includes('Arrived in 72'))
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await page.setViewportSize({width:1280,height:820})
  await page.screenshot({path:'/tmp/103wide.png'})
  const path=base+'?ocean=1&seed=delta&thinking=planning'
  await page.goto(path)
  await page.waitForFunction(()=>typeof live97!=='undefined'&&live97?.view()?.t>p.t+3)
  await page.click('#diet100')
  await page.waitForSelector('#menu100[open]')
  assert((await page.innerText('#stock100')).includes('Planning mind'))
  await page.locator('#choices100 button').first().click()
  await page.waitForSelector('#route103')
  await page.evaluate(()=>{if(!paused)$('toggleTime').click()})
  await page.waitForFunction(()=>!live97.active&&paused&&$('status').textContent==='Saved on this device')
  assert(await page.evaluate(()=>{
   const c=structuredClone(selected)
   if(c.patient)c.patient.glow=true
   c.arms.style=2;c.hunter=true;c.body.pressure=1;c.body.distress=0
   return [[0,false],[65,false],[0,true]].every(([digest,surfacing])=>{
    Object.assign(c,{digest,surfacing})
    const frame=SwimFrames.capture({...p,cells:[c]}).state.cells[0]
    return Arms.lit(frame)===Arms.lit(c)&&Arms.lit(c)===(!digest&&!surfacing)
   })
  }))
  assert(await page.evaluate(()=>selected.deliberation.planning.horizon===24))
  await page.click('#unfollow')
  await page.click('#tide25')
  await page.waitForSelector('#chart99[open]')
  assert.equal(await page.inputValue('#thinking101'),'planning')
  await page.selectOption('#thinking101','oneStroke')
  await page.locator('#chart99 footer button').click()
  await page.waitForFunction(()=>typeof p!=='undefined'&&p.life100?.mode==='oneStroke')
  assert(await page.evaluate(()=>p.cells.every(c=>c.deliberation.planning.horizon===1)))
  await page.goto(path)
  await page.waitForFunction(()=>typeof live97!=='undefined'&&live97&&paused)
  assert.equal(await page.evaluate(()=>p.life100.mode),'planning')
  assert.deepEqual(errors,[])
  console.log('Mobile replay, course controls, planning ocean, worker lure state, chart, control and separate save passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
