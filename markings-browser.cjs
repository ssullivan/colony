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
 await page.goto(url+'#faces')
 await page.waitForSelector('#pair45 strong')
 const click=id=>page.click('#'+id)
 const read=()=>page.locator('#pair45 strong').allTextContents()
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const initial=await snapshot(),before=await read()
 assert.deepEqual(before,['0.68 · skip','0.06 · visit'])
 await click('swap45')
 assert.deepEqual(await read(),[...before].reverse())
 await click('swap45')
 await page.check('#blind45')
 const equal=async()=>{const [x,y]=await read();assert.equal(x,y)}
 await equal()
 await page.uncheck('#blind45')
 for(const mode of ['pooled','record']){
  await page.selectOption('#gate45',mode)
  await equal()
 }
 await page.selectOption('#gate45','faces')
 await page.selectOption('#checks45','0')
 await equal()
 await page.selectOption('#checks45','2')
 assert.deepEqual(await read(),before)
 if(url.startsWith('http')){
  await page.click('#study45 summary')
  assert.equal(await page.locator('#seed45 option').count(),17)
  assert.equal(await page.locator('#rows45 tr').count(),4)
  assert.equal(await page.locator('#rows45 tr:last-child td:nth-child(2)').innerText(),'176')
  await page.selectOption('#seed45','brocade-0')
  assert.equal(await page.locator('#rows45 tr:last-child td:nth-child(2)').innerText(),'13')
 }
 assert(initial===await snapshot())
 for(const width of [320,390,1120]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
  assert(await page.evaluate(()=>document.querySelector('#pair45 article').offsetWidth>=118))
 }
 await click('apply45')
 assert(await page.evaluate(()=>strait.basins.every(b=>b.anemones.mode==='faces'&&b.anemones.hubs.length===12&&b.anemones.season.next===451)))
 await page.evaluate(()=>{
  for(let i=0;i<90;i++)Passage.advance(strait)
  render();save()
 })
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 const stored=await snapshot()
 await page.reload()
 await page.waitForSelector('#pair45 strong')
 assert.equal(await page.inputValue('#mode45'),'faces')
 assert(await page.evaluate(()=>p.t===90&&p.anemones.hubs.length===12))
 assert(stored===await snapshot())
 const id=await page.evaluate(()=>p.cells.find(c=>c.anemone.context.sources?.ratings.length)?.id)
 assert(id!=null)
 await page.selectOption('#fish45',String(id))
 assert(await page.locator('#ratings45 i').count()>=5)
 await click('back44')
 await page.waitForSelector('#flip44')
 await page.evaluate(()=>{
  $('languageLab').close();$('reset').click()
  if($('habitat45').value!=='garden')throw Error('Missing garden setting')
  $('choice43').value='pooled';$('season44').value='steady'
  $('hold').checked=true;$('newpond').requestSubmit()
 })
 assert(await page.evaluate(()=>strait.basins.every(b=>b.anemones.mode==='pooled'&&b.anemones.hubs.length===12&&!b.anemones.season)))
 await page.click('.webLink:visible')
 await page.click('#prior53')
 await click('prior52')
 await click('prior51')
 await click('prior50')
 await click('prior49')
 await click('prior48')
 await click('prior47')
 await click('prior46')
 await click('prior45')
 await click('transfer45')
 await page.waitForSelector('#reef43')
 const renderer=await page.getAttribute('#ocean','data-renderer')
 assert.equal(renderer,canvas?'Canvas':'WebGL')
 assert.deepEqual(errors,[])
 console.log(renderer,'same observer, swap, missed reactions, controls, layout, ratings, persistence, restart and navigation passed')
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
