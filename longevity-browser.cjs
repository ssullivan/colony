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
 await page.goto(url+'#lifespan')
 await page.waitForSelector('#start53')
 const click=id=>page.click('#'+id)
 const read=id=>page.innerText('#'+id)
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const original=await snapshot()
 assert.equal(await read('alive53'),'30 / 30')
 assert.equal(await read('energy93'),'0')
 assert.equal(await read('hunted93'),'0')
 assert.equal(await read('age93'),'0')
 assert(await page.evaluate(()=>populationSize()===36&&strait.basins.every(p=>p.nursery.mode==='coast'&&p.nests.free)))
 assert.equal(await read('offspring53'),'0')
 if(url.startsWith('http')){
  const data=require('./longevity-results.json'),L=require('./longevity'),stats=L.assess(data)
  await page.waitForSelector('#graph53 circle')
  assert.equal(await page.locator('#seed53 option').count(),25)
  assert.equal(await read('new53'),(stats.long.alive1800*100).toFixed(1)+'%')
  await page.selectOption('#seed53','longwater-4')
  const pair=data.filter(r=>r.seed==='longwater-4')
  await page.focus('#tick53');await page.keyboard.press('Home')
  assert.equal(await read('old53'),'100.0%')
  await page.keyboard.press('End')
  assert.equal(await read('new53'),(L.alive(pair[1],3000)/93*100).toFixed(1)+'%')
  for(const [i,k] of ['grazers','hunters'].entries()){
   await page.selectOption('#group53',k)
   assert.equal(await read('new53'),pair[1].pop.at(-1)[i].toFixed(1))
   assert.equal(await read('old53'),pair[0].pop.at(-1)[i].toFixed(1))
  }
  await page.click('#family53 summary')
  assert.equal(await page.inputValue('#oneSea53'),'longwater-4')
  assert.equal(await page.locator('#one53 option').count(),93)
  await page.selectOption('#one53',{index:6})
  const fish=pair.map(r=>r.fish[6])
  const displayed=await page.locator('#twins53 td').allTextContents()
  assert.deepEqual(displayed,['Ticks lived',...fish.map(r=>String(r.death??'3,000+')),
   'Meals',...fish.map(r=>String(r.meals)),'Adult young',...fish.map(r=>String(r.adultYoung))])
  await page.click('#gate53 summary')
  assert.equal(await page.locator('#tests53 tr').count(),3)
  assert.equal((await read('tests53')).split('✓').length-1,stats.gates.filter(Boolean).length)
  assert(!/NaN|undefined|Infinity/.test(await read('life53')))
 }
 for(const width of [320,390,1120]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
 }
 assert(original===await snapshot(),'inspecting records changed the sea')
 await page.setViewportSize({width:320,height:844})
 if(url.startsWith('http')){
  await click('trySeed53')
  assert.equal(await page.inputValue('#newseed'),'longwater-4')
 }else await click('start53')
 assert.equal(await page.inputValue('#life38'),'long')
 assert(await page.isVisible('#terms53'))
 assert(await page.evaluate(()=>$('restart').scrollWidth<=$('restart').clientWidth+1))
 await page.selectOption('#life38','standard')
 assert(!await page.isVisible('#terms53'))
 // Closing the dialog resumes the clock. Capture the cancellation in
 // the click's own turn, before any legitimate simulation step.
 const cancelled=await page.evaluate(()=>{
  $('cancel').click()
  if($('restart').open)throw Error('Setup is still open')
  return JSON.stringify(strait)
 })
 assert(original===cancelled,'cancel changed the school')
 await page.click('#question .listenLink91')
 await page.selectOption('#labSelect34','web54')
 await page.click('#prior53')
 await click('start53')
 await page.evaluate(()=>{$('hold').checked=true;$('newpond').requestSubmit()})
 assert(await page.evaluate(()=>strait.basins.every(p=>p.nursery.guard===180&&p.nursery.gap===500&&p.nursery.bodyCost===.6)))
 const role=await page.evaluate(()=>{
  const c=p.cells.find(c=>!c.hunter)
  const age=c.age
  c.age=100
  inspect(c,decide(p,c))
  c.age=age
  return [$('role').textContent,$('life').textContent]
 })
 assert.match(role[0],/Juvenile protection/)
 assert.match(role[1],/300 ticks/)
 await page.evaluate(()=>{
  for(let t=0;t<10;t++)Passage.advance(strait)
  render();save()
 })
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 const after=await snapshot()
 await page.reload()
 await page.waitForSelector('#school53')
 assert(after===await snapshot())
 assert.match(await read('now53'),/Long lives/)
 await click('prior52')
 await page.waitForSelector('#pair52 strong')
 await page.evaluate(()=>{
  $('languageLab').close();$('reset').click()
  $('life38').value='standard';$('hold').checked=true;$('newpond').requestSubmit()
  // Older Combined saves have no live cohort observer.
  delete strait.lifetimes
  save()
 })
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 const legacy=await snapshot()
 await page.reload();await page.waitForSelector('#start53')
 assert(legacy===await snapshot())
 assert(!await page.isVisible('#school53'))
 assert(await page.evaluate(()=>strait.basins.every(p=>p.nursery.guard===35&&!p.nursery.spacing)))
 assert.equal(await page.getAttribute('#ocean','data-renderer'),canvas?'Canvas':'WebGL')
 assert.deepEqual(errors,[])
 console.log(canvas?'Canvas':'WebGL','lifetimes, setup, guard, school, save, older worlds and layout passed',url)
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
