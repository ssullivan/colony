'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const base=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/').href
async function check(b,phone){
 const page=await b.newPage({viewport:phone?{width:390,height:844}:{width:1320,height:920},isMobile:phone,hasTouch:phone})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)})
 page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
 const fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)
 const shot=async name=>{if(process.env.SHOTS)await page.screenshot({path:'/tmp/tank-'+(phone?'mobile':'desk')+name+'.png',fullPage:true})}
 await page.goto(base+'gyms.html')
 await page.click('#play')
 assert(await page.evaluate(()=>typeof pond==='undefined'&&typeof PondStorage==='undefined'))
 for(const room of ['shell','calls','hunt','memory']){
  await page.click('[data-room='+room+']')
  await page.waitForFunction(()=>document.querySelector('nav [aria-pressed=true]').dataset.room===location.hash.slice(1))
  await page.click('#reset')
  await page.locator('#scrub').fill('720')
  assert.equal(await page.inputValue('#scrub'),'720')
  await page.click('#step')
  await page.click('#batch')
  const n=room==='memory'?101:21
  await page.waitForFunction(n=>document.getElementById('n').textContent===n+' completed',n)
  const state=()=>page.locator('aside').textContent()
  const before=await state()
  await page.click('#compare')
  await page.waitForFunction(()=>document.getElementById('result').textContent.includes('/32'))
  assert.equal(before,await state())
  if(room==='memory')assert.equal(await page.locator('.heat i').count(),256)
  assert(await fits(),room+' overflow')
  await shot(room)
  await page.click('#new')
  assert.equal(await page.textContent('#n'),'0 completed')
 }
 await page.click('#step')
 await page.click('[data-room=shell]')
 await page.click('[data-room=memory]')
 await page.waitForFunction(()=>document.getElementById('n').textContent==='1 completed')
 await page.click('summary')
 await page.click('[data-circuit=events]')
 assert(await fits())
 await page.goto(base+'index.html')
 await page.waitForSelector('#question a[href="gyms.html"]')
 assert(await page.evaluate(()=>!p.events92))
 await page.evaluate(()=>{
  if(!paused)$('toggleTime').click()
 })
 await page.waitForFunction(()=>paused&&!live97.active)
 await page.evaluate(()=>{
  $('reset').click()
  $('hold').checked=true
  $('life38').value='small'
  $('events92').value='shadow'
  $('newpond').requestSubmit()
  for(let i=0;i<8;i++)Passage.advance(strait)
  save()
 })
 assert(await page.evaluate(()=>strait.basins.flatMap(b=>b.cells).every(c=>c.events92?.n>=1)))
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 await page.reload()
 await page.waitForFunction(()=>typeof p!=='undefined'&&p?.events92?.mode==='shadow')
 assert(await page.evaluate(()=>p.cells[0].events92.prev.pred.every(Number.isFinite)))
 await page.click('#question a[href="gyms.html"]')
 await page.waitForSelector('#tank')
 assert.deepEqual(errors,[])
 await page.close()
 console.log(phone?'phone':'desktop','four gyms, isolation, comparison, responsive layout, main sea, opt-in and reload passed')
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{for(const phone of [true,false])await check(b,phone)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
