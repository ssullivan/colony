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
 await page.goto(url+'#tails')
 await page.waitForSelector('#pair48 strong')
 const click=id=>page.click('#'+id)
 const read=()=>page.locator('#pair48 strong').allTextContents()
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const initial=await snapshot(),before=await read()
 assert.deepEqual(before,['0.50 · skip','0.11 · visit'])
 await click('reveal48')
 assert.deepEqual(await page.locator('#pair48 span').allTextContents(),['Ice stings','Ice is safe'])
 await click('brief48')
 assert.deepEqual(await read(),[...before].reverse())
 await click('change48')
 assert.deepEqual(await read(),before)
 await click('swap48')
 assert.deepEqual(await read(),[...before].reverse())
 await click('swap48')
 await click('change48')
 await click('held48')
 await page.check('#unchecked48')
 assert.deepEqual(await read(),['0.31 · skip','0.31 · skip'])
 await page.uncheck('#unchecked48')
 for(const mode of ['pooled','shortcut','neutral']){
  await page.selectOption('#rule48',mode)
  const pair=await read()
  assert.equal(pair[0],pair[1])
 }
 await page.selectOption('#rule48','local')
 assert.deepEqual(await read(),before)
 if(url.startsWith('http')){
  await page.click('#study48 summary')
  assert.equal(await page.locator('#seed48 option').count(),17)
  assert.equal(await page.locator('#rows48 tr').count(),4)
  assert.equal(await page.locator('#loss48 .meter47').count(),6)
  const other=await page.innerText('#loss48')
  assert(other.includes('0.233')&&other.includes('0.513'))
  await page.selectOption('#group48','same')
  assert((await page.innerText('#loss48')).includes('0.119'))
  await page.selectOption('#seed48','shoal-7')
  assert(!(await page.innerText('#study48')).includes('NaN'))
 }
 assert(initial===await snapshot())
 for(const width of [320,390,1120]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
  assert(await page.evaluate(()=>document.querySelector('#pair48 svg').clientWidth>=110))
 }
 await click('apply48')
 assert(await page.evaluate(()=>strait.basins.every(b=>b.anemones.fins.mode==='local'&&b.anemones.mirror==='motion'&&
  b.anemones.hubs.length===12&&b.anemones.season.next===451&&new Set(b.cells.map(c=>c.anemone.fin.tail)).size===2)))
 await page.evaluate(()=>{
  for(let i=0;i<100;i++)Passage.advance(strait)
  render();save()
 })
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 const stored=await snapshot()
 await page.reload()
 await page.waitForSelector('#pair48 strong')
 assert.equal(await page.inputValue('#mode48'),'local')
 assert(await page.evaluate(()=>p.t===100&&p.cells.some(c=>c.anemone.context.dialect?.watched)))
 assert(stored===await snapshot())
 assert((await page.innerText('#last48')).includes('Last seen'))
 await page.selectOption('#mode48','pooled')
 await click('apply48')
 await click('prior47')
 await page.waitForSelector('#bars47 .meter47')
 await page.evaluate(()=>{
  $('languageLab').close();$('reset').click()
  if($('tailsRule48').value!=='pooled'||$('setupTail48').hidden)throw Error('Missing tail rule')
  $('policy47').value='body';$('policy47').dispatchEvent(new Event('change'))
  if(!$('setupTail48').hidden)throw Error('Dependent setting still shown')
  $('policy47').value='motion';$('tailsRule48').value='shortcut'
  $('hold').checked=true;$('newpond').requestSubmit()
 })
 assert(await page.evaluate(()=>strait.basins.every(b=>b.anemones.fins.mode==='shortcut')))
 await page.click('.lifeLink:visible')
 await click('prior52')
 await click('prior51')
 await click('prior50')
 await click('prior49')
 await click('prior48')
 await click('rippleLink48')
 await page.waitForSelector('#snap46')
 const renderer=await page.getAttribute('#ocean','data-renderer')
 assert.equal(renderer,canvas?'Canvas':'WebGL')
 assert.deepEqual(errors,[])
 console.log(renderer,'tail shapes, stranger test, memory swap, alternate sea, controls, layout, save, restart and navigation passed')
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
