'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
async function check(browser,canvas){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 page.setDefaultTimeout(60000)
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 if(canvas)await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(name,...args){return name==='webgl'?null:get.call(this,name,...args)}
 })
 await page.goto(url+'#outer')
 await page.waitForSelector('#spawn65')
 assert.equal(await page.locator('#charts25 button').count(),5)
 assert.equal(await page.evaluate(()=>strait.lifetimes.n),93)
 for(const width of [320,1120,390]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
 }
 await page.click('#spawn65')
 await page.selectOption('#webRule54','pods')
 await page.evaluate(()=>{$('hold').checked=true;$('newpond').requestSubmit()})
 await page.click('#tide25')
 await page.click('#gate25')
 assert(await page.evaluate(()=>strait.basins.every(b=>!b.basin.flow&&!b.basin.branch?.flow)))
 await page.click('#gate25')
 if(process.env.SHOTS&&!canvas)await page.screenshot({path:'/tmp/map65.png'})
 await page.locator('#charts25 button').nth(3).click()
 await page.waitForSelector('#basin65')
 assert.equal(await page.inputValue('#basin65'),'3')
 await page.evaluate(()=>{if(!paused)$('play').click()})
 for(const i of [0,1,2,3,4]){
  await page.selectOption('#basin65',String(i))
  assert.equal(await page.evaluate(()=>p.basin.i),i)
  if(process.env.SHOTS&&!canvas&&i>=3)await page.screenshot({path:'/tmp/basin65-'+i+'.png'})
 }
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 await page.reload()
 await page.waitForSelector('#spawn65')
 assert.equal(await page.evaluate(()=>p.basin.i),4)
 await page.selectOption('#labSelect34','web54')
 assert.equal(await page.inputValue('#basin54'),'4')
 assert.match(await page.innerText('#origin54'),/Jade Banks/)
 await page.selectOption('#labSelect34','tides25')
 await page.click('#spawn65')
 assert.equal(await page.inputValue('#size65'),'5')
 await page.selectOption('#size65','3')
 await page.evaluate(()=>{$('hold').checked=true;$('newpond').requestSubmit()})
 await page.waitForSelector('#reach37')
 assert(await page.isHidden('#basin65'))
 assert.deepEqual(await page.evaluate(()=>strait.basins.map(p=>p.cells.length)),[36,36,36])
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 await page.reload()
 await page.waitForSelector('#spawn65')
 assert.equal(await page.locator('#charts25 button').count(),3)
 await page.click('#spawn65')
 assert.equal(await page.inputValue('#size65'),'5')
 await page.selectOption('#life38','small')
 await page.evaluate(()=>{$('hold').checked=true;$('newpond').requestSubmit()})
 assert.deepEqual(await page.evaluate(()=>strait.basins.map(p=>p.cells.length)),[13,13,13,12,12])
 assert.equal(await page.getAttribute('#ocean','data-renderer'),canvas?'Canvas':'WebGL')
 assert.deepEqual(errors,[])
 console.log(canvas?'Canvas':'WebGL','five basins, map, menu, ledger, reload, original and small schools passed',url)
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
