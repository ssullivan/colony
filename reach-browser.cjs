'use strict'
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const url=process.argv[2]||require('node:url').pathToFileURL(__dirname+'/index.html').href
async function check(browser,canvas){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 if(canvas)await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(key,...args){return key==='webgl'?null:get.call(this,key,...args)}
 })
 await page.goto(url+'#reach')
 await page.waitForSelector('#spawn65')
 await page.click('#spawn65')
 await page.selectOption('#size65','3')
 await page.evaluate(()=>{$('hold').checked=true;$('newpond').requestSubmit()})
 await page.click('#tide25')
 await page.waitForSelector('#charts25 button:nth-child(3)')
 assert.deepEqual(await page.evaluate(()=>strait.basins.map(b=>b.cells.length)),[36,36,36])
 await page.click('#gate25')
 assert(await page.evaluate(()=>!strait.open&&strait.basins.every(b=>b.basin.flow===0)&&!strait.basins[1].basin.branch.flow))
 await page.click('#gate25')
 await page.evaluate(()=>{paused=true})
 await page.click('#charts25 button:nth-child(3)')
 assert.equal(await page.getAttribute('#ocean','data-renderer'),canvas?'Canvas':'WebGL')
 assert(await page.evaluate(()=>{
  const snapshot=JSON.stringify(strait)
  render()
  return p.basin.i===2&&snapshot===JSON.stringify(strait)
 }))
 for(const width of [320,390,1050]){
  await page.setViewportSize({width,height:750})
  assert(await page.evaluate(()=>$('basins25').getBoundingClientRect().right<=innerWidth&&$('basins25').scrollWidth<=$('basins25').clientWidth+1))
 }
 await page.click('#east25')
 await page.click('#reach37')
 await page.waitForFunction(()=>$('status').textContent==='Saved on this device')
 await page.reload()
 await page.waitForSelector('#charts25 button:nth-child(3)')
 assert(await page.evaluate(()=>p.basin.i===2&&strait.focus===2))
 assert(await page.evaluate(()=>{
  $('exit21').click()
  $('reset').click()
  $('system21').value='v36';$('hold').checked=true
  $('newpond').requestSubmit()
  if(currentSystem()!=='v36'||populationSize()!==108||strait.basins.length!==2)return false
  Passage.advance(strait)
  const before=JSON.stringify(strait.basins.map(b=>b.cells))
  $('tide25').click()
  if($('expand37').hidden)return false
  $('add37').click()
  return currentSystem()==='v37'&&strait.basins[2].cells.length===0&&populationSize()===108&&
   JSON.stringify(strait.basins.slice(0,2).map(b=>b.cells))===before
 }))
 await page.click('#charts25 button:nth-child(3)')
 await page.click('#tide25')
 assert(await page.evaluate(()=>{
  const [a,b,r]=strait.basins,c=b.cells[0]
  Object.assign(c,{x:810,y:330,z:60,age:10})
  Passage.advance(strait)
  return r.cells.includes(c)&&a.t===r.t&&r.sea.oxygen.every(Number.isFinite)
 }))
 assert.deepEqual(errors,[])
 console.log(canvas?'Canvas':'WebGL','map, gate, mobile controls, focus, reload and natural passage into an upgraded basin passed')
 await page.close()
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{await check(browser,false);await check(browser,true)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
