'use strict'
// Run against a served copy in a disposable browser context.
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv[2]||'http://127.0.0.1:8697/'
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  const errors=[]
  page.setDefaultTimeout(60000)
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
  page.on('console',m=>{if(m.type()==='warning'&&m.text().includes('reverting'))console.error(m.text())})
  await page.goto(url)
  const running=()=>page.waitForFunction(()=>live97?.view()?.t>p.t+3)
  await running()
  const before=await page.evaluate(()=>{
   const pool=live97.view(),gl=$('ocean').getContext('webgl')
   if(pool.cells.some(c=>c.brain||c.temporal)||gl?.getError())throw Error('Bad display packet or draw')
   $('quiet96').click();$('quiet96').click()
   $('visit95').click();$('next95').click();$('leave95').click()
   document.querySelector('[data-speed="4"]').click()
   return {t:pool.t,checkpoint:p.t}
  })
  await page.mouse.move(178,350)
  await page.mouse.down()
  await page.mouse.move(306,240,{steps:4})
  await page.mouse.up()
  await page.waitForFunction(t=>live97.view()?.t>t,before.t)
  assert(await page.evaluate(t=>p.t===t&&speed===4&&document.querySelector('[data-view="orbit"]').getAttribute('aria-pressed')==='true',before.checkpoint))
  await page.evaluate(()=>$('toggleTime').click())
  await page.waitForFunction(()=>!live97.active&&paused&&$('status').textContent==='Saved on this device')
  const checkpoint=await page.evaluate(()=>({t:p.t,pop:p.cells.length,brain:JSON.stringify(p.cells[0].brain)}))
  assert(checkpoint.t>before.t)
  await page.reload()
  await page.waitForFunction(()=>!!live97&&paused)
  assert.deepEqual(await page.evaluate(()=>({t:p.t,pop:p.cells.length,brain:JSON.stringify(p.cells[0].brain)})),checkpoint)
  await page.evaluate(()=>$('toggleTime').click())
  await running()
  await page.selectOption('#basin65','1')
  await page.waitForFunction(()=>strait.focus===1)
  await running()
  const picked=await page.evaluate(()=>{
   const canvas=$('ocean'),r=canvas.getBoundingClientRect()
   document.querySelector('[data-view="top"]').click()
   const scale=Math.min(r.width*.93/W,r.height*.74/720)
   const {x,y,id}=live97.view().cells[0]
   const opts={pointerId:44,isPrimary:true,clientX:r.left+r.width/2+(x-W/2)*scale,
    clientY:r.top+r.height*.493+(y-360)*scale}
   const capture=canvas.setPointerCapture
   try{
    canvas.setPointerCapture=()=>{}
    canvas.onpointerdown(opts);canvas.onpointerup(opts)
   }finally{canvas.setPointerCapture=capture}
   return id
  })
  await page.waitForFunction(()=>deck.inspecting()&&live97.active&&selected?.plasticMind?.unified)
  assert.equal(await page.evaluate(()=>selected.id),picked)
  const boundary=await page.evaluate(()=>{
   if(selected.plasticMind.adapters||selected.plasticMind.genes||!Retina.last(selected.plasticMind))throw Error('Wrong inspector payload')
   return p.t
  })
  await page.evaluate(()=>{$('next').click();$('prev').click()})
  await page.waitForFunction(id=>selected.id===id&&!$('saveEyes').disabled,picked)
  assert(await page.evaluate(t=>p.t===t&&live97.active,boundary))
  await page.evaluate(()=>$('toggleTime').click())
  await page.waitForFunction(()=>paused&&!live97.active)
  assert(await page.evaluate(()=>selected?.brain&&p.cells.includes(selected)&&p===strait.basins[1]))
  assert.equal(await page.evaluate(()=>selected.id),picked)
  assert.deepEqual(errors,[])
  console.log('Worker camera, speed, pause, saved brain, reload, basin change and Inspector passed at tick',checkpoint.t)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
