'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
async function check(browser,canvas){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 const errors=[]
 page.setDefaultTimeout(60000)
 page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
 if(canvas)await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(name,...args){return name==='webgl'?null:get.call(this,name,...args)}
 })
 await page.goto(url+'#place-cells')
 await page.waitForSelector('#synapse83')
 const snapshot=()=>page.evaluate(()=>JSON.stringify(strait))
 const initial=await snapshot()
 for(const width of [320,1120,390]){
  await page.setViewportSize({width,height:844})
  assert(await page.evaluate(()=>$('languageLab').scrollWidth<=$('languageLab').clientWidth+1))
 }
 if(process.env.SHOTS&&!canvas)await page.screenshot({path:'/tmp/place83.png'})
 assert.match(await page.innerText('#choice83'),/^Back away/)
 await page.click('#probes83 button[value=open]')
 assert.match(await page.innerText('#choice83'),/^Forward/)
 await page.click('#probes83 button[value=erase]')
 assert.match(await page.innerText('#choice83'),/^No route/)
 await page.click('#probes83 button[value=normal]')
 assert.match(await page.innerText('#links83'),/1 inhibited/)
 assert.equal(await snapshot()===initial,true)
 await page.click('#preview24')
 await page.waitForFunction(()=>$('status24').textContent.startsWith('Copy · '))
 assert(await page.evaluate(()=>[...$('animal24').options].some(o=>o.textContent.includes('cells'))))
 assert.equal(await snapshot()===initial,true)
 await page.click('#back24')
 await page.click('#exit21')
 await page.evaluate(()=>{
  paused=true;for(let t=0;t<55;t++)Passage.advance(strait)
  sync();render();save()
 })
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 assert(await page.evaluate(()=>strait.basins.every(b=>b.cells.some(c=>c.places.cells?.w.input.length>0))))
 const saved=await snapshot()
 await page.reload();await page.waitForSelector('#synapse83')
 assert.equal(saved===await snapshot(),true)
 await page.selectOption('#labSelect34','water82')
 await page.waitForSelector('#currents82')
 await page.selectOption('#labSelect34','places24')
 assert.equal(saved===await snapshot(),true)
 assert(await page.evaluate(()=>strait.basins.every(b=>b.cells.every(c=>Number.isFinite(c.x+c.y+c.z))&&(!b.web||Math.abs(FoodWeb.audit(b).error)<.00001))))
 assert.equal(await page.getAttribute('#ocean','data-renderer'),canvas?'Canvas':'WebGL')
 assert.deepEqual(errors,[])
 console.log(canvas?'Canvas':'WebGL','neural detours, synapse interventions, detached swim, activation and save passed',url)
 await page.close()
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(b,false);await check(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
