'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
async function check(b,canvas){
 const page=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 page.setDefaultTimeout(60000)
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 if(canvas)await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(kind,...args){return kind==='webgl'?null:get.call(this,kind,...args)}
 })
 await page.goto(url+'#ripple')
 await page.waitForSelector('#snap46')
 const click=id=>page.click('#'+id)
 const read=()=>page.locator('#chart46 .meter46 span:last-child').allTextContents()
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const initial=await snapshot(),before=await read()
 assert.deepEqual(before,['Flinch','Flinch','Flinch'])
 for(let i=0;i<3;i++)await click('snap46')
 assert.deepEqual(await read(),['Calm','Calm','Flinch'])
 await click('surge46')
 assert.deepEqual(await read(),['Flinch','Calm','Flinch'])
 await click('pair46')
 assert.deepEqual(await read(),before)
 await click('clear46')
 for(let i=0;i<3;i++)await click('snap46')
 await click('wait46')
 assert.deepEqual(await read(),before)
 if(url.startsWith('http')){
  await page.click('#study46 summary')
  assert.equal(await page.locator('#seed46 option').count(),17)
  assert.equal(await page.locator('#rows46 tr').count(),4)
  assert.deepEqual(await page.locator('#errors46 .meter46 span:last-child').allTextContents(),['8.7%','45.4%','23.3%','28.7%'])
  await page.selectOption('#seed46','brocade-3')
  assert(!(await page.innerText('#rows46')).includes('NaN'))
 }
 assert(initial===await snapshot())
 for(const width of [320,390,1120]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
  assert(await page.evaluate(()=>document.querySelector('#chart46 .meter46 div').offsetWidth>80))
 }
 await click('apply46')
 assert(await page.evaluate(()=>strait.basins.every(b=>b.lateral.mode==='adaptive'&&!b.anemones)))
 await page.evaluate(()=>{
  for(let i=0;i<60;i++)Passage.advance(strait)
  render();save()
 })
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 const stored=await snapshot()
 await page.reload()
 await page.waitForSelector('#observed46:not([hidden])')
 assert.equal(await page.inputValue('#mode46'),'adaptive')
 assert(await page.evaluate(()=>p.t===60&&p.cells.some(c=>c.lateral.felt)))
 assert(stored===await snapshot())
 await page.selectOption('#mode46','shared')
 await click('apply46')
 assert.equal(await page.locator('#memory46 .meter46').count(),1)
 await click('prior45')
 await page.waitForSelector('#pair45 strong')
 await page.evaluate(()=>{
  $('languageLab').close();$('reset').click()
  if($('sense46').value!=='shared')throw Error('Missing live sense setting')
  $('choice43').value='faces';$('habitat45').value='garden';$('sense46').value='fixed'
  $('hold').checked=true;$('newpond').requestSubmit()
 })
 assert(await page.evaluate(()=>strait.basins.every(b=>b.lateral.mode==='fixed'&&b.anemones.hubs.length===12)))
 await page.click('.webLink:visible')
 await page.click('#prior53')
 await click('prior52')
 await click('prior51')
 await click('prior50')
 await click('prior49')
 await click('prior48')
 await click('prior47')
 await click('prior46')
 await click('body46link')
 await page.waitForSelector('#body38')
 const renderer=await page.getAttribute('#ocean','data-renderer')
 assert.equal(renderer,canvas?'Canvas':'WebGL')
 assert.deepEqual(errors,[])
 console.log(renderer,'reflex controls, mobile widths, save, live ripple sense, restart and navigation passed')
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
